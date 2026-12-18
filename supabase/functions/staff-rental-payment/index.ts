// Staff take the first payment for a rental made in New Rental (feat-030).
// The card on the staff member's screen still goes through simple-booking; this
// function is the other two ways of "How is the customer paying?":
//
//   record   Paid in person (cash, the shop's card machine, a bank transfer).
//            Recorded the same way the rental's Add payment -> Record payment
//            does: a Completed payment row, then apply-payment matches it to the
//            charges. No second way of recording money.
//   link     Email a Stripe payment page for what is owed (send-invoice-email,
//            the same email Add payment -> Email Stripe link sends).
//   resend   A fresh link for what is still owed, after the last one expired.
//
// THE LINK NEVER CANCELS THE RENTAL. create-checkout-session stamps the rental as
// the session's client_reference_id, and the webhook cancels a still-Pending
// rental when such a session expires. These sessions carry the rental in
// metadata only (as simple-booking/addons.ts does), so payment is still matched
// and an expired link changes nothing. Staff decide: Send a new link, or Cancel.
//
// The amount is never taken from the browser: what the rental owes is added up
// here from its charges, and the browser's figure is only checked against it.
import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.57.4';
import { handleCors, jsonResponse } from '../_shared/cors.ts';
import { CUSTOMER_ACCOUNT_COLUMNS, getCustomerIdForAccount } from '../_shared/customer-account.ts';
import { getChargePlatformAccount, getConnectAccountId, getStripeClientForAccount } from '../_shared/stripe-client.ts';
import { centsOwed, priceMatches, PAID_IN_PERSON_METHODS, VOIDED_LINK_NOTE } from '../_shared/staff-payment-rules.ts';

// deno-lint-ignore no-explicit-any
type Row = Record<string, any>;
type Sb = SupabaseClient;

const refuse = (status: number, code: string, error: string) => jsonResponse({ ok: false, code, error }, status);
const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const today = () => new Date().toISOString().slice(0, 10);
const dollars = (cents: number) => Math.round(cents) / 100;

async function callFunction(name: string, body: Row): Promise<{ ok: boolean; data: Row }> {
  const res = await fetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/${name}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')}` },
    body: JSON.stringify(body),
  });
  return { ok: res.ok, data: await res.json().catch(() => ({})) };
}

/** The signed-in staff member, if they may take money on this tenant's rentals. */
async function staffFor(sb: Sb, req: Request): Promise<{ staff?: Row; fail?: Response }> {
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const { data } = token ? await sb.auth.getUser(token) : { data: { user: null } };
  if (!data?.user) return { fail: refuse(401, 'signed_out', 'Please sign in again.') };
  const { data: staff } = await sb.from('app_users').select('id, tenant_id, role, is_active, name, email, is_super_admin')
    .eq('auth_user_id', data.user.id).maybeSingle();
  // A super admin has no company of their own and may act for any company, as in the rest of the portal.
  if (!staff || staff.is_active === false || (!staff.tenant_id && staff.is_super_admin !== true)) return { fail: refuse(403, 'not_staff', 'Only company staff can do this.') };
  if (staff.role === 'viewer') return { fail: refuse(403, 'view_only', 'View-only staff cannot take payments.') };
  if (staff.role === 'manager') {
    const { data: perm } = await sb.from('manager_permissions').select('access_level')
      .eq('app_user_id', staff.id).eq('tab_key', 'rentals').maybeSingle();
    if (perm?.access_level !== 'editor') return { fail: refuse(403, 'view_only', 'You can view rentals but not take payments.') };
  }
  return { staff };
}

async function owedCents(sb: Sb, rentalId: string): Promise<number> {
  const { data, error } = await sb.from('ledger_entries').select('remaining_amount').eq('rental_id', rentalId).eq('type', 'Charge');
  if (error) throw error;
  return centsOwed((data ?? []).map((r) => r.remaining_amount));
}

async function history(sb: Sb, staff: Row, rentalId: string, action: string, details: Row) {
  await sb.from('audit_logs').insert({
    actor_id: staff.id, tenant_id: staff.tenant_id, action, entity_type: 'rental', entity_id: rentalId, details, activity_source: 'tenant_user',
  }).then(({ error }) => { if (error) console.error('[staff-rental-payment] history not written:', error.message); });
}

async function settle(sb: Sb, rentalId: string) {
  if ((await owedCents(sb, rentalId)) === 0) {
    await sb.from('rentals').update({ payment_status: 'fulfilled', updated_at: new Date().toISOString() }).eq('id', rentalId);
    return true;
  }
  return false;
}

/* ------------------------------- paid in person ------------------------------- */

async function record(sb: Sb, staff: Row, rental: Row, body: Row): Promise<Response> {
  const method = text(body.method);
  if (!PAID_IN_PERSON_METHODS.includes(method)) return refuse(400, 'bad_method', 'Choose how they paid.');
  const note = text(body.note).slice(0, 200);
  const owed = await owedCents(sb, rental.id);
  if (owed === 0) return refuse(409, 'already_paid', 'This rental is already paid. Nothing was recorded.');
  if (!priceMatches(owed, body.expectedCents)) return refuse(409, 'price_changed', 'The price has changed. Nothing was recorded.');

  // Two presses at once: only the press that moves the rental's updated_at on from what it read may record.
  const { data: claimed } = await sb.from('rentals').update({ updated_at: new Date().toISOString() })
    .eq('id', rental.id).eq('updated_at', rental.updated_at).select('id');
  if (!claimed?.length) return refuse(409, 'already_paid', 'This rental is already paid. Nothing was recorded.');

  const { data: payment, error } = await sb.from('payments').insert({
    customer_id: rental.customer_id, vehicle_id: rental.vehicle_id, rental_id: rental.id, tenant_id: rental.tenant_id,
    amount: dollars(owed), remaining_amount: dollars(owed), payment_date: today(), method,
    payment_type: 'Payment', status: 'Completed', verification_status: 'approved', booking_source: 'admin', created_by: staff.id,
  }).select('id, created_at').single();
  if (error) throw error;

  // Two presses at once: both may have read the same amount owed. The first row wins.
  const { data: rivals } = await sb.from('payments').select('id').eq('rental_id', rental.id).eq('booking_source', 'admin')
    .in('status', ['Completed', 'Applied']).is('stripe_checkout_session_id', null).gte('created_at', new Date(Date.now() - 60_000).toISOString())
    .order('created_at').order('id');
  if (rivals && rivals.length > 1 && rivals[0].id !== payment.id) {
    await sb.from('payments').delete().eq('id', payment.id);
    return refuse(409, 'already_paid', 'This rental is already paid. Nothing was recorded.');
  }

  const applied = await callFunction('apply-payment', { paymentId: payment.id });
  if (!applied.ok || applied.data?.ok === false) {
    await sb.from('ledger_entries').delete().eq('payment_id', payment.id).eq('type', 'Payment');
    await sb.from('payments').delete().eq('id', payment.id);
    return refuse(500, 'not_recorded', 'The payment could not be recorded. Nothing was saved. Try again.');
  }
  const paid = await settle(sb, rental.id);
  // A link emailed before must not take the same money again. Never fails the recording.
  if (paid) {
    try {
      const { data: tenant } = await sb.from('tenants').select('*').eq('id', rental.tenant_id).single();
      if (tenant && tenant.payment_provider !== 'square') await closeOldLinks(sb, tenant, rental.id);
    } catch (cause) {
      console.error('[staff-rental-payment] old link not closed:', rental.id, cause instanceof Error ? cause.message : cause);
    }
  }
  await history(sb, staff, rental.id, 'payment_created', { amount: dollars(owed), method, note: note || null, by: staff.name ?? staff.email, how: 'paid_in_person' });
  return jsonResponse({ ok: true, paid, amountCents: owed, method });
}

/* ------------------------------ email a payment link ------------------------------ */

function stripeFor(tenant: Row) {
  const account = getChargePlatformAccount(tenant);
  const mode = tenant.stripe_mode === 'live' ? 'live' : 'test';
  const connect = getConnectAccountId(tenant as Parameters<typeof getConnectAccountId>[0]) ?? null;
  return { account, mode, connect, stripe: getStripeClientForAccount(account, mode), options: connect ? { stripeAccount: connect } : undefined };
}

/** Earlier links for this rental are closed, so the same money cannot be paid twice. */
async function closeOldLinks(sb: Sb, tenant: Row, rentalId: string) {
  const { data: rows } = await sb.from('payments').select('id, stripe_checkout_session_id').eq('rental_id', rentalId)
    .eq('status', 'Pending').eq('booking_source', 'admin').not('stripe_checkout_session_id', 'is', null);
  if (!rows?.length) return;
  const { stripe, options } = stripeFor(tenant);
  for (const row of rows) {
    const session = await stripe.checkout.sessions.retrieve(row.stripe_checkout_session_id, undefined, options).catch(() => null);
    if (session?.status === 'complete') continue; // paid this second: the webhook records it
    if (session?.status === 'open') await stripe.checkout.sessions.expire(session.id, undefined, options).catch(() => {});
    await sb.from('payments').update({ status: 'Reversed', remaining_amount: 0, capture_status: 'expired', refund_reason: VOIDED_LINK_NOTE, updated_at: new Date().toISOString() })
      .eq('id', row.id).eq('status', 'Pending');
  }
}

async function link(sb: Sb, staff: Row, rental: Row, body: Row, req: Request, again: boolean): Promise<Response> {
  const { data: tenant } = await sb.from('tenants').select('*').eq('id', rental.tenant_id).single();
  if (tenant.payment_provider === 'square') return refuse(409, 'no_links', 'Payment links are not available for this company.');
  const { data: customer } = await sb.from('customers').select('id, name, email').eq('id', rental.customer_id).single();
  const email = text(customer?.email);
  if (!email) return refuse(422, 'no_email', 'This customer has no email address. Add one, or choose another way to pay.');
  const owed = await owedCents(sb, rental.id);
  if (owed === 0) return refuse(409, 'already_paid', 'This rental is already paid.');
  if (!again && !priceMatches(owed, body.expectedCents)) return refuse(409, 'price_changed', 'The price has changed. Nothing was sent.');

  await closeOldLinks(sb, tenant, rental.id);
  const { account, mode, connect, stripe, options } = stripeFor(tenant);
  const { data: ids } = await sb.from('customers').select(CUSTOMER_ACCOUNT_COLUMNS).eq('id', customer.id).maybeSingle();
  const stripeCustomer = ids
    ? await getCustomerIdForAccount({ supabase: sb as unknown as Parameters<typeof getCustomerIdForAccount>[0]['supabase'], stripe, account, stripeAccount: connect, customerRowId: customer.id, customer: ids })
    : null;
  // Only a Drive247 site may be the page Stripe returns the customer to.
  const asked = text(body.origin);
  const origin = /^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)*\.drive-247\.com$/i.test(asked) || /^http:\/\/[a-z0-9.-]*localhost(:\d+)?$/i.test(asked)
    ? asked
    : `https://${tenant.slug}.drive-247.com`;
  const page = `${origin}/portal/rentals/${rental.id}`;
  const session = await stripe.checkout.sessions.create({
    mode: 'payment',
    payment_method_types: ['card'],
    line_items: [{ quantity: 1, price_data: {
      currency: String(tenant.currency_code ?? 'USD').toLowerCase(),
      unit_amount: owed,
      product_data: { name: `Rental ${rental.rental_number ?? ''}`.trim(), description: tenant.company_name ?? undefined },
    } }],
    ...(stripeCustomer ? { customer: stripeCustomer } : { customer_email: email }),
    // The card is kept for charges after the rental, as on the booking site.
    payment_intent_data: { setup_future_usage: 'off_session' },
    success_url: `${page}?paid=rental`,
    cancel_url: page,
    // No client_reference_id: see the top of this file.
    metadata: { rental_id: rental.id, tenant_id: tenant.id, tenant_slug: tenant.slug, stripe_mode: mode, source: 'staff_link' },
  }, options);
  const { error } = await sb.from('payments').insert({
    rental_id: rental.id, customer_id: customer.id, vehicle_id: rental.vehicle_id, tenant_id: tenant.id,
    amount: dollars(owed), remaining_amount: dollars(owed), payment_date: today(), method: 'Card', payment_type: 'Payment',
    status: 'Pending', verification_status: 'pending', capture_status: 'requires_capture',
    stripe_checkout_session_id: session.id, platform_account: account, booking_source: 'admin', created_by: staff.id,
  });
  if (error || !session.url) {
    await stripe.checkout.sessions.expire(session.id, undefined, options).catch(() => {});
    throw error ?? new Error('Stripe returned no checkout address');
  }
  const sent = await callFunction('send-invoice-email', {
    rentalId: rental.id, customerName: customer.name, amount: dollars(owed), tenantId: tenant.id,
    recipientEmail: email, paymentUrl: session.url, overrideAmount: dollars(owed),
  });
  if (!sent.ok) {
    await stripe.checkout.sessions.expire(session.id, undefined, options).catch(() => {});
    await sb.from('payments').update({ status: 'Reversed', remaining_amount: 0, capture_status: 'expired', refund_reason: VOIDED_LINK_NOTE }).eq('stripe_checkout_session_id', session.id);
    return refuse(502, 'not_sent', 'The email could not be sent. Nothing was charged. Try again.');
  }
  await history(sb, staff, rental.id, 'payment_link_sent', { amount: dollars(owed), email, again, by: staff.name ?? staff.email });
  return jsonResponse({ ok: true, email, amountCents: owed, sentAt: new Date().toISOString() });
}

Deno.serve(async (req) => {
  const cors = handleCors(req);
  if (cors) return cors;
  try {
    const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
    const body = await req.json().catch(() => ({}));
    const rentalId = text(body.rentalId);
    if (!UUID_RE.test(rentalId)) return refuse(400, 'bad_request', 'The request could not be read.');
    const { staff, fail } = await staffFor(sb, req);
    if (fail) return fail;
    let query = sb.from('rentals').select('id, tenant_id, customer_id, vehicle_id, rental_number, status, updated_at').eq('id', rentalId);
    if (staff!.tenant_id) query = query.eq('tenant_id', staff!.tenant_id);
    const { data: rental } = await query.maybeSingle();
    if (!rental) return refuse(404, 'not_found', 'That rental was not found.');
    // The history and the money are always the rental's company.
    if (!staff!.tenant_id) staff!.tenant_id = rental.tenant_id;
    if (['Cancelled', 'Rejected', 'Closed'].includes(rental.status)) return refuse(409, 'not_open', 'This rental is not open, so no payment can be taken.');
    switch (body.action) {
      case 'record': return await record(sb, staff!, rental, body);
      case 'link': return await link(sb, staff!, rental, body, req, false);
      case 'resend': return await link(sb, staff!, rental, body, req, true);
      default: return refuse(400, 'bad_request', 'The request could not be read.');
    }
  } catch (cause) {
    console.error('[staff-rental-payment]', cause instanceof Error ? cause.message : cause);
    return refuse(500, 'failed', 'Something went wrong. Nothing was charged. Try again.');
  }
});
