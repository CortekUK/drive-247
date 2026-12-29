// split-payments-run — the hourly job behind the one-rental model (feat-033).
//
// Every hour, for every rental made the v2 way:
//
//   1. Payments   Each later payment of a split rental is put on the bill and
//                 taken ONE DAY BEFORE the days it covers, at 9 in the morning
//                 where the company is. A card on file is charged. No card (or
//                 Square): the customer is emailed a page to pay on.
//   2. Failed     A refused card is tried once more the next day. Refused again:
//                 we stop, and the company decides. The rental is never
//                 cancelled here. Both sides are told each time.
//   3. Links      A new rental waiting on a payment link holds its car for 24
//                 hours (or until pickup, if that is sooner). Then the link is
//                 closed, the rental cancelled and the company told.
//                 A booking REQUEST (a company on cash, feat-030) that is not
//                 answered in that time is declined the same way.
//   4. The end    A week before the return day the customer is asked "keep it
//                 longer, or return it?". No answer: asked again the day
//                 before, and the company is told. A rental of a week or less
//                 is only asked the day before.
//   5. Late       A car not back an hour after its time: both sides are told,
//                 once. Charging the late days is the company's own button.
//
// Every step claims its row before it acts, so two runs at once, or a run that
// is tried again, never charge or email twice.
//
// Auth: verify_jwt = false. x-platform-secret (pg_cron), the service role key,
// or a super admin. Body: { dry_run?, tenant_id?, rental_id?, now?, refuse_cards? }.
// `now` is a test clock and `refuse_cards` answers every card as refused; both
// are read on staging only, so the evals can walk a failed payment end to end.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.57.4';
import { unsentHasRunOut } from '../_shared/booking-request-rules.ts';
import { companyOnCash } from '../_shared/booking-request-server.ts';
import { handleCors, jsonResponse } from '../_shared/cors.ts';
import {
  LATE_GRACE_MS, MAX_CARD_ATTEMPTS, amountToCents, hourIn, lateDays, linkHoldEndsMs, todayIn, zonedMs, addDays,
} from '../_shared/split-payments-rules.ts';
import {
  chargeCardOnFile, closeLinksIfSettled, closeOpenLinks, emailCustomer, esc, history, linkJustPaid, loadRentalCtx, nextLine, owedCents as owedCentsOf, payAddress,
  prettyDay, prettyTime, splitRows, tellCompany, type RentalCtx, type Row, type Sb,
} from '../_shared/split-payments-server.ts';

const LOG = '[split-payments-run]';
const STAGING_REF = 'csjouxrkblpsoihyejel';
/** Nothing is taken or asked before this hour, where the company is. */
const MORNING_HOUR = 9;

interface Run {
  sb: Sb; nowMs: number; dryRun: boolean; onlyTenant: string | null; onlyRental: string | null; did: Record<string, number>; notes: string[];
  /** Staging only, for the evals: answer every card charge as refused, without asking Stripe. */
  refuseCards: boolean;
}

const count = (run: Run, what: string) => { run.did[what] = (run.did[what] ?? 0) + 1; };

async function authorized(req: Request, sb: Sb, serviceKey: string): Promise<boolean> {
  const secret = req.headers.get('x-platform-secret');
  if (secret) {
    const { data: ok } = await sb.rpc('platform_verify_secret', { p_secret: secret });
    if (ok === true) return true;
  }
  const bearer = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!bearer) return false;
  if (bearer === serviceKey) return true;
  try {
    // The service key in its other format: proved by doing something only it may do.
    const asBearer = createClient(Deno.env.get('SUPABASE_URL')!, bearer, { auth: { persistSession: false } });
    const { error } = await asBearer.auth.admin.listUsers({ page: 1, perPage: 1 });
    if (!error) return true;
  } catch {
    // not a service key
  }
  const { data: { user } } = await sb.auth.getUser(bearer);
  if (!user) return false;
  const { data: staff } = await sb.from('app_users').select('is_super_admin, is_active').eq('auth_user_id', user.id).maybeSingle();
  return staff?.is_super_admin === true && staff?.is_active !== false;
}

/** Is it the morning of `date` (or later) where this company is? */
function dayHasCome(ctx: RentalCtx, date: string, nowMs: number): boolean {
  const today = todayIn(ctx.timeZone, nowMs);
  return date < today || (date === today && hourIn(ctx.timeZone, nowMs) >= MORNING_HOUR);
}

/* ───────────────────────── 1 and 2: the payments ───────────────────────── */

/**
 * Take what a rental's payments owe, in ONE charge: the card on file, or a page
 * to pay on. `rows` are its payments that are on the bill, not paid, and whose
 * day has come.
 *
 * One charge for all of them, because money always lands on the oldest thing
 * owed first: charging each payment by itself would pay an older one and leave
 * the newer one owing with nothing set to try it again.
 */
async function collect(run: Run, ctx: RentalCtx, rows: Row[]): Promise<void> {
  const { sb } = run;
  const due = rows.filter((r) => amountToCents(r.remaining_amount) > 0 && r.attempts < MAX_CARD_ATTEMPTS && !r.stopped_at);
  if (due.length === 0) return;
  const lead = due[0];
  const owed = Math.min(due.reduce((sum, r) => sum + amountToCents(r.remaining_amount), 0), await owedCentsOf(sb, ctx.rental.id));
  if (owed <= 0) return;
  const amount = ctx.money(owed);
  const what = due.length === 1 ? `${lead.label ?? `Payment ${lead.seq}`}` : `${due.length} payments`;
  const days = `${prettyDay(lead.period_start)} to ${prettyDay(due[due.length - 1].period_end)}`;
  const ids = due.map((r) => r.id);
  const stamp = () => new Date().toISOString();

  // A company that takes cash for now has no card to try and no page to pay on (feat-030):
  // say once, to both sides, that it is due. They settle it between them.
  if (await companyOnCash(sb, ctx.tenant as Row & { id: string })) {
    const fresh = due.filter((r) => !r.link_sent_at).map((r) => r.id);
    if (fresh.length === 0) return;
    const { data: mine } = await sb.from('rental_split_payments').update({ link_sent_at: new Date(run.nowMs).toISOString() })
      .in('id', fresh).is('link_sent_at', null).select('id');
    if (!mine?.length) return;
    count(run, 'cash_due');
    const company = ctx.tenant.company_name ?? 'the company';
    await emailCustomer(sb, ctx, {
      key: `due:${fresh[0]}`,
      subject: `Your payment of ${amount} is due`,
      title: 'Your next payment is due',
      paragraphs: [`<strong>${esc(amount)}</strong> is due for your ${esc(ctx.carName)}, ${esc(days)}. Pay ${esc(company)} directly.`],
      buttons: [{ label: 'See your rental', href: ctx.rentalUrl }],
    });
    await tellCompany(sb, ctx, {
      key: `due:${fresh[0]}`, type: 'split_payment_due',
      title: `Payment due: ${amount}`,
      message: `${ctx.customer?.name ?? 'The customer'} owes ${amount} (${what}). We asked them to pay you directly. Record it on the rental when you have it.`,
    });
    await history(sb, ctx, 'split_payment_due_cash', { payments: due.map((r) => r.seq), amount: owed / 100 });
    return;
  }

  // Claim this try on the first of them. Another run that got here first wins, and this one stops.
  const tryNumber = Number(lead.attempts) + 1;
  const { data: claimed } = await sb.from('rental_split_payments')
    .update({ attempts: tryNumber, last_attempt_at: new Date(run.nowMs).toISOString(), updated_at: stamp() })
    .eq('id', lead.id).eq('attempts', lead.attempts).eq('status', 'billed').select('id');
  if (!claimed?.length) return;
  const others = ids.filter((id) => id !== lead.id);
  if (others.length) {
    await sb.from('rental_split_payments')
      .update({ attempts: tryNumber, last_attempt_at: new Date(run.nowMs).toISOString(), updated_at: stamp() }).in('id', others);
  }

  const result = run.refuseCards
    ? ({ ok: false, code: 'declined', message: 'Your card was declined. (A test refusal: no card was asked.)' } as const)
    : await chargeCardOnFile(sb, ctx, { cents: owed, key: `${lead.id}-${tryNumber}`, what });

  if (result.ok) {
    await sb.from('rental_split_payments').update({ last_error: null, last_error_code: null, updated_at: stamp() }).in('id', ids);
    // A page to pay on that was emailed before is closed: the money is in.
    await closeLinksIfSettled(sb, ctx);
    count(run, 'paid');
    const all = await splitRows(sb, ctx.rental.id);
    await emailCustomer(sb, ctx, {
      key: `paid:${lead.id}:${tryNumber}`,
      subject: `Payment received: ${amount}`,
      title: 'Payment received',
      paragraphs: [
        `We took <strong>${esc(amount)}</strong> from your card for your ${esc(ctx.carName)}, ${esc(days)}.`,
        nextLine(ctx, all),
      ],
      buttons: [{ label: 'See your rental', href: ctx.rentalUrl }],
    });
    await history(sb, ctx, 'split_payment_taken', { payments: due.map((r) => r.seq), amount: owed / 100, how: 'card_on_file', try: tryNumber });
    return;
  }

  // No card to try: this is not a refusal. Ask the customer to pay, once.
  if (result.code === 'no_card') {
    for (const r of due) {
      await sb.from('rental_split_payments').update({ attempts: r.attempts, last_attempt_at: r.last_attempt_at ?? null, updated_at: stamp() }).eq('id', r.id);
    }
    const fresh = due.filter((r) => !r.link_sent_at).map((r) => r.id);
    if (fresh.length === 0) return;
    const { data: mine } = await sb.from('rental_split_payments').update({ link_sent_at: new Date(run.nowMs).toISOString() })
      .in('id', fresh).is('link_sent_at', null).select('id');
    if (!mine?.length) return;
    const pay = await payAddress(sb, ctx);
    count(run, 'link_sent');
    await emailCustomer(sb, ctx, {
      key: `due:${fresh[0]}`,
      subject: `Your payment of ${ctx.money(pay.cents)} is due`,
      title: 'Your next payment is due',
      paragraphs: [
        `<strong>${esc(ctx.money(pay.cents))}</strong> is due for your ${esc(ctx.carName)}, ${esc(days)}.`,
        pay.page
          ? 'Pay with a card and we will keep it for the payments after this one, so you have nothing more to do.'
          : 'Open your rental to pay.',
        `Paid ${esc(ctx.tenant.company_name ?? 'the company')} another way? Tell them, and they will mark it as paid.`,
      ],
      buttons: [{ label: `Pay ${ctx.money(pay.cents)}`, href: pay.url }],
    });
    await tellCompany(sb, ctx, {
      key: `due:${fresh[0]}`, type: 'split_payment_due',
      title: `Payment due: ${amount}`,
      message: `${ctx.customer?.name ?? 'The customer'} has no card on file, so we emailed a link to pay ${amount} (${what}). If they pay you another way, record it on the rental.`,
    });
    await history(sb, ctx, 'split_payment_link_sent', { payments: due.map((r) => r.seq), amount: pay.cents / 100 });
    return;
  }

  // Refused.
  const last = tryNumber >= MAX_CARD_ATTEMPTS;
  await sb.from('rental_split_payments').update({
    last_error: result.message.slice(0, 300), last_error_code: result.code,
    ...(last ? { stopped_at: new Date(run.nowMs).toISOString() } : {}), updated_at: stamp(),
  }).in('id', ids);
  count(run, last ? 'failed_final' : 'failed');
  const pay = await payAddress(sb, ctx);
  await emailCustomer(sb, ctx, {
    key: `failed:${lead.id}:${tryNumber}`,
    subject: `Your payment of ${amount} did not go through`,
    title: 'Your payment did not go through',
    paragraphs: [
      `We could not take <strong>${esc(amount)}</strong> from your card for your ${esc(ctx.carName)}, ${esc(days)}.`,
      last
        ? `We tried twice and will not try again by ourselves. Please pay now, or contact ${esc(ctx.tenant.company_name ?? 'the company')}.`
        : 'You can pay now with any card. If you do nothing, we will try your card once more tomorrow.',
    ],
    buttons: [{ label: `Pay ${ctx.money(pay.cents)}`, href: pay.url }],
  });
  await tellCompany(sb, ctx, {
    key: `failed:${lead.id}:${tryNumber}`, type: 'split_payment_failed',
    title: last ? `Payment failed twice: ${amount}` : `Payment failed: ${amount}`,
    message: last
      ? `${ctx.customer?.name ?? 'The customer'}'s card was refused twice for ${amount} (${what}). We have stopped trying and have not cancelled anything. It is up to you what happens next.`
      : `${ctx.customer?.name ?? 'The customer'}'s card was refused for ${amount} (${what}). They have a link to pay, and we will try the card once more tomorrow.`,
  });
  await history(sb, ctx, 'split_payment_failed', { payments: due.map((r) => r.seq), amount: owed / 100, try: tryNumber, reason: result.message, stopped: last });
}

/** A try was made and money is still owed after the last one: the company is told, once. */
async function stopIfSpent(run: Run, ctx: RentalCtx, rows: Row[]): Promise<void> {
  const spent = rows.filter((r) => amountToCents(r.remaining_amount) > 0 && r.attempts >= MAX_CARD_ATTEMPTS && !r.stopped_at);
  if (spent.length === 0) return;
  const { data: mine } = await run.sb.from('rental_split_payments').update({ stopped_at: new Date(run.nowMs).toISOString() })
    .in('id', spent.map((r) => r.id)).is('stopped_at', null).select('id');
  if (!mine?.length) return;
  const owed = spent.reduce((sum, r) => sum + amountToCents(r.remaining_amount), 0);
  count(run, 'still_owing');
  await tellCompany(run.sb, ctx, {
    key: `owing:${spent[0].id}`, type: 'split_payment_failed',
    title: `Still owing: ${ctx.money(owed)}`,
    message: `${ctx.customer?.name ?? 'The customer'} still owes ${ctx.money(owed)} on a payment we have tried twice. We have stopped trying and have not cancelled anything. It is up to you what happens next.`,
  });
}

async function payments(run: Run): Promise<void> {
  const { sb } = run;
  // A day ahead in UTC is enough for any time zone; the company's own clock decides below.
  const horizon = addDays(new Date(run.nowMs).toISOString().slice(0, 10), 1);
  const rentals = new Set<string>();

  // Put the payments whose day has come on the bill.
  let waiting = sb.from('rental_split_payments').select('id, rental_id, tenant_id, charge_on').eq('status', 'scheduled').lte('charge_on', horizon).order('charge_on').limit(300);
  if (run.onlyTenant) waiting = waiting.eq('tenant_id', run.onlyTenant);
  if (run.onlyRental) waiting = waiting.eq('rental_id', run.onlyRental);
  const { data: due, error } = await waiting;
  if (error) throw error;
  for (const row of due ?? []) {
    try {
      const ctx = await loadRentalCtx(sb, row.rental_id);
      if (!ctx || ctx.plan?.status !== 'active' || !['Pending', 'Active'].includes(ctx.rental.status)) continue;
      if (!dayHasCome(ctx, row.charge_on, run.nowMs)) continue;
      if (run.dryRun) { run.notes.push(`would bill ${row.id} for rental ${ctx.rental.rental_number}`); continue; }
      const { data: billed, error: billError } = await sb.rpc('v2_bill_split_payment', { p_split_id: row.id });
      if (billError || billed?.ok !== true) { run.notes.push(`not billed ${row.id}: ${billError?.message ?? billed?.reason}`); continue; }
      count(run, 'billed');
      rentals.add(row.rental_id);
    } catch (cause) {
      console.error(LOG, 'bill', row.id, cause instanceof Error ? cause.message : cause);
      count(run, 'errors');
    }
  }

  // Everything on the bill and not paid, whatever put it there: just now by this
  // job, early by the customer or by staff, or by staying longer. Never part 1:
  // the booking's own payment is the card form's, the link's or staff's. Extra days
  // are never that payment, even as the only row (a rental made before plans existed).
  let unpaid = sb.from('rental_split_payments_view').select('rental_id').in('state', ['due', 'failed']).or('seq.gt.1,kind.eq.extension').lte('charge_on', horizon).limit(500);
  if (run.onlyTenant) unpaid = unpaid.eq('tenant_id', run.onlyTenant);
  if (run.onlyRental) unpaid = unpaid.eq('rental_id', run.onlyRental);
  const { data: owing, error: owingError } = await unpaid;
  if (owingError) throw owingError;
  for (const row of owing ?? []) rentals.add(row.rental_id);

  for (const rentalId of rentals) {
    try {
      const ctx = await loadRentalCtx(sb, rentalId);
      if (!ctx || !['Pending', 'Active'].includes(ctx.rental.status)) continue;
      const today = todayIn(ctx.timeZone, run.nowMs);
      const all = (await splitRows(sb, rentalId)).filter((r) => (r.seq > 1 || r.kind === 'extension') && (r.state === 'due' || r.state === 'failed') && dayHasCome(ctx, r.charge_on, run.nowMs));
      // One try a day: a payment tried today waits for tomorrow morning.
      const ready = all.filter((r) => r.attempts === 0 || !r.last_attempt_at || todayIn(ctx.timeZone, Date.parse(r.last_attempt_at)) < today);
      if (run.dryRun) { if (ready.length) run.notes.push(`would take ${ready.length} payment(s) of rental ${ctx.rental.rental_number}`); continue; }
      await stopIfSpent(run, ctx, ready);
      await collect(run, ctx, ready);
    } catch (cause) {
      console.error(LOG, 'collect', rentalId, cause instanceof Error ? cause.message : cause);
      count(run, 'errors');
    }
  }
}

/* ─────────────── a page to pay on that nobody needs any more ────────────── */

/** A page emailed for money that has since come in another way (staff recorded cash, the customer
 *  paid on their own page), or for a rental that was cancelled, is closed. Only rentals made the
 *  v2 way: a v1 rental's links are v1's own. The buttons close theirs at once; this catches the rest. */
async function staleLinks(run: Run): Promise<void> {
  const { sb } = run;
  let q = sb.from('payments').select('rental_id').eq('status', 'Pending').eq('booking_source', 'admin')
    .not('stripe_checkout_session_id', 'is', null).not('rental_id', 'is', null).limit(500);
  if (run.onlyTenant) q = q.eq('tenant_id', run.onlyTenant);
  if (run.onlyRental) q = q.eq('rental_id', run.onlyRental);
  const { data: rows, error } = await q;
  if (error) throw error;
  const ids = [...new Set((rows ?? []).map((r) => r.rental_id as string))];
  if (!ids.length) return;
  const { data: plans, error: planError } = await sb.from('rental_payment_plans').select('rental_id').in('rental_id', ids);
  if (planError) throw planError;
  for (const { rental_id: rentalId } of plans ?? []) {
    try {
      const ctx = await loadRentalCtx(sb, rentalId);
      if (!ctx) continue;
      const over = ctx.rental.status === 'Cancelled' || ctx.rental.status === 'Rejected';
      if (!over && (await owedCentsOf(sb, rentalId)) > 0) continue;
      if (run.dryRun) { run.notes.push(`would close the unpaid link of rental ${ctx.rental.rental_number}`); continue; }
      const closed = over ? await closeOpenLinks(sb, ctx) : await closeLinksIfSettled(sb, ctx);
      for (let i = 0; i < closed; i += 1) count(run, 'links_closed');
    } catch (cause) {
      console.error(LOG, 'stale link', rentalId, cause instanceof Error ? cause.message : cause);
      count(run, 'errors');
    }
  }
}

/* ─────────────────────── 3: a link that was not paid ────────────────────── */

async function linkHolds(run: Run): Promise<void> {
  const { sb } = run;
  let q = sb.from('rental_payment_plans').select('rental_id, tenant_id, hold_expires_at, created_at').eq('status', 'draft').eq('pay_way', 'link')
    .is('hold_released_at', null).not('hold_expires_at', 'is', null).limit(300);
  if (run.onlyTenant) q = q.eq('tenant_id', run.onlyTenant);
  if (run.onlyRental) q = q.eq('rental_id', run.onlyRental);
  const { data: plans, error } = await q;
  if (error) throw error;
  for (const plan of plans ?? []) {
    try {
      const ctx = await loadRentalCtx(sb, plan.rental_id);
      if (!ctx) continue;
      if (ctx.rental.status !== 'Pending' || ctx.rental.payment_status !== 'pending') {
        // Paid, or cancelled by staff: there is nothing left to hold.
        await sb.from('rental_payment_plans').update({ hold_expires_at: null }).eq('rental_id', plan.rental_id);
        continue;
      }
      const pickup = zonedMs(ctx.rental.start_date, ctx.rental.pickup_time, ctx.timeZone);
      const ends = linkHoldEndsMs(Date.parse(plan.created_at), pickup);
      if (run.nowMs < ends) continue;
      if (run.dryRun) { run.notes.push(`would let go of rental ${ctx.rental.rental_number}`); continue; }
      // Paid this very minute? Then it is not ours to cancel.
      if (await linkJustPaid(sb, ctx)) continue;
      const { data: mine } = await sb.from('rental_payment_plans').update({ hold_released_at: new Date(run.nowMs).toISOString() })
        .eq('rental_id', plan.rental_id).is('hold_released_at', null).select('rental_id');
      if (!mine?.length) continue;
      await closeOpenLinks(sb, ctx);
      const { data: cancelled } = await sb.from('rentals')
        .update({ status: 'Cancelled', cancellation_reason: 'The payment link was not paid in time', updated_at: new Date().toISOString() })
        .eq('id', ctx.rental.id).eq('status', 'Pending').eq('payment_status', 'pending').select('id');
      if (!cancelled?.length) continue;
      count(run, 'link_expired');
      await tellCompany(sb, ctx, {
        key: `hold:${ctx.rental.id}`, type: 'payment_link_expired',
        title: `Not paid in time: rental ${ctx.rental.rental_number ?? ''}`.trim(),
        message: `${ctx.customer?.name ?? 'The customer'} did not pay the link for the ${ctx.carName}. The link no longer works, the rental is cancelled and the car is free again.`,
      });
      await emailCustomer(sb, ctx, {
        key: `hold:${ctx.rental.id}`,
        subject: 'Your booking was not paid in time',
        title: 'Your booking was not paid in time',
        paragraphs: [
          `The payment link for your ${esc(ctx.carName)}, ${esc(prettyDay(ctx.rental.start_date))} to ${esc(prettyDay(ctx.rental.end_date))}, was not paid, so the booking has been released and the link no longer works. Nothing was charged.`,
          `Still want the car? Contact ${esc(ctx.tenant.company_name ?? 'the company')} or book again.`,
        ],
      });
      await history(sb, ctx, 'payment_link_expired', { held_hours: Math.round((ends - Date.parse(plan.created_at)) / 360_000) / 10 });
    } catch (cause) {
      console.error(LOG, 'hold', plan.rental_id, cause instanceof Error ? cause.message : cause);
      count(run, 'errors');
    }
  }
}

/* ─────────────── a booking request nobody answered (feat-030) ─────────────── */

/** Requests from the website of a company on cash. Not answered in time: declined, and both sides
 *  told. Never sent, because the email code was not typed: the car is let go and nobody is told. */
async function requests(run: Run): Promise<void> {
  const { sb } = run;
  let q = sb.from('rental_payment_plans').select('rental_id, status, hold_expires_at, created_at, rentals!inner(status)')
    .in('status', ['draft', 'void']).eq('pay_way', 'person').is('created_by', null)
    .eq('rentals.status', 'Pending').eq('rentals.approval_status', 'pending').eq('rentals.payment_status', 'pending').limit(300);
  if (run.onlyTenant) q = q.eq('tenant_id', run.onlyTenant);
  if (run.onlyRental) q = q.eq('rental_id', run.onlyRental);
  const { data: open, error } = await q;
  if (error) throw error;
  for (const plan of open ?? []) {
    try {
      // Re-priced by staff: its answer time was blanked, so it is counted again from the booking.
      const repriced = plan.status === 'void';
      const sent = plan.hold_expires_at !== null || repriced;
      if (!sent && !unsentHasRunOut(Date.parse(plan.created_at), run.nowMs)) continue;
      if (plan.hold_expires_at && run.nowMs < Date.parse(plan.hold_expires_at)) continue;
      // Staff have already taken some of the money: that is an answer.
      const { data: paid, error: paidError } = await sb.from('payments').select('id').eq('rental_id', plan.rental_id)
        .in('status', ['Applied', 'Partial', 'Completed', 'Credit']).limit(1);
      if (paidError) throw paidError;
      if (paid?.length) continue;
      const ctx = await loadRentalCtx(sb, plan.rental_id);
      if (!ctx) continue;
      if (repriced && !plan.hold_expires_at &&
        run.nowMs < linkHoldEndsMs(Date.parse(plan.created_at), zonedMs(ctx.rental.start_date, ctx.rental.pickup_time, ctx.timeZone))) continue;
      if (run.dryRun) { run.notes.push(`would let go of request ${ctx.rental.rental_number}`); continue; }
      // One update that only works while it still waits: an answer given this second wins.
      const { data: gone, error: goneError } = await sb.from('rentals')
        .update(sent
          ? { status: 'Cancelled', approval_status: 'rejected', cancellation_reason: 'The company did not answer in time', updated_at: new Date().toISOString() }
          : { status: 'Cancelled', cancellation_reason: 'customer_requested', updated_at: new Date().toISOString() })
        .eq('id', ctx.rental.id).eq('status', 'Pending').eq('approval_status', 'pending').eq('payment_status', 'pending').select('id');
      if (goneError) throw goneError;
      if (!gone?.length) continue;
      count(run, sent ? 'request_expired' : 'request_unsent');
      if (!sent) continue;
      const company = ctx.tenant.company_name ?? 'The company';
      const dates = `${prettyDay(ctx.rental.start_date)} to ${prettyDay(ctx.rental.end_date)}`;
      await tellCompany(sb, ctx, {
        key: `req-late:${ctx.rental.id}`, type: 'booking_request_expired',
        title: `Request not answered in time: rental ${ctx.rental.rental_number ?? ''}`.trim(),
        message: `${ctx.customer?.name ?? 'The customer'} asked for the ${ctx.carName}, ${dates}, and nobody answered. The request is declined and the car is free again.`,
      });
      await emailCustomer(sb, ctx, {
        key: `req-late:${ctx.rental.id}`,
        subject: `About your request for the ${ctx.carName}`,
        title: 'Your request was not answered in time',
        paragraphs: [
          `${esc(company)} did not answer your request for the ${esc(ctx.carName)}, ${esc(dates)}, so it has been released. Nothing was charged.`,
          `Still want the car? Contact ${esc(company)}, or book again.`,
        ],
      });
      await history(sb, ctx, 'booking_request_expired', { answer_by: plan.hold_expires_at });
    } catch (cause) {
      console.error(LOG, 'request', plan.rental_id, cause instanceof Error ? cause.message : cause);
      count(run, 'errors');
    }
  }
}

/* ───────────────────────── 4: keep it, or return it ─────────────────────── */

async function endQuestions(run: Run): Promise<void> {
  const { sb } = run;
  const today = new Date(run.nowMs).toISOString().slice(0, 10);
  // Rentals that are out and end within the next 8 days (a day of slack for time zones).
  let q = sb.from('rentals').select('id, tenant_id, end_date').eq('status', 'Active').gte('end_date', addDays(today, -1)).lte('end_date', addDays(today, 8)).limit(500);
  if (run.onlyTenant) q = q.eq('tenant_id', run.onlyTenant);
  if (run.onlyRental) q = q.eq('id', run.onlyRental);
  const { data: ending, error } = await q;
  if (error) throw error;
  if (!ending?.length) return;
  const { data: plans } = await sb.from('rental_payment_plans').select('*').in('rental_id', ending.map((r) => r.id)).eq('status', 'active');
  for (const plan of plans ?? []) {
    try {
      if (plan.end_answer) continue;
      const ctx = await loadRentalCtx(sb, plan.rental_id);
      if (!ctx || ctx.rental.status !== 'Active' || !ctx.rental.end_date) continue;
      const end = String(ctx.rental.end_date);
      const local = todayIn(ctx.timeZone, run.nowMs);
      if (local >= end || hourIn(ctx.timeZone, run.nowMs) < MORNING_HOUR) continue;
      const dayBefore = addDays(end, -1);
      const long = Number(plan.total_days) > 7;
      const when = `${prettyDay(end)}${ctx.rental.return_time ? ` at ${prettyTime(ctx.rental.return_time)}` : ''}`;
      const buttons = [
        { label: 'Keep it longer', href: `${ctx.rentalUrl}?end=keep` },
        { label: "I'll return it", href: `${ctx.rentalUrl}?end=return` },
      ];

      if (local >= dayBefore && !plan.end_asked_day_at) {
        if (run.dryRun) { run.notes.push(`would ask (day before) ${ctx.rental.rental_number}`); continue; }
        const { data: mine } = await sb.from('rental_payment_plans').update({ end_asked_day_at: new Date(run.nowMs).toISOString() })
          .eq('rental_id', plan.rental_id).is('end_asked_day_at', null).select('rental_id');
        if (!mine?.length) continue;
        count(run, 'asked_day_before');
        await emailCustomer(sb, ctx, {
          key: `end-day:${ctx.rental.id}:${end}`,
          subject: `Your rental ends tomorrow, ${prettyDay(end)}`,
          title: 'Your rental ends tomorrow',
          paragraphs: [`Your ${esc(ctx.carName)} is due back <strong>${esc(when)}</strong>.`, 'Want to keep it longer? Tell us today, and the company will answer you.'],
          buttons,
        });
        // Only a rental that was already asked a week ago and stayed silent is flagged to the company.
        if (long && plan.end_asked_week_at) {
          await sb.from('rental_payment_plans').update({ end_company_told_at: new Date(run.nowMs).toISOString() }).eq('rental_id', plan.rental_id);
          await tellCompany(sb, ctx, {
            key: `end-silent:${ctx.rental.id}:${end}`, type: 'rental_end_no_answer',
            title: `No answer yet: rental ${ctx.rental.rental_number ?? ''} ends tomorrow`.trim(),
            message: `${ctx.customer?.name ?? 'The customer'} has not said whether they will keep or return the ${ctx.carName}, due back ${when}. We asked them again today.`,
          });
        }
        continue;
      }

      if (long && local >= addDays(end, -7) && local < dayBefore && !plan.end_asked_week_at) {
        if (run.dryRun) { run.notes.push(`would ask (a week before) ${ctx.rental.rental_number}`); continue; }
        const { data: mine } = await sb.from('rental_payment_plans').update({ end_asked_week_at: new Date(run.nowMs).toISOString() })
          .eq('rental_id', plan.rental_id).is('end_asked_week_at', null).select('rental_id');
        if (!mine?.length) continue;
        count(run, 'asked_week_before');
        await emailCustomer(sb, ctx, {
          key: `end-week:${ctx.rental.id}:${end}`,
          subject: `Your rental ends on ${prettyDay(end)}`,
          title: 'Keep it longer, or return it?',
          paragraphs: [`Your ${esc(ctx.carName)} is due back <strong>${esc(when)}</strong>.`, 'Let us know which it is, so the car is ready for whoever has it next.'],
          buttons,
        });
      }
    } catch (cause) {
      console.error(LOG, 'end', plan.rental_id, cause instanceof Error ? cause.message : cause);
      count(run, 'errors');
    }
  }
}

/* ─────────────────────────────── 5: late ─────────────────────────────── */

async function lateReturns(run: Run): Promise<void> {
  const { sb } = run;
  const today = new Date(run.nowMs).toISOString().slice(0, 10);
  let q = sb.from('rentals').select('id, tenant_id').eq('status', 'Active').lte('end_date', addDays(today, 1)).gte('end_date', addDays(today, -60)).limit(500);
  if (run.onlyTenant) q = q.eq('tenant_id', run.onlyTenant);
  if (run.onlyRental) q = q.eq('id', run.onlyRental);
  const { data: out, error } = await q;
  if (error) throw error;
  if (!out?.length) return;
  const { data: plans } = await sb.from('rental_payment_plans').select('rental_id, late_notified_at, daily_rate').in('rental_id', out.map((r) => r.id)).eq('status', 'active').is('late_notified_at', null);
  for (const plan of plans ?? []) {
    try {
      const ctx = await loadRentalCtx(sb, plan.rental_id);
      if (!ctx || ctx.rental.status !== 'Active' || !ctx.rental.end_date) continue;
      const dueMs = zonedMs(ctx.rental.end_date, ctx.rental.return_time, ctx.timeZone);
      if (run.nowMs - dueMs <= LATE_GRACE_MS) continue;
      const days = lateDays(dueMs, run.nowMs);
      if (run.dryRun) { run.notes.push(`would say ${ctx.rental.rental_number} is ${days} day(s) late`); continue; }
      const { data: mine } = await sb.from('rental_payment_plans').update({ late_notified_at: new Date(run.nowMs).toISOString() })
        .eq('rental_id', plan.rental_id).is('late_notified_at', null).select('rental_id');
      if (!mine?.length) continue;
      count(run, 'late');
      const when = `${prettyDay(ctx.rental.end_date)}${ctx.rental.return_time ? ` at ${prettyTime(ctx.rental.return_time)}` : ''}`;
      const rate = amountToCents(plan.daily_rate);
      await emailCustomer(sb, ctx, {
        key: `late:${ctx.rental.id}:${ctx.rental.end_date}`,
        subject: 'Your rental is past its return time',
        title: 'Your car was due back',
        paragraphs: [
          `Your ${esc(ctx.carName)} was due back <strong>${esc(when)}</strong>.`,
          rate > 0
            ? `Please return it, or ask to keep it longer. Each late day is charged at the rental's daily price of ${esc(ctx.money(rate))}.`
            : 'Please return it, or ask to keep it longer.',
        ],
        buttons: [{ label: 'Keep it longer', href: `${ctx.rentalUrl}?end=keep` }, { label: 'See your rental', href: ctx.rentalUrl }],
      });
      await tellCompany(sb, ctx, {
        key: `late:${ctx.rental.id}:${ctx.rental.end_date}`, type: 'rental_late',
        title: `Late: rental ${ctx.rental.rental_number ?? ''}`.trim(),
        message: `${ctx.customer?.name ?? 'The customer'} has not returned the ${ctx.carName}, due back ${when}. The rental's page shows how many days late it is, with a button to charge them.`,
      });
      await history(sb, ctx, 'rental_late_notified', { due: ctx.rental.end_date, days });
    } catch (cause) {
      console.error(LOG, 'late', plan.rental_id, cause instanceof Error ? cause.message : cause);
      count(run, 'errors');
    }
  }
}

/** A plan whose first payment is in but was never switched on (a missed trigger): switch it on. */
async function wakePlans(run: Run): Promise<void> {
  const { sb } = run;
  let q = sb.from('rental_payment_plans').select('rental_id, rentals!inner(payment_status, status)').eq('status', 'draft')
    .eq('rentals.payment_status', 'fulfilled').in('rentals.status', ['Pending', 'Active']).limit(200);
  if (run.onlyTenant) q = q.eq('tenant_id', run.onlyTenant);
  const { data, error } = await q;
  if (error) { console.error(LOG, 'wake', error.message); return; }
  for (const plan of data ?? []) {
    if (run.dryRun) continue;
    const { data: intact } = await sb.rpc('v2_plan_intact', { p_rental_id: plan.rental_id });
    if (intact === true) {
      await sb.from('rental_payment_plans').update({ status: 'active', activated_at: new Date().toISOString(), hold_expires_at: null }).eq('rental_id', plan.rental_id).eq('status', 'draft');
    } else {
      await sb.rpc('v2_void_plan', { p_rental_id: plan.rental_id });
    }
    count(run, 'woken');
  }
}

Deno.serve(async (req) => {
  const cors = handleCors(req);
  if (cors) return cors;
  if (req.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405);
  const url = Deno.env.get('SUPABASE_URL')!;
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const sb = createClient(url, serviceKey, { auth: { persistSession: false } });
  try {
    if (!(await authorized(req, sb, serviceKey))) return jsonResponse({ error: 'Unauthorized' }, 401);
    const body = await req.json().catch(() => ({}));
    // A test clock, on staging only.
    const testNow = url.includes(STAGING_REF) && typeof body.now === 'string' ? Date.parse(body.now) : NaN;
    const run: Run = {
      sb,
      nowMs: Number.isFinite(testNow) ? testNow : Date.now(),
      dryRun: body.dry_run === true,
      onlyTenant: typeof body.tenant_id === 'string' && body.tenant_id ? body.tenant_id : null,
      onlyRental: typeof body.rental_id === 'string' && body.rental_id ? body.rental_id : null,
      refuseCards: url.includes(STAGING_REF) && body.refuse_cards === true,
      did: {},
      notes: [],
    };
    // Each step by itself: one that fails never stops the others.
    for (const [name, step] of [['wake', wakePlans], ['payments', payments], ['links', linkHolds], ['requests', requests], ['stale links', staleLinks], ['end', endQuestions], ['late', lateReturns]] as const) {
      try {
        await step(run);
      } catch (cause) {
        console.error(LOG, name, cause instanceof Error ? cause.message : cause);
        run.notes.push(`${name} failed: ${cause instanceof Error ? cause.message : 'unknown'}`);
      }
    }
    console.log(LOG, JSON.stringify(run.did));
    return jsonResponse({ ok: true, dry_run: run.dryRun, at: new Date(run.nowMs).toISOString(), did: run.did, notes: run.notes.slice(0, 50) });
  } catch (cause) {
    console.error(LOG, cause instanceof Error ? cause.message : cause);
    return jsonResponse({ ok: false, error: 'failed' }, 500);
  }
});
