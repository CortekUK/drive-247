// booking-requests — asking for a car at a company that takes cash for now (feat-030, spec 06).
//
//   THE CUSTOMER (signed in with the code from their email, their own rental)
//   send      { rental_id }           the email is proved: tell the company, and start the 24 hours
//   withdraw  { rental_id }           take the request back while nobody has answered
//
//   STAFF (may change rentals: not view-only)
//   accept    { rental_id }           the car is theirs; they pay at pickup
//   decline   { rental_id, note? }    the car is free again
//
// No money moves here. A request nobody answers in time is declined by the
// hourly job (split-payments-run). Every answer is one update of the rental's own
// row that only works while it is still waiting, so an accept, a decline, a
// "take it back" and the job can never both win, and only the winner sends mail.
// A rental that is not theirs is "not found", never "not allowed".
import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.57.4';
import { handleCors, jsonResponse } from '../_shared/cors.ts';
import { MONEY_TAKEN, requestState, type RequestState } from '../_shared/booking-request-rules.ts';
import { linkHoldEndsMs, zonedMs } from '../_shared/split-payments-rules.ts';
import {
  emailCustomer, esc, history, loadRentalCtx, owedCents, prettyDay, prettyTime, tellCompany, type RentalCtx, type Row,
} from '../_shared/split-payments-server.ts';

type Sb = SupabaseClient;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const refuse = (status: number, code: string, error: string) => jsonResponse({ ok: false, code, error }, status);
const NOT_FOUND = () => refuse(404, 'not_found', 'That booking was not found.');
const OVER = () => refuse(409, 'over', 'This request is not open any more and the car was let go. Please book again.');
const ANSWERED = () => refuse(409, 'answered', 'This request has already been answered. Refresh the page to see it.');

/** The signed-in staff member who may change rentals, or why not. The same rule as split-payments. */
async function staffOf(sb: Sb, userId: string): Promise<{ staff?: Row; fail?: Response }> {
  const { data: staff } = await sb.from('app_users').select('id, tenant_id, role, is_active, name, email, is_super_admin').eq('auth_user_id', userId).maybeSingle();
  if (!staff || staff.is_active === false || (!staff.tenant_id && staff.is_super_admin !== true)) return { fail: NOT_FOUND() };
  if (staff.role === 'viewer') return { fail: refuse(403, 'view_only', 'View-only staff cannot answer booking requests.') };
  if (staff.role === 'manager') {
    const { data: perm } = await sb.from('manager_permissions').select('access_level').eq('app_user_id', staff.id).eq('tab_key', 'rentals').maybeSingle();
    if (perm?.access_level !== 'editor') return { fail: refuse(403, 'view_only', 'You can view rentals but not change them.') };
  }
  return { staff };
}

async function stateOf(sb: Sb, rentalId: string): Promise<RequestState | null> {
  const { data, error } = await sb.from('rental_payment_plans')
    .select('status, pay_way, created_by, hold_expires_at, rentals!inner(status, approval_status, payment_status)').eq('rental_id', rentalId).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const rental = data.rentals as unknown as Row;
  return requestState({
    payWay: data.pay_way, madeByStaff: data.created_by !== null, answerBy: data.hold_expires_at, repriced: data.status === 'void',
    status: rental.status, approvalStatus: rental.approval_status, paymentStatus: rental.payment_status,
  });
}

/** Has the company already taken some of the money? A part payment leaves the rental "pending". */
async function moneyTaken(sb: Sb, rentalId: string): Promise<boolean> {
  const { data, error } = await sb.from('payments').select('id').eq('rental_id', rentalId).in('status', MONEY_TAKEN).limit(1);
  if (error) throw error;
  return !!data?.length;
}

/** Change the rental only while it still waits for an answer. False: somebody else was first. */
async function settle(sb: Sb, rentalId: string, change: Row): Promise<boolean> {
  const { data, error } = await sb.from('rentals').update({ ...change, updated_at: new Date().toISOString() })
    .eq('id', rentalId).eq('status', 'Pending').eq('approval_status', 'pending').eq('payment_status', 'pending').select('id');
  if (error) throw error;
  return !!data?.length;
}

const at = (date: string | null, time: string | null) => `${prettyDay(date)}${time ? ` at ${prettyTime(time)}` : ''}`;
const trip = (ctx: RentalCtx) => `${at(ctx.rental.start_date, ctx.rental.pickup_time)} to ${at(ctx.rental.end_date, ctx.rental.return_time)}`;
const company = (ctx: RentalCtx) => ctx.tenant.company_name ?? 'The company';
const number = (ctx: RentalCtx) => ctx.rental.rental_number ?? '';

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
    const body: Row = await req.json().catch(() => ({}));
    const action = text(body.action);
    const rentalId = text(body.rental_id);
    if (!UUID_RE.test(rentalId) || !['send', 'withdraw', 'accept', 'decline'].includes(action)) return refuse(400, 'bad_request', 'The request could not be read.');

    /* ─────────────────────────────── the customer ─────────────────────────────── */

    if (action === 'send' || action === 'withdraw') {
      const asUser = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
        auth: { persistSession: false, autoRefreshToken: false },
        global: { headers: { Authorization: `Bearer ${bearer}` } },
      });
      const { data: theirs, error: theirsError } = await asUser.rpc('v2_is_renter_of', { p_rental: rentalId });
      if (theirsError) throw theirsError;
      if (theirs !== true) return NOT_FOUND();
      const state = await stateOf(sb, rentalId);
      const ctx = state ? await loadRentalCtx(sb, rentalId) : null;
      if (!state || !ctx) return NOT_FOUND();
      const customer = ctx.customer?.name ?? 'The customer';

      if (action === 'withdraw') {
        if (state === 'accepted') return refuse(409, 'answered', 'The company has already accepted this. Ask them to cancel it.');
        if (state === 'over') return OVER();
        if (await moneyTaken(sb, rentalId)) return refuse(409, 'paid', 'The company has already taken a payment for this. Ask them to cancel it.');
        // The rental says "cancelled" in the customer's own list, with these words.
        if (!(await settle(sb, rentalId, { status: 'Cancelled', cancellation_reason: 'You took this request back' }))) return ANSWERED();
        if (state === 'waiting') {
          await tellCompany(sb, ctx, {
            key: `req-back:${rentalId}`, type: 'booking_request_withdrawn',
            title: `Request taken back: rental ${number(ctx)}`.trim(),
            message: `${customer} took back the request for the ${ctx.carName}, ${trip(ctx)}. The car is free again.`,
          });
        }
        await history(sb, ctx, 'booking_request_withdrawn', {});
        return jsonResponse({ ok: true, state: 'over' });
      }

      if (state === 'over') return OVER();
      if (state !== 'unsent') return jsonResponse({ ok: true, state });
      const now = Date.now();
      const answerBy = linkHoldEndsMs(now, zonedMs(ctx.rental.start_date, ctx.rental.pickup_time, ctx.timeZone));
      // Written once: a second press, or a reload, finds it there and tells nobody twice.
      const { data: sent, error: sendError } = await sb.from('rental_payment_plans')
        .update({ hold_expires_at: new Date(answerBy).toISOString(), updated_at: new Date().toISOString() })
        .eq('rental_id', rentalId).is('hold_expires_at', null).select('rental_id');
      if (sendError) throw sendError;
      if (!sent?.length) return jsonResponse({ ok: true, state: (await stateOf(sb, rentalId)) ?? 'over' });
      const total = ctx.money(await owedCents(sb, rentalId));
      const hours = Math.max(1, Math.round((answerBy - now) / 3_600_000));
      const within = `${hours} ${hours === 1 ? 'hour' : 'hours'}`;
      await tellCompany(sb, ctx, {
        key: `req:${rentalId}`, type: 'booking_request',
        title: `Booking request to answer: rental ${number(ctx)}`.trim(),
        message: `${customer} asked for the ${ctx.carName}, ${trip(ctx)}, ${total} to pay at pickup. Accept or decline it on the rental within ${within}, or it is declined by itself.`,
      });
      await emailCustomer(sb, ctx, {
        key: `req:${rentalId}`,
        subject: `We got your request for the ${ctx.carName}`,
        title: 'Your request was sent',
        paragraphs: [
          `${esc(company(ctx))} has your request for the <strong>${esc(ctx.carName)}</strong>, ${esc(trip(ctx))}.`,
          `They will accept or decline it within ${within}, and we will email you either way. Nothing was charged: the price is <strong>${esc(total)}</strong>, and you pay them directly at pickup.`,
        ],
        buttons: [{ label: 'See your request', href: ctx.rentalUrl }],
      });
      await history(sb, ctx, 'booking_request_sent', { amount: total, answer_by: new Date(answerBy).toISOString() });
      return jsonResponse({ ok: true, state: 'waiting' });
    }

    /* ───────────────────────────────── staff only ───────────────────────────────── */

    const { staff, fail } = await staffOf(sb, who.user.id);
    if (fail) return fail;
    const ctx = await loadRentalCtx(sb, rentalId);
    if (!ctx || (staff!.is_super_admin !== true && staff!.tenant_id !== ctx.tenant.id)) return NOT_FOUND();
    const state = await stateOf(sb, rentalId);
    if (!state) return NOT_FOUND();
    if (state === 'unsent') return refuse(409, 'not_sent', 'The customer has not confirmed their email yet.');
    if (state !== 'waiting') return ANSWERED();
    const by = staff!.name ?? staff!.email;

    if (action === 'accept') {
      if (!(await settle(sb, rentalId, { approval_status: 'approved' }))) return ANSWERED();
      const total = ctx.money(await owedCents(sb, rentalId));
      await emailCustomer(sb, ctx, {
        key: `req-yes:${rentalId}`,
        subject: `Your booking is confirmed: ${ctx.carName}`,
        title: 'Your booking is confirmed',
        paragraphs: [
          `${esc(company(ctx))} accepted your booking of the <strong>${esc(ctx.carName)}</strong>, ${esc(trip(ctx))}.`,
          `Pay <strong>${esc(total)}</strong> directly to ${esc(company(ctx))} at pickup, and bring your driver's license. Open your booking to see what is left to do before then.`,
        ],
        buttons: [{ label: 'See your booking', href: ctx.rentalUrl }],
      });
      await history(sb, ctx, 'booking_request_accepted', { amount: total, by }, staff!.id);
      return jsonResponse({ ok: true, state: 'accepted' });
    }

    if (await moneyTaken(sb, rentalId)) return refuse(409, 'paid', 'You have already taken a payment for this booking. Use Cancel rental in Payments instead.');
    const note = text(body.note).slice(0, 300);
    if (!(await settle(sb, rentalId, { status: 'Cancelled', approval_status: 'rejected', cancellation_reason: note || 'rejected_by_admin' }))) return ANSWERED();
    await emailCustomer(sb, ctx, {
      key: `req-no:${rentalId}`,
      subject: `About your request for the ${ctx.carName}`,
      title: 'Your request could not be accepted',
      paragraphs: [
        `${esc(company(ctx))} could not accept your request for the ${esc(ctx.carName)}, ${esc(trip(ctx))}. Nothing was charged.`,
        ...(note ? [`Their note: ${esc(note)}`] : []),
        `You can book another car, or contact ${esc(company(ctx))}.`,
      ],
    });
    await history(sb, ctx, 'booking_request_declined', { note: note || null, by }, staff!.id);
    return jsonResponse({ ok: true, state: 'over' });
  } catch (cause) {
    console.error('[booking-requests]', cause instanceof Error ? cause.message : JSON.stringify(cause));
    return refuse(500, 'failed', 'Something went wrong. Please try again.');
  }
});
