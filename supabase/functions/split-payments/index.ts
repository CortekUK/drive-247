// split-payments — the buttons of the one-rental model (feat-033).
//
// The hourly job (split-payments-run) does what happens by itself. This is what
// people press:
//
//   STAFF (may change rentals: not view-only)
//   take            { split_id }                 put a waiting payment on the bill now and take it from the card on file
//   late            { rental_id, days }          add the late days to the bill, then try the card on file
//   extend          { rental_id, new_end, periods, request_id? }
//                                                move the return day later; the new days follow the rental's split
//   decline         { request_id, note? }        say no to a customer's request to stay longer
//
//   THE CUSTOMER (signed in, their own rental) — staff may use these too
//   pay-early       { split_id }                 put their next payment on the bill now; they then pay it as usual
//   put-back        { split_id }                 they closed the card form without paying: that payment waits for its own day again
//   ask-extension   { rental_id, new_end }       ask to keep the car until a later day
//   answer          { rental_id, answer }        "return" (I'll return it) or "withdraw" (take the request back)
//
// Who may do what is decided twice: here, and again inside the database
// functions, which are called AS the person who pressed the button. A rental
// that is not theirs is "not found", never "not allowed".
import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.57.4';
import { handleCors, jsonResponse } from '../_shared/cors.ts';
import { readTenantOnV2ById } from '../_shared/lean-tenants.ts';
import { amountToCents, todayIn } from '../_shared/split-payments-rules.ts';
import {
  cancelOpenCardForms, chargeCardOnFile, closeLinksIfSettled, emailCustomer, esc, history, loadRentalCtx, owedCents, prettyDay, splitRows, tellCompany, type RentalCtx, type Row,
} from '../_shared/split-payments-server.ts';

type Sb = SupabaseClient;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const refuse = (status: number, code: string, error: string) => jsonResponse({ ok: false, code, error }, status);
const NOT_FOUND = () => refuse(404, 'not_found', 'That rental was not found.');

/** The signed-in staff member who may change rentals, or why not. */
async function staffOf(sb: Sb, userId: string): Promise<{ staff?: Row; fail?: Response }> {
  const { data: staff } = await sb.from('app_users').select('id, tenant_id, role, is_active, name, email, is_super_admin').eq('auth_user_id', userId).maybeSingle();
  if (!staff || staff.is_active === false || (!staff.tenant_id && staff.is_super_admin !== true)) return { fail: NOT_FOUND() };
  if (staff.role === 'viewer') return { fail: refuse(403, 'view_only', 'View-only staff cannot take payments or change rentals.') };
  if (staff.role === 'manager') {
    const { data: perm } = await sb.from('manager_permissions').select('access_level').eq('app_user_id', staff.id).eq('tab_key', 'rentals').maybeSingle();
    if (perm?.access_level !== 'editor') return { fail: refuse(403, 'view_only', 'You can view rentals but not change them.') };
  }
  return { staff };
}

/** After a charge was put on the bill: take what it added from the card on file, and say plainly what happened. */
async function takeNow(sb: Sb, ctx: RentalCtx, a: { cents: number; key: string; what: string }) {
  const owed = Math.min(a.cents, await owedCents(sb, ctx.rental.id));
  // The money is in: a page emailed for it before must not take it again. Never fails the press.
  const settled = () => closeLinksIfSettled(sb, ctx).catch((cause) => console.error('[split-payments] old link not closed:', ctx.rental.id, cause));
  if (owed <= 0) {
    await settled();
    return { paid: true, amountCents: 0, note: 'Nothing was left to pay: it was covered by money already on the rental.' };
  }
  const result = await chargeCardOnFile(sb, ctx, { cents: owed, key: a.key, what: a.what });
  if (result.ok) {
    await settled();
    return { paid: true, amountCents: owed, note: `${ctx.money(owed)} was taken from the card on file.` };
  }
  const why = result.code === 'no_card'
    ? 'There is no card on file.'
    : result.code === 'needs_customer'
      ? 'The bank needs the customer to approve it themselves.'
      : result.code === 'declined'
        ? 'The card on file was declined.'
        : 'The card could not be charged.';
  return { paid: false, amountCents: owed, code: result.code, note: `${ctx.money(owed)} is on the bill. ${why} Take it another way from Take a payment.` };
}

Deno.serve(async (req) => {
  const cors = handleCors(req);
  if (cors) return cors;
  if (req.method !== 'POST') return refuse(405, 'bad_request', 'The request could not be read.');
  try {
    const url = Deno.env.get('SUPABASE_URL')!;
    const sb = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
    const bearer = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
    const { data: who } = bearer ? await sb.auth.getUser(bearer) : { data: { user: null } };
    if (!who?.user) return refuse(401, 'signed_out', 'Please sign in again.');
    // The database functions are called as this person, so they see who is asking.
    const asUser = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: `Bearer ${bearer}` } },
    });
    const body: Row = await req.json().catch(() => ({}));
    const action = text(body.action);

    /* ─────────────── the customer's own buttons (staff may use them too) ─────────────── */

    if (action === 'pay-early') {
      if (!UUID_RE.test(text(body.split_id))) return refuse(400, 'bad_request', 'The request could not be read.');
      const { data, error } = await asUser.rpc('v2_bill_split_payment', { p_split_id: body.split_id });
      if (error) throw error;
      if (!data?.ok) return refuse(409, 'refused', data?.reason ?? 'That payment could not be brought forward.');
      const ctx = await loadRentalCtx(sb, data.rental_id);
      return jsonResponse({ ok: true, rentalId: data.rental_id, owedCents: ctx ? await owedCents(sb, ctx.rental.id) : amountToCents(data.total) });
    }

    if (action === 'put-back') {
      const splitId = text(body.split_id);
      if (!UUID_RE.test(splitId)) return refuse(400, 'bad_request', 'The request could not be read.');
      const { data: found } = await sb.from('rental_split_payments').select('rental_id').eq('id', splitId).maybeSingle();
      if (!found) return NOT_FOUND();
      const { data: renter, error: renterError } = await asUser.rpc('v2_is_renter_of', { p_rental: found.rental_id });
      if (renterError) throw renterError;
      if (renter !== true) return NOT_FOUND();
      const ctx = await loadRentalCtx(sb, found.rental_id);
      if (!ctx) return NOT_FOUND();
      const left = () => jsonResponse({ ok: true, putBack: false });
      const rows = await splitRows(sb, found.rental_id);
      const row = rows.find((r) => r.id === splitId);
      // Only a payment brought forward and untouched since: its own day is still to come, nothing
      // of it is paid, no card was tried for it, and nothing after it is on the bill.
      if (!row || row.status !== 'billed' || (row.seq === 1 && row.kind !== 'extension') || Number(row.attempts) > 0) return left();
      if (row.charge_on <= todayIn(ctx.timeZone, Date.now())) return left();
      if (amountToCents(row.remaining_amount) !== amountToCents(row.total_amount)) return left();
      if (rows.some((r) => r.seq > row.seq && r.status === 'billed')) return left();
      if (!(await cancelOpenCardForms(sb, ctx))) return left();

      // Off the bill first, and only charges nobody paid towards; then the payment waits again.
      const ids = [row.rental_charge_id, row.tax_charge_id].filter(Boolean) as string[];
      const { data: charges } = await sb.from('ledger_entries').select('id, amount, remaining_amount').in('id', ids);
      if (!ids.length || charges?.length !== ids.length || charges.some((c) => amountToCents(c.amount) !== amountToCents(c.remaining_amount))) return left();
      const { data: waiting, error: backError } = await sb.from('rental_split_payments')
        .update({ status: 'scheduled', billed_at: null, rental_charge_id: null, tax_charge_id: null, updated_at: new Date().toISOString() })
        .eq('id', splitId).eq('status', 'billed').eq('attempts', 0).select('id');
      if (backError) throw backError;
      if (!waiting?.length) return left();
      const { error: offError } = await sb.from('ledger_entries').delete().in('id', ids).eq('rental_id', found.rental_id).eq('type', 'Charge');
      if (offError) {
        // Still on the bill: say so on the plan too, or it would be billed twice.
        await sb.from('rental_split_payments').update({ status: 'billed', billed_at: row.billed_at, rental_charge_id: row.rental_charge_id, tax_charge_id: row.tax_charge_id }).eq('id', splitId);
        throw offError;
      }
      return jsonResponse({ ok: true, putBack: true });
    }

    if (action === 'ask-extension') {
      const rentalId = text(body.rental_id);
      const newEnd = text(body.new_end);
      if (!UUID_RE.test(rentalId) || !DAY_RE.test(newEnd)) return refuse(400, 'bad_request', 'Pick the day you want to keep the car until.');
      const { data, error } = await asUser.rpc('v2_request_extension', { p_rental_id: rentalId, p_new_end: newEnd });
      if (error) throw error;
      if (!data?.ok) return refuse(409, 'refused', data?.reason ?? 'That could not be asked for.');
      const ctx = await loadRentalCtx(sb, rentalId);
      if (ctx) {
        const { data: request } = await sb.from('rental_extension_requests').select('asked_by').eq('id', data.id).maybeSingle();
        if (request?.asked_by === 'customer') {
          await tellCompany(sb, ctx, {
            key: `ext-ask:${data.id}`, type: 'extension_requested',
            title: `Wants to keep the car longer: rental ${ctx.rental.rental_number ?? ''}`.trim(),
            message: `${ctx.customer?.name ?? 'The customer'} asked to keep the ${ctx.carName} until ${prettyDay(newEnd)} instead of ${prettyDay(ctx.rental.end_date)}. Say yes or no on the rental's Payments page.`,
          });
        }
        await history(sb, ctx, 'extension_requested', { until: newEnd, from: ctx.rental.end_date, by: request?.asked_by ?? 'customer' });
      }
      return jsonResponse({ ok: true, id: data.id });
    }

    if (action === 'answer') {
      const rentalId = text(body.rental_id);
      const answer = text(body.answer);
      if (!UUID_RE.test(rentalId) || !['return', 'withdraw'].includes(answer)) return refuse(400, 'bad_request', 'The request could not be read.');
      const { data, error } = await asUser.rpc('v2_answer_end', { p_rental_id: rentalId, p_answer: answer });
      if (error) throw error;
      if (!data?.ok) return refuse(409, 'refused', data?.reason ?? 'That could not be saved.');
      return jsonResponse({ ok: true });
    }

    /* ───────────────────────────────── staff only ───────────────────────────────── */

    const { staff, fail } = await staffOf(sb, who.user.id);
    if (fail) return fail;
    const mine = (tenantId: string) => staff!.is_super_admin === true || staff!.tenant_id === tenantId;

    if (action === 'take') {
      const splitId = text(body.split_id);
      if (!UUID_RE.test(splitId)) return refuse(400, 'bad_request', 'The request could not be read.');
      const { data: row } = await sb.from('rental_split_payments').select('id, rental_id, tenant_id, seq, label').eq('id', splitId).maybeSingle();
      if (!row || !mine(row.tenant_id)) return NOT_FOUND();
      const { data: billed, error } = await asUser.rpc('v2_bill_split_payment', { p_split_id: splitId });
      if (error) throw error;
      if (!billed?.ok) return refuse(409, 'refused', billed?.reason ?? 'That payment could not be taken.');
      const ctx = await loadRentalCtx(sb, row.rental_id);
      if (!ctx) return NOT_FOUND();
      const fresh = (await splitRows(sb, row.rental_id)).find((r) => r.id === splitId);
      const remaining = amountToCents(fresh?.remaining_amount);
      // Each press is its own try, so a second press after a refusal really tries again.
      const taken = await takeNow(sb, ctx, { cents: remaining, key: `${splitId}-staff-${Date.now()}`, what: row.label ?? `Payment ${row.seq}` });
      await history(sb, ctx, taken.paid ? 'split_payment_taken' : 'split_payment_billed', { seq: row.seq, amount: taken.amountCents / 100, how: taken.paid ? 'card_on_file' : 'on_the_bill', by: staff!.name ?? staff!.email }, staff!.id);
      return jsonResponse({ ok: true, ...taken });
    }

    if (action === 'late') {
      const rentalId = text(body.rental_id);
      const days = Number(body.days);
      if (!UUID_RE.test(rentalId) || !Number.isInteger(days)) return refuse(400, 'bad_request', 'The request could not be read.');
      const ctx = await loadRentalCtx(sb, rentalId);
      if (!ctx || !mine(ctx.tenant.id)) return NOT_FOUND();
      // A rental made in v1 by a company still on v1 is often never closed, so its "late" days are
      // not real ones. Those are charged by hand, as in v1 (19 Dec 2026).
      const { data: plan } = await sb.from('rental_payment_plans').select('rental_id').eq('rental_id', rentalId).maybeSingle();
      if (!plan && !(await readTenantOnV2ById(sb, ctx.tenant.id))) {
        return refuse(409, 'made_in_v1', 'This rental was made in v1. If the car is back, close the rental. If it is really late, add a charge.');
      }
      const { data, error } = await asUser.rpc('v2_charge_late_days', { p_rental_id: rentalId, p_days: days });
      if (error) throw error;
      if (!data?.ok) return refuse(409, 'refused', data?.reason ?? 'The late days could not be added.');
      const cents = amountToCents(data.total);
      const taken = await takeNow(sb, ctx, { cents, key: `late-${rentalId}-${days}-${Date.now()}`, what: `Late return, ${data.days} ${data.days === 1 ? 'day' : 'days'}` });
      await history(sb, ctx, 'late_days_charged', { days: data.days, amount: cents / 100, paid: taken.paid, by: staff!.name ?? staff!.email }, staff!.id);
      await emailCustomer(sb, ctx, {
        key: `late-charged:${rentalId}:${days}`,
        subject: `Late return: ${ctx.money(cents)}`,
        title: 'Late days added to your rental',
        paragraphs: [
          `${esc(ctx.tenant.company_name ?? 'The company')} added <strong>${data.days} late ${data.days === 1 ? 'day' : 'days'}</strong> to your ${esc(ctx.carName)}: <strong>${esc(ctx.money(cents))}</strong>.`,
          taken.paid ? 'It was taken from your card on file.' : 'Open your rental to pay it.',
        ],
        buttons: [{ label: 'See your rental', href: ctx.rentalUrl }],
      });
      return jsonResponse({ ok: true, days: data.days, totalCents: cents, ...taken });
    }

    if (action === 'extend') {
      const rentalId = text(body.rental_id);
      const newEnd = text(body.new_end);
      const requestId = text(body.request_id) || null;
      if (!UUID_RE.test(rentalId) || !DAY_RE.test(newEnd) || !Array.isArray(body.periods) || (requestId && !UUID_RE.test(requestId))) {
        return refuse(400, 'bad_request', 'The request could not be read.');
      }
      const ctx = await loadRentalCtx(sb, rentalId);
      if (!ctx || !mine(ctx.tenant.id)) return NOT_FOUND();
      const oldEnd = ctx.rental.end_date;
      const periods = (body.periods as Row[]).map((p) => ({
        start: text(p.start), end: text(p.end), charge_on: text(p.charge_on) || null, rental: Number(p.rental), tax: Number(p.tax),
      }));
      if (periods.some((p) => !DAY_RE.test(p.start) || !DAY_RE.test(p.end) || !Number.isFinite(p.rental) || !Number.isFinite(p.tax))) {
        return refuse(400, 'bad_request', 'The payments for the new days could not be read.');
      }
      const { data, error } = await asUser.rpc('v2_extend_rental', { p_rental_id: rentalId, p_new_end: newEnd, p_periods: periods, p_request_id: requestId });
      if (error) throw error;
      if (!data?.ok) return refuse(409, 'refused', data?.reason ?? 'The rental could not be made longer.');
      const billedNow = amountToCents(data.billed_now);
      const taken = billedNow > 0 ? await takeNow(sb, ctx, { cents: billedNow, key: `ext-${rentalId}-${newEnd}-${Date.now()}`, what: `Extra days until ${prettyDay(newEnd)}` }) : null;
      const total = periods.reduce((sum, p) => sum + amountToCents(p.rental) + amountToCents(p.tax), 0);
      await history(sb, ctx, 'rental_extended', { from: oldEnd, until: newEnd, amount: total / 100, payments: periods.length, by: staff!.name ?? staff!.email }, staff!.id);
      await emailCustomer(sb, ctx, {
        key: `ext-yes:${rentalId}:${newEnd}`,
        subject: `Your rental now ends on ${prettyDay(newEnd)}`,
        title: 'You can keep the car longer',
        paragraphs: [
          `Your ${esc(ctx.carName)} is now due back on <strong>${esc(prettyDay(newEnd))}</strong> instead of ${esc(prettyDay(oldEnd))}.`,
          periods.length > 1
            ? `The extra days cost ${esc(ctx.money(total))}, in ${periods.length} payments. Each is taken the day before the days it covers.`
            : `The extra days cost ${esc(ctx.money(total))}.${taken?.paid ? ' It was taken from your card on file.' : billedNow > 0 ? ' Open your rental to pay it.' : ' It is taken the day before they start.'}`,
        ],
        buttons: [{ label: 'See your rental', href: ctx.rentalUrl }],
      });
      return jsonResponse({ ok: true, endDate: newEnd, billedNowCents: billedNow, ...(taken ?? { paid: false, note: 'The new days are on the payment plan.' }) });
    }

    if (action === 'decline') {
      const requestId = text(body.request_id);
      if (!UUID_RE.test(requestId)) return refuse(400, 'bad_request', 'The request could not be read.');
      const { data: request } = await sb.from('rental_extension_requests').select('id, rental_id, tenant_id, requested_end_date').eq('id', requestId).maybeSingle();
      if (!request || !mine(request.tenant_id)) return NOT_FOUND();
      const { data, error } = await asUser.rpc('v2_decline_extension', { p_request_id: requestId, p_note: text(body.note) || null });
      if (error) throw error;
      if (!data?.ok) return refuse(409, 'refused', data?.reason ?? 'That request could not be answered.');
      // Asking to stay longer counted as their answer. It was refused, so the question is open again
      // and the hourly job still asks before the car is due back.
      const { error: openError } = await sb.from('rental_payment_plans').update({ end_answer: null, end_answered_at: null, updated_at: new Date().toISOString() })
        .eq('rental_id', request.rental_id).eq('end_answer', 'keep');
      if (openError) console.error('[split-payments] answer not cleared:', request.rental_id, openError.message);
      const ctx = await loadRentalCtx(sb, request.rental_id);
      if (ctx) {
        const note = text(body.note).slice(0, 300);
        await history(sb, ctx, 'extension_declined', { until: request.requested_end_date, note: note || null, by: staff!.name ?? staff!.email }, staff!.id);
        await emailCustomer(sb, ctx, {
          key: `ext-no:${requestId}`,
          subject: 'About keeping your car longer',
          title: "The car can't be kept longer this time",
          paragraphs: [
            `${esc(ctx.tenant.company_name ?? 'The company')} could not extend your ${esc(ctx.carName)} to ${esc(prettyDay(request.requested_end_date))}. It is still due back on <strong>${esc(prettyDay(ctx.rental.end_date))}</strong>.`,
            ...(note ? [`Their note: ${esc(note)}`] : []),
          ],
          buttons: [{ label: 'See your rental', href: ctx.rentalUrl }],
        });
      }
      return jsonResponse({ ok: true });
    }

    return refuse(400, 'bad_request', 'The request could not be read.');
  } catch (cause) {
    console.error('[split-payments]', cause instanceof Error ? cause.message : cause);
    return refuse(500, 'failed', 'Something went wrong. Nothing was changed. Try again.');
  }
});
