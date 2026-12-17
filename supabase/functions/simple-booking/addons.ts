// Cover and extras bought from the rental's own page (feat-025), each with its
// own checkout page: Stripe's, or our own /checkout page for a company on Square.
//
// WHY NOT create-checkout-session: it stamps the rental id as the session's
// `client_reference_id`, and an unpaid session expires after a day, at which
// point the Stripe webhook cancels any rental still "Pending". A booking here is
// paid and Pending until the company approves it, so a customer who only looked
// at the price of cover would lose it. These sessions carry the rental in
// metadata only: payment is matched the same way, expiry touches nothing.
//
// EXTRAS go on the bill first and are then paid, so the payment lands on them
// whether or not the customer comes back to the page. COVER is the other way
// round: Bonzah can refuse at the last moment, and a bill must never show cover
// nobody issued. Its charge is written once the policy is active (settleCover).
import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.57.4';
import { bonzahFetchWithCredentials, formatDateForBonzah, getBonzahSellability, getTenantBonzahCredentials, resolveBonzahWindow } from '../_shared/bonzah-client.ts';
import { extractStateFromAddress, getStateName } from '../_shared/bonzah-states.ts';
import { CUSTOMER_ACCOUNT_COLUMNS, getCustomerIdForAccount } from '../_shared/customer-account.ts';
import { getChargePlatformAccount, getConnectAccountId, getStripeClientForAccount } from '../_shared/stripe-client.ts';

// deno-lint-ignore no-explicit-any
type Row = Record<string, any>;
type Sb = SupabaseClient;
export type Outcome = { ok: true; body: Row } | { ok: false; status: number; code: string; error: string; extra?: Row };

const no = (status: number, code: string, error: string, extra?: Row): Outcome => ({ ok: false, status, code, error, extra });
const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');
const money = (value: unknown) => Math.round(Number(value ?? 0) * 100) / 100;
const today = () => new Date().toISOString().slice(0, 10);

async function callFunction(name: string, body: Row): Promise<{ ok: boolean; data: Row }> {
  const response = await fetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/${name}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')}` },
    body: JSON.stringify(body),
  });
  return { ok: response.ok, data: await response.json().catch(() => ({})) };
}

function stripeFor(tenant: Row) {
  const account = getChargePlatformAccount(tenant);
  const mode = tenant.stripe_mode === 'live' ? 'live' : 'test';
  const connect = getConnectAccountId(tenant as Parameters<typeof getConnectAccountId>[0]) ?? null;
  return { account, mode, connect, stripe: getStripeClientForAccount(account, mode), options: connect ? { stripeAccount: connect } : undefined };
}

const onSquare = (row: Row) => row.payment_provider === 'square';
const SQUARE_IN = ['Completed', 'Applied', 'Partial', 'Credit'];

const captured = (payment: Row) =>
  (payment.capture_status === 'captured' || (onSquare(payment) && SQUARE_IN.includes(payment.status))) && payment.status !== 'Refunded';

/** The customer's own cover or extras payments on this rental (staff payment links are left alone). */
async function paymentsFor(sb: Sb, rentalId: string, category: 'Insurance' | 'Extras'): Promise<Row[]> {
  const { data, error } = await sb
    .from('payments')
    .select('id, amount, remaining_amount, status, capture_status, stripe_checkout_session_id, payment_provider, paid_at')
    .eq('rental_id', rentalId)
    .eq('booking_source', 'website')
    .contains('target_categories', JSON.stringify([category]));
  if (error) throw error;
  return data ?? [];
}

/** Close any checkout page still open for this, so the same thing cannot be paid twice. */
async function closeOpenCheckouts(sb: Sb, tenant: Row, rentalId: string, category: 'Insurance' | 'Extras'): Promise<'clear' | 'paid'> {
  const rows = (await paymentsFor(sb, rentalId, category)).filter((row) => row.status === 'Pending');
  // Square charges on our own page in one step, so a Pending row is an unpaid one.
  // Closed, not deleted: the page refuses a closed row, and a charge that is being
  // made this second can still find it.
  const square = rows.filter(onSquare).map((row) => row.id);
  if (square.length) {
    const { error } = await sb.from('payments').update({ status: 'Reversed', remaining_amount: 0, updated_at: new Date().toISOString() })
      .in('id', square).eq('status', 'Pending').is('square_payment_id', null);
    if (error) throw error;
  }
  const open = rows.filter((row) => !onSquare(row) && row.stripe_checkout_session_id);
  if (!open.length) return 'clear';
  const { stripe, options } = stripeFor(tenant);
  for (const row of open) {
    const session = await stripe.checkout.sessions.retrieve(row.stripe_checkout_session_id, undefined, options);
    if (session.status === 'complete') return 'paid';
    if (session.status === 'open') await stripe.checkout.sessions.expire(session.id, undefined, options);
    await sb.from('payments').delete().eq('id', row.id).eq('status', 'Pending');
  }
  return 'clear';
}

async function openCheckout(sb: Sb, a: {
  tenant: Row; rental: Row; customer: Row; origin: string; amount: number; category: 'Insurance' | 'Extras'; label: string; metadata?: Row;
}): Promise<string> {
  const { tenant, rental, customer, amount } = a;
  if (onSquare(tenant)) return await openSquareCheckout(sb, a);
  const { account, mode, connect, stripe, options } = stripeFor(tenant);
  const { data: ids } = await sb.from('customers').select(CUSTOMER_ACCOUNT_COLUMNS).eq('id', customer.id).maybeSingle();
  const stripeCustomer = ids
    ? await getCustomerIdForAccount({ supabase: sb as unknown as Parameters<typeof getCustomerIdForAccount>[0]['supabase'], stripe, account, stripeAccount: connect, customerRowId: customer.id, customer: ids })
    : null;
  const page = `${a.origin}/portal/rentals/${rental.id}`;
  const session = await stripe.checkout.sessions.create({
    mode: 'payment',
    payment_method_types: ['card'],
    line_items: [{
      quantity: 1,
      price_data: {
        currency: String(tenant.currency_code ?? 'USD').toLowerCase(),
        unit_amount: Math.round(amount * 100),
        product_data: { name: a.label, description: `Booking ${rental.rental_number ?? ''}, ${tenant.company_name ?? ''}`.trim() },
      },
    }],
    ...(stripeCustomer ? { customer: stripeCustomer } : { customer_email: customer.email }),
    success_url: `${page}?paid=${a.category.toLowerCase()}`,
    cancel_url: page,
    // No client_reference_id: see the top of this file.
    metadata: {
      rental_id: rental.id,
      tenant_id: tenant.id,
      tenant_slug: tenant.slug,
      stripe_mode: mode,
      // What the webhook calls a payment made after booking: it leaves payment_status alone.
      source: 'portal',
      target_categories: JSON.stringify([a.category]),
      ...(a.metadata ?? {}),
    },
  }, options);
  const { error } = await sb.from('payments').insert({
    rental_id: rental.id,
    customer_id: customer.id,
    vehicle_id: rental.vehicle_id,
    tenant_id: tenant.id,
    amount,
    remaining_amount: amount,
    payment_date: today(),
    method: 'Card',
    payment_type: 'Payment',
    status: 'Pending',
    verification_status: 'pending',
    capture_status: 'requires_capture',
    stripe_checkout_session_id: session.id,
    target_categories: [a.category],
    platform_account: account,
    booking_source: 'website',
  });
  if (error || !session.url) {
    await stripe.checkout.sessions.expire(session.id, undefined, options).catch(() => {});
    throw error ?? new Error('Stripe returned no checkout address');
  }
  return session.url;
}

/**
 * The same on Square: a Pending payment for this amount, paid on our own
 * /checkout page with Square's card fields, which comes back to the rental. The
 * page is charged what this row says, whatever the browser asks for.
 */
async function openSquareCheckout(sb: Sb, a: { tenant: Row; rental: Row; customer: Row; origin: string; amount: number; category: 'Insurance' | 'Extras' }): Promise<string> {
  const { data, error } = await sb.from('payments').insert({
    rental_id: a.rental.id,
    customer_id: a.customer.id,
    vehicle_id: a.rental.vehicle_id,
    tenant_id: a.tenant.id,
    amount: a.amount,
    remaining_amount: a.amount,
    payment_date: today(),
    method: 'Card',
    payment_type: 'Payment',
    payment_provider: 'square',
    status: 'Pending',
    verification_status: 'pending',
    target_categories: [a.category],
    booking_source: 'website',
  }).select('id').single();
  if (error) throw error;
  return `${a.origin}/checkout/${data.id}?rental=${a.rental.id}`;
}

/** A charge on the rental's bill. One row per day and kind is allowed, so a taken day moves to the next. */
async function addCharge(sb: Sb, tenant: Row, rental: Row, charge: { category: string; amount: number; reference: string; due: string; once?: boolean }) {
  const due = new Date(`${charge.due}T00:00:00Z`);
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const { error } = await sb.from('ledger_entries').insert({
      type: 'Charge',
      category: charge.category,
      amount: charge.amount,
      remaining_amount: charge.amount,
      reference: charge.reference,
      rental_id: rental.id,
      customer_id: rental.customer_id,
      vehicle_id: rental.vehicle_id,
      tenant_id: tenant.id,
      entry_date: today(),
      due_date: due.toISOString().slice(0, 10),
    });
    if (!error) return true;
    if (error.code !== '23505') throw error;
    if (charge.once) return false;
    due.setUTCDate(due.getUTCDate() + 1);
  }
  throw new Error('No free date for the charge');
}

/* ──────────────────────────────── cover ─────────────────────────────────── */

const COVERS = ['cdw', 'rcli', 'sli', 'pai'] as const;
const US_STATE = /^[A-Z]{2}$/;

/** What Bonzah must be told about the driver. The ID check fills in most of it. */
const RENTER_FIELDS: Record<string, (value: string) => boolean> = {
  date_of_birth: (v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)),
  phone: (v) => v.replace(/\D/g, '').length >= 10,
  address_street: (v) => v.length >= 3,
  address_city: (v) => v.length >= 2,
  address_state: (v) => US_STATE.test(v),
  address_zip: (v) => /^\d{5}(-\d{4})?$/.test(v),
  license_number: (v) => v.length >= 3,
  license_state: (v) => US_STATE.test(v),
};

export async function buyCover(sb: Sb, tenant: Row, rental: Row, customer: Row, body: Row, origin: string): Promise<Outcome> {
  const sellable = await getBonzahSellability(sb, tenant.id);
  if (!sellable.sellable) return no(409, 'not_sold', 'Cover cannot be bought here. Message the company to arrange it.');

  const coverage = Object.fromEntries(COVERS.map((key) => [key, body.coverage?.[key] === true])) as Record<(typeof COVERS)[number], boolean>;
  if (!COVERS.some((key) => coverage[key])) return no(400, 'no_cover', 'Choose the cover you want.');
  if (coverage.sli && !coverage.rcli) return no(400, 'sli_needs_rcli', "Supplemental Liability Insurance needs Renter's Contingent Liability Insurance as well.");

  // Asked for only when we do not hold it. What is on file wins over what is sent.
  const { data: onFile, error } = await sb.from('customers').select(Object.keys(RENTER_FIELDS).join(', ')).eq('id', customer.id).single();
  if (error) throw error;
  const renter: Record<string, string> = {};
  const typed: Record<string, string> = {};
  const missing: string[] = [];
  for (const [field, valid] of Object.entries(RENTER_FIELDS)) {
    const clean = (value: unknown) => (field.endsWith('_state') ? text(value).toUpperCase() : text(value));
    const held = clean((onFile as Row)[field]);
    const sent = clean(body.details?.[field]).slice(0, 200);
    if (valid(held)) renter[field] = held;
    else if (valid(sent)) renter[field] = typed[field] = sent;
    else missing.push(field);
  }
  if (missing.length) return no(422, 'needs_details', 'The insurer needs a few more details.', { missing });
  if (Object.keys(typed).length) {
    const { error: saveError } = await sb.from('customers').update(typed).eq('id', customer.id).eq('tenant_id', tenant.id);
    if (saveError) throw saveError;
  }

  const car = rental.vehicle ?? {};
  const eligible = await callFunction('bonzah-check-vehicle-eligibility', { vehicle_make: car.make, vehicle_model: car.model });
  if (eligible.ok && eligible.data.eligible === false) {
    return no(409, 'car_not_covered', 'This car cannot be covered by Bonzah. Upload your own insurance, or message the company.');
  }

  if ((await closeOpenCheckouts(sb, tenant, rental.id, 'Insurance')) === 'paid' || (await paymentsFor(sb, rental.id, 'Insurance')).some(captured)) {
    return no(409, 'already_paid', 'You have already paid for cover. It is being set up.');
  }
  // Quotes nobody paid for. Left behind, they count as cover and block a new one.
  await sb.from('bonzah_insurance_policies').update({ status: 'cancelled' }).eq('rental_id', rental.id).in('status', ['quoted']);

  const [first, ...rest] = text(customer.name).split(/\s+/);
  const quote = await callFunction('bonzah-create-quote', {
    rental_id: rental.id,
    customer_id: customer.id,
    tenant_id: tenant.id,
    trip_dates: { start: String(rental.start_date).slice(0, 10), end: String(rental.end_date).slice(0, 10) },
    pickup_state: renter.address_state, // only the fallback: the quote reads the real pickup place
    coverage,
    renter: {
      first_name: first ?? '',
      last_name: rest.join(' '),
      dob: renter.date_of_birth,
      email: customer.email,
      phone: renter.phone,
      address: { street: renter.address_street, city: renter.address_city, state: renter.address_state, zip: renter.address_zip },
      license: { number: renter.license_number, state: renter.license_state },
    },
  });
  const premium = money(quote.data.total_premium);
  if (!quote.ok || !quote.data.policy_record_id || premium <= 0) {
    console.error('[simple-booking] cover not quoted on', rental.id, quote.data.error ?? quote.data.code ?? '');
    return no(502, 'not_quoted', 'The insurer could not give a price just now. Try again, or message the company.');
  }
  const url = await openCheckout(sb, {
    tenant, rental, customer, origin, amount: premium, category: 'Insurance', label: 'Rental car cover',
    // The webhook issues the policy when it sees this.
    metadata: { bonzah_policy_id: quote.data.policy_record_id },
  });
  return { ok: true, body: { url, amount: premium } };
}

/**
 * Cover that is paid for but was never asked of the insurer. On Stripe the
 * webhook does that; if its message never came, or on Square, where nothing
 * does, the first look at the booking does it instead. Taking the quote out of
 * "quoted" is the claim: of two looks at the same moment, only one goes on.
 */
async function issueCover(sb: Sb, rentalId: string, payment: Row): Promise<void> {
  if (!onSquare(payment) && Date.now() - Date.parse(payment.paid_at ?? new Date().toISOString()) < 3 * 60_000) return;
  const { data: quoted } = await sb.from('bonzah_insurance_policies').select('id').eq('rental_id', rentalId).eq('status', 'quoted')
    .order('created_at', { ascending: false }).limit(1).maybeSingle();
  if (!quoted) return;
  const { data: claimed, error } = await sb.from('bonzah_insurance_policies').update({ status: 'payment_pending' })
    .eq('id', quoted.id).eq('status', 'quoted').select('id');
  if (error) throw error;
  if (!claimed?.length) return;
  const issued = await callFunction('bonzah-confirm-payment', { policy_record_id: quoted.id, stripe_payment_intent_id: payment.id });
  if (!issued.ok) console.error('[simple-booking] cover paid but not issued on', rentalId, issued.data.error ?? '');
}

/** Mark a cover checkout Stripe says is paid as taken. Safe beside the webhook: only a Pending row changes. */
async function recordPaidCheckouts(sb: Sb, tenant: Row, rentalId: string): Promise<boolean> {
  try {
    const waiting = (await paymentsFor(sb, rentalId, 'Insurance')).filter((row) => row.status === 'Pending' && row.stripe_checkout_session_id);
    if (!waiting.length) return false;
    const { stripe, options } = stripeFor(tenant);
    let any = false;
    for (const row of waiting) {
      const session = await stripe.checkout.sessions.retrieve(row.stripe_checkout_session_id, undefined, options);
      if (session.payment_status !== 'paid') continue;
      const now = new Date().toISOString();
      const { error } = await sb.from('payments').update({
        status: 'Completed',
        capture_status: 'captured',
        stripe_payment_intent_id: typeof session.payment_intent === 'string' ? session.payment_intent : session.payment_intent?.id ?? null,
        paid_at: now,
        updated_at: now,
      }).eq('id', row.id).eq('status', 'Pending');
      if (error) throw error;
      any = true;
    }
    return any;
  } catch (cause) {
    console.error('[simple-booking] cover payment not recorded yet on', rentalId, cause instanceof Error ? cause.message : '');
    return false;
  }
}

/**
 * Has cover been paid for here, and if the policy is out, is it on the bill?
 * Safe to run on every read: the charge has one possible date, so two reads at
 * once cannot write it twice.
 */
export async function settleCover(sb: Sb, tenant: Row, rental: Row, policyActive: boolean): Promise<boolean> {
  let paid = (await paymentsFor(sb, rental.id, 'Insurance')).filter(captured);
  // Back from paying before Stripe's message arrived? Ask Stripe, so the page never
  // asks again for cover that is already paid for.
  if (!paid.length && (await recordPaidCheckouts(sb, tenant, rental.id))) paid = (await paymentsFor(sb, rental.id, 'Insurance')).filter(captured);
  if (!paid.length) return false;
  if (!policyActive) await issueCover(sb, rental.id, paid[0]);
  const open = paid.find((payment) => Number(payment.remaining_amount) > 0);
  if (!policyActive || !open) return true;
  const { data: charge } = await sb.from('ledger_entries').select('id').eq('rental_id', rental.id).eq('type', 'Charge').eq('category', 'Insurance').limit(1);
  if (!charge?.length) {
    const written = await addCharge(sb, tenant, rental, {
      category: 'Insurance', amount: money(open.amount), reference: `COVER-${open.id}`, due: String(rental.start_date).slice(0, 10), once: true,
    });
    if (written) await addToInvoice(sb, tenant, rental.id, 'insurance_premium', money(open.amount));
  }
  const applied = await callFunction('apply-payment', { paymentId: open.id, targetCategories: ['Insurance'] });
  if (!applied.ok) console.error('[simple-booking] cover payment not applied on', rental.id);
  return true;
}

/* ──────────────────────────────── extras ────────────────────────────────── */

const EXTRAS_REF = 'EXTRAS:';

async function extrasCharges(sb: Sb, rentalId: string): Promise<Row[]> {
  const { data, error } = await sb
    .from('ledger_entries')
    .select('id, amount, remaining_amount, reference')
    .eq('rental_id', rentalId).eq('type', 'Charge').eq('category', 'Extras').is('extension_id', null).gt('remaining_amount', 0);
  if (error) throw error;
  return data ?? [];
}

/**
 * Back from paying for extras? Record it now, the same way recover-pending-stripe-payments
 * does a minute later, so the page never asks again for money already taken. The status
 * check in the update and an idempotent allocation make it safe beside the webhook and that job.
 */
export async function settleExtras(sb: Sb, tenant: Row, rentalId: string): Promise<void> {
  try {
    const waiting = (await paymentsFor(sb, rentalId, 'Extras')).filter((row) => row.status === 'Pending' && row.stripe_checkout_session_id);
    if (!waiting.length) return;
    const { stripe, options } = stripeFor(tenant);
    for (const row of waiting) {
      const session = await stripe.checkout.sessions.retrieve(row.stripe_checkout_session_id, undefined, options);
      if (session.payment_status !== 'paid') continue;
      const now = new Date().toISOString();
      const { error } = await sb.from('payments').update({
        status: 'Completed',
        capture_status: 'captured',
        stripe_payment_intent_id: typeof session.payment_intent === 'string' ? session.payment_intent : session.payment_intent?.id ?? null,
        paid_at: now,
        updated_at: now,
      }).eq('id', row.id).eq('status', 'Pending');
      if (error) throw error;
      const { error: applyError } = await sb.rpc('payment_apply_fifo_v2', { p_id: row.id });
      if (applyError) throw applyError;
    }
  } catch (cause) {
    // The page still loads; the every-minute job records the payment instead.
    console.error('[simple-booking] extras payment not recorded yet on', rentalId, cause instanceof Error ? cause.message : '');
  }
}

/** What is owed for extras now, and how much of it the customer may still take off. */
export async function extrasOwed(sb: Sb, rentalId: string) {
  const charges = await extrasCharges(sb, rentalId);
  return {
    owed: money(charges.reduce((sum, row) => sum + Number(row.remaining_amount), 0)),
    removable: charges.some((row) => String(row.reference ?? '').startsWith(EXTRAS_REF) && Number(row.remaining_amount) === Number(row.amount)),
  };
}

async function addToInvoice(sb: Sb, tenant: Row, rentalId: string, column: 'extras_total' | 'insurance_premium', change: number) {
  const { data: invoice } = await sb.from('invoices').select('id, extras_total, insurance_premium, total_amount').eq('rental_id', rentalId).eq('tenant_id', tenant.id)
    .order('created_at', { ascending: false }).limit(1).maybeSingle();
  if (!invoice) return;
  const { error } = await sb.from('invoices').update({
    [column]: Math.max(0, money(Number(invoice[column] ?? 0) + change)),
    total_amount: money(Number(invoice.total_amount ?? 0) + change),
  }).eq('id', invoice.id);
  if (error) console.error('[simple-booking] invoice not updated:', error.message);
}

const rentalDays = (rental: Row) =>
  Math.max(1, Math.round((Date.parse(String(rental.end_date).slice(0, 10)) - Date.parse(String(rental.start_date).slice(0, 10))) / 86_400_000) || 1);

/** Change how many of an extra a rental holds. One row per extra; none left means no row. */
async function changeQuantity(sb: Sb, rentalId: string, extraId: string, by: number, fresh?: Row): Promise<void> {
  const { data: row, error } = await sb.from('rental_extras_selections').select('id, quantity').eq('rental_id', rentalId).eq('extra_id', extraId).maybeSingle();
  if (error) throw error;
  const next = Number(row?.quantity ?? 0) + by;
  const table = sb.from('rental_extras_selections');
  const write = !row
    ? (fresh && next > 0 ? await table.insert({ ...fresh, rental_id: rentalId, extra_id: extraId, quantity: next }).select('id') : null)
    : next > 0
      ? await table.update({ quantity: next }).eq('id', row.id).eq('quantity', row.quantity).select('id')
      : await table.delete().eq('id', row.id).eq('quantity', row.quantity).select('id');
  if (write?.error) throw write.error;
  if (write && !write.data?.length) throw new Error('The extras changed at the same moment');
}

/** Put extras on the bill. Priced here from the company's list; the page only says which and how many. */
export async function addExtras(sb: Sb, tenant: Row, rental: Row, body: Row): Promise<Outcome> {
  const wanted = new Map<string, number>();
  for (const item of Array.isArray(body.extras) ? body.extras.slice(0, 50) : []) {
    const quantity = Math.floor(Number(item?.quantity));
    if (text(item?.id) && quantity > 0 && quantity <= 99) wanted.set(text(item.id), quantity);
  }
  if (!wanted.size) return no(400, 'no_extras', 'Choose at least one extra.');
  const ids = [...wanted.keys()];
  const [{ data: extras, error }, { data: carPrices }, { data: held }, { data: mine }] = await Promise.all([
    sb.from('rental_extras').select('id, name, price, pricing_type, billing_type, max_quantity').eq('tenant_id', tenant.id).eq('is_active', true).in('id', ids),
    sb.from('rental_extras_vehicle_pricing').select('extra_id, price').eq('vehicle_id', rental.vehicle_id).in('extra_id', ids),
    sb.from('rental_extras_selections').select('extra_id, quantity, rentals!inner(tenant_id, status, start_date, end_date)').in('extra_id', ids)
      .eq('rentals.tenant_id', tenant.id).not('rentals.status', 'in', '(Cancelled,Rejected,Closed,Completed)')
      .lte('rentals.start_date', rental.end_date).or(`end_date.is.null,end_date.gte.${rental.start_date}`, { referencedTable: 'rentals' }),
    sb.from('rental_extras_selections').select('extra_id, price_at_booking, billing_type_at_booking').eq('rental_id', rental.id).in('extra_id', ids),
  ]);
  if (error) throw error;
  if ((extras ?? []).length !== ids.length) return no(409, 'gone', 'One of those extras is no longer offered. Refresh the page.');

  let total = 0;
  const rows: Row[] = [];
  for (const extra of extras ?? []) {
    const quantity = wanted.get(extra.id)!;
    const carPrice = (carPrices ?? []).find((row) => row.extra_id === extra.id)?.price;
    if (extra.pricing_type === 'per_vehicle' && carPrice == null) return no(409, 'gone', `${extra.name} is not offered with this car.`);
    if (extra.max_quantity !== null) {
      const left = extra.max_quantity - (held ?? []).filter((row) => row.extra_id === extra.id).reduce((sum, row) => sum + Number(row.quantity), 0);
      if (quantity > left) return no(409, 'sold_out', left > 0 ? `Only ${left} of ${extra.name} left for your dates.` : `${extra.name} is not free for your dates.`);
    }
    const price = money(carPrice ?? extra.price);
    const perDay = extra.billing_type === 'per_day';
    // One row per extra holds one price, so more of it can only be added at that price.
    const already = (mine ?? []).find((row) => row.extra_id === extra.id);
    if (already && (money(already.price_at_booking) !== price || (already.billing_type_at_booking === 'per_day') !== perDay)) {
      return no(409, 'price_changed', `The price of ${extra.name} has changed since you booked it. Message the company to add more.`);
    }
    total += quantity * price * (perDay ? rentalDays(rental) : 1);
    rows.push({ extra_id: extra.id, quantity, price_at_booking: price, billing_type_at_booking: perDay ? 'per_day' : 'per_trip' });
  }
  total = money(total);
  const done: Row[] = [];
  try {
    for (const row of rows) {
      await changeQuantity(sb, rental.id, row.extra_id, row.quantity, row);
      done.push(row);
    }
    // The reference says what the charge is for, so an unpaid one can be taken back exactly.
    const reference = EXTRAS_REF + rows.map((row) => `${row.extra_id}=${row.quantity}`).join(',');
    if (total > 0) await addCharge(sb, tenant, rental, { category: 'Extras', amount: total, reference, due: today() });
  } catch (cause) {
    for (const row of done) await changeQuantity(sb, rental.id, row.extra_id, -row.quantity).catch(() => {});
    throw cause;
  }
  if (total > 0) {
    await addToInvoice(sb, tenant, rental.id, 'extras_total', total);
  }
  return { ok: true, body: { amount: total } };
}

export async function payExtras(sb: Sb, tenant: Row, rental: Row, customer: Row, origin: string): Promise<Outcome> {
  if ((await closeOpenCheckouts(sb, tenant, rental.id, 'Extras')) === 'paid') return no(409, 'already_paid', 'Your payment went through. The page will update in a moment.');
  const { owed } = await extrasOwed(sb, rental.id);
  if (owed <= 0) return no(409, 'nothing_due', 'There are no extras to pay for.');
  return { ok: true, body: { url: await openCheckout(sb, { tenant, rental, customer, origin, amount: owed, category: 'Extras', label: 'Extras' }), amount: owed } };
}

/** Take back extras added here and not paid for. */
export async function removeExtras(sb: Sb, tenant: Row, rental: Row): Promise<Outcome> {
  if ((await closeOpenCheckouts(sb, tenant, rental.id, 'Extras')) === 'paid') return no(409, 'already_paid', 'You have already paid for these extras.');
  let removed = 0;
  for (const charge of await extrasCharges(sb, rental.id)) {
    const reference = String(charge.reference ?? '');
    if (!reference.startsWith(EXTRAS_REF)) continue;
    // The amount check is in the delete itself: a payment that lands first wins.
    const { data: gone, error } = await sb.from('ledger_entries').delete().eq('id', charge.id).eq('remaining_amount', charge.amount).select('id');
    if (error) throw error;
    if (!gone?.length) continue;
    for (const part of reference.slice(EXTRAS_REF.length).split(',')) {
      const [extraId, quantity] = part.split('=');
      await changeQuantity(sb, rental.id, extraId, -Number(quantity));
    }
    removed += Number(charge.amount);
  }
  if (removed > 0) await addToInvoice(sb, tenant, rental.id, 'extras_total', -money(removed));
  return { ok: true, body: { removed: money(removed) } };
}

/**
 * What each cover really costs for this rental, from Bonzah, before anything is
 * bought. The screen used to show fixed rates from our own code, which are not
 * Bonzah's for every state: Illinois liability is $20.18 a day, ours said
 * $23.18, so the button said $100.26 and Stripe asked $94.26 (R-542a5a,
 * 17 Dec 2026). Bonzah prices without committing when `finalize` is 0, and it
 * answers with every cover's daily rate. Each price is the rate times Bonzah's
 * own day count, the same sum the real quote makes, for the state the real
 * quote uses: the pickup place, else the company's address.
 */
export async function coverPrices(sb: Sb, tenant: Row, rental: Row): Promise<Outcome> {
  const sellable = await getBonzahSellability(sb, tenant.id);
  if (!sellable.sellable) return no(409, 'not_sold', 'Cover cannot be bought here. Message the company to arrange it.');
  const code =
    extractStateFromAddress(rental.pickup_location) ||
    extractStateFromAddress(rental.delivery_address) ||
    extractStateFromAddress(tenant.fixed_pickup_address) ||
    extractStateFromAddress(tenant.address) ||
    'FL';
  const state = getStateName(code);
  const start = String(rental.start_date).slice(0, 10);
  const end = String(rental.end_date ?? rental.start_date).slice(0, 10);
  const window = resolveBonzahWindow({ start, end, pickupTime: rental.pickup_time ?? null, timeZone: tenant.timezone ?? null });
  const credentials = await getTenantBonzahCredentials(sb, tenant.id);
  const answer = await bonzahFetchWithCredentials<{ status: number; txt?: string; data?: Row }>('/Bonzah/quote', {
    product_id: 'M000000000006',
    finalize: 0,
    source: 'API',
    policy_booking_time_zone: 'America/Los_Angeles',
    pickup_state: state,
    pickup_country: 'United States',
    residence_state: state,
    residence_country: 'United States',
    drop_off_time: 'Same',
    inspection_done: 'Rental Agency',
    cdw_cover: true,
    rcli_cover: true,
    sli_cover: true,
    pai_cover: true,
    trip_start_date: `${formatDateForBonzah(window.startDate)} ${window.time}`,
    trip_end_date: `${formatDateForBonzah(window.endDate <= window.startDate ? window.startDate : window.endDate)} ${window.time}`,
  }, credentials);
  const data = answer?.data ?? {};
  const days = Number(data.total_days);
  const rate = (field: string) => Number(String(data[field] ?? '').replace(/[^0-9.]/g, ''));
  const breakdown = { cdw: rate('cdw_rate'), rcli: rate('rcli_rate'), sli: rate('sli_rate'), pai: rate('pai_rate') };
  if (answer?.status !== 0 || !(days > 0) || Object.values(breakdown).some((value) => !(value > 0))) {
    console.error('[simple-booking] Bonzah gave no prices for', rental.id, answer?.txt ?? '');
    return no(502, 'not_priced', 'The insurer could not give a price just now. Try again, or message the company.');
  }
  // To the cent, per cover: rate × days, as Bonzah adds it up.
  const cents = (value: number) => Math.round(value * days * 100) / 100;
  return { ok: true, body: { breakdown: { cdw: cents(breakdown.cdw), rcli: cents(breakdown.rcli), sli: cents(breakdown.sli), pai: cents(breakdown.pai) }, days, state: code } };
}
