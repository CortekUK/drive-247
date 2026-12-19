// Split payments (feat-033): what the server does with money and messages.
//
// Used by `split-payments` (staff and customers pressing buttons) and
// `split-payments-run` (the hourly job). The sums are in split-payments-rules.ts;
// the database rules are in the v2_* functions. This file only:
//
//   - reads a rental with everything a message about it needs
//   - takes a payment from the card on file, the way charge-saved-card does
//   - emails a page to pay on, when there is no card or the card was refused
//   - writes the emails and the portal notices, in plain words
//
// Nothing here ever cancels a rental because of a failed payment.
import { type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.57.4';
import { deriveBookingOrigin } from './booking-origin.ts';
import { CUSTOMER_ACCOUNT_COLUMNS, getCustomerIdForAccount } from './customer-account.ts';
import { formatCurrency } from './format-utils.ts';
import { notifyOperatorsInApp } from './notify-inapp.ts';
import { getTenantBranding, getTenantNotificationRecipient, sendResendEmail, wrapWithBrandedTemplate } from './resend-service.ts';
import { amountToCents, centsToAmount } from './split-payments-rules.ts';
import { VOIDED_LINK_NOTE } from './staff-payment-rules.ts';
import { getChargePlatformAccount, getConnectAccountId, getStripeClientForAccount, type StripeMode } from './stripe-client.ts';
import { v2SiteLabel } from './v2-link.ts';

// deno-lint-ignore no-explicit-any
export type Row = Record<string, any>;
export type Sb = SupabaseClient;

const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
export const esc = (value: unknown) =>
  String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Everything a payment or a message about one rental needs. */
export interface RentalCtx {
  rental: Row;
  tenant: Row;
  customer: Row | null;
  plan: Row | null;
  currency: string;
  timeZone: string;
  carName: string;
  /** Cents as the company's money: "$1,800.00". */
  money: (cents: number) => string;
  /** The customer's page for this rental, on the site this rental was made on. */
  rentalUrl: string;
  /** The same rental in the company's portal (a path, for portal notices). */
  portalPath: string;
  /**
   * The platform Stripe account this rental's card is kept on: the one its last
   * card payment went through. `rentals.platform_account` is NOT that: the v2
   * booking never writes it, so it reads "uk" for nearly every rental, while
   * the payments row says where the money and the saved card really are.
   */
  cardAccount: 'uk' | 'uae';
}

const day = (iso: string | null | undefined) => {
  if (!iso) return '';
  const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
};
export const prettyDay = day;

export const prettyTime = (time: string | null | undefined) => {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(time ?? ''));
  if (!m) return '';
  const h = Number(m[1]);
  return `${h % 12 === 0 ? 12 : h % 12}:${m[2]} ${h < 12 ? 'AM' : 'PM'}`;
};

export async function loadRentalCtx(sb: Sb, rentalId: string): Promise<RentalCtx | null> {
  const { data: rental } = await sb.from('rentals')
    .select('id, tenant_id, customer_id, vehicle_id, rental_number, status, payment_status, start_date, end_date, pickup_time, return_time, platform_account, auto_extend_enabled, created_at')
    .eq('id', rentalId).maybeSingle();
  if (!rental?.tenant_id) return null;
  const [{ data: tenant }, { data: customer }, { data: vehicle }, { data: plan }] = await Promise.all([
    sb.from('tenants').select('*').eq('id', rental.tenant_id).maybeSingle(),
    rental.customer_id
      ? sb.from('customers').select(`id, name, email, phone, ${CUSTOMER_ACCOUNT_COLUMNS}`).eq('id', rental.customer_id).maybeSingle()
      : Promise.resolve({ data: null }),
    rental.vehicle_id ? sb.from('vehicles').select('make, model, reg').eq('id', rental.vehicle_id).maybeSingle() : Promise.resolve({ data: null }),
    sb.from('rental_payment_plans').select('*').eq('rental_id', rentalId).maybeSingle(),
  ]);
  if (!tenant) return null;
  const { data: lastCard } = await sb.from('payments').select('platform_account').eq('rental_id', rentalId)
    .not('stripe_payment_intent_id', 'is', null).in('status', ['Applied', 'Completed', 'Partial', 'Credit'])
    .order('created_at', { ascending: false }).limit(1).maybeSingle();
  const cardAccount: 'uk' | 'uae' = lastCard?.platform_account === 'uae' || lastCard?.platform_account === 'uk'
    ? lastCard.platform_account
    : getChargePlatformAccount(tenant);
  const currency = String(tenant.currency_code || 'USD').toUpperCase();
  const onV2 = tenant.portal_experience === 'v2';
  // A v2 company with its own web address sends its customers there. A v1
  // company's v2 rentals live on its v2 link.
  const own = text(tenant.custom_booking_domain).toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  const site = onV2 && own && tenant.custom_domain_status === 'active'
    ? `https://${own}`
    : deriveBookingOrigin(v2SiteLabel(String(tenant.slug), onV2));
  return {
    rental,
    tenant,
    customer: customer ?? null,
    plan: plan ?? null,
    currency,
    timeZone: text(tenant.timezone) || 'America/New_York',
    carName: vehicle ? [vehicle.make, vehicle.model].filter(Boolean).join(' ') || String(vehicle.reg ?? 'your car') : 'your car',
    money: (cents: number) => formatCurrency(centsToAmount(cents), currency),
    rentalUrl: `${site}/portal/rentals/${rental.id}`,
    portalPath: `/rentals/${rental.id}`,
    cardAccount,
  };
}

/** What the rental owes right now, in cents: its charges that are not paid yet. */
export async function owedCents(sb: Sb, rentalId: string): Promise<number> {
  const { data, error } = await sb.from('ledger_entries').select('remaining_amount').eq('rental_id', rentalId).eq('type', 'Charge');
  if (error) throw error;
  return Math.max(0, (data ?? []).reduce((sum, r) => sum + amountToCents(r.remaining_amount), 0));
}

/* ─────────────────────────── the card on file ─────────────────────────── */

export type ChargeResult =
  | { ok: true; paymentId: string; cents: number }
  /** `no_card`: nothing to charge (Square, never saved one, or paid in person). `needs_customer`: the bank wants the customer there. */
  | { ok: false; code: 'no_card' | 'needs_customer' | 'declined' | 'not_set_up' | 'failed'; message: string };

const ZERO_DECIMAL = new Set(['bif', 'clp', 'djf', 'gnf', 'jpy', 'kmf', 'krw', 'mga', 'pyg', 'rwf', 'ugx', 'vnd', 'vuv', 'xaf', 'xof', 'xpf']);

function stripeFor(ctx: RentalCtx) {
  const mode: StripeMode = ctx.tenant.stripe_mode === 'live' ? 'live' : 'test';
  // The card lives where this rental's card payment was taken (see `cardAccount`).
  const account = ctx.cardAccount;
  const stripe = getStripeClientForAccount(account, mode);
  const connect = getConnectAccountId({ ...ctx.tenant, payment_model: account === 'uae' ? 'own' : 'managed' } as Parameters<typeof getConnectAccountId>[0]) ?? null;
  return { mode, account, stripe, connect, options: connect ? { stripeAccount: connect } : undefined };
}

/**
 * Take `cents` from the card the customer left on file, with nobody at the
 * screen. `key` makes a repeat of the same try the same charge, never a second
 * one. The money is recorded the way every other card payment is (a Completed
 * payment, then apply-payment matches it to what is owed).
 */
export async function chargeCardOnFile(sb: Sb, ctx: RentalCtx, a: { cents: number; key: string; what: string }): Promise<ChargeResult> {
  if (ctx.tenant.payment_provider === 'square') return { ok: false, code: 'no_card', message: 'Square keeps no card for later.' };
  if (!ctx.customer) return { ok: false, code: 'no_card', message: 'This rental has no customer.' };
  if (a.cents <= 0) return { ok: false, code: 'failed', message: 'Nothing to take.' };
  const currency = ctx.currency.toLowerCase();
  if (ZERO_DECIMAL.has(currency)) return { ok: false, code: 'failed', message: `${ctx.currency} payments are not taken from a saved card yet.` };

  let s: ReturnType<typeof stripeFor>;
  try {
    s = stripeFor(ctx);
  } catch (cause) {
    return { ok: false, code: 'not_set_up', message: cause instanceof Error ? cause.message : 'The company has not finished setting up payments.' };
  }
  // A live charge with no connected account would land on Drive247's own balance.
  if (s.mode === 'live' && !s.connect) return { ok: false, code: 'not_set_up', message: 'The company has no connected Stripe account.' };

  let customerId: string | null = null;
  let methodId = '';
  try {
    customerId = await getCustomerIdForAccount({
      supabase: sb as unknown as Parameters<typeof getCustomerIdForAccount>[0]['supabase'],
      stripe: s.stripe, account: s.account, stripeAccount: s.connect, customerRowId: ctx.customer.id, customer: ctx.customer,
    });
    if (!customerId) return { ok: false, code: 'no_card', message: 'No card on file.' };
    // deno-lint-ignore no-explicit-any
    const found: any = await s.stripe.customers.retrieve(customerId, { expand: ['invoice_settings.default_payment_method'] }, s.options);
    if (found?.deleted) return { ok: false, code: 'no_card', message: 'No card on file.' };
    const preferred = found?.invoice_settings?.default_payment_method;
    methodId = preferred && typeof preferred === 'object' ? preferred.id : '';
    if (!methodId) {
      const list = await s.stripe.paymentMethods.list({ customer: customerId, type: 'card', limit: 1 }, s.options);
      methodId = list.data[0]?.id ?? '';
    }
    if (!methodId) return { ok: false, code: 'no_card', message: 'No card on file.' };
  } catch (cause) {
    console.error('[split] card lookup failed:', ctx.rental.id, cause instanceof Error ? cause.message : cause);
    return { ok: false, code: 'failed', message: 'We could not reach the card company.' };
  }

  // deno-lint-ignore no-explicit-any
  let intent: any;
  try {
    intent = await s.stripe.paymentIntents.create({
      amount: a.cents,
      currency,
      customer: customerId,
      payment_method: methodId,
      off_session: true,
      confirm: true,
      description: `${a.what} — ${ctx.tenant.company_name ?? 'Drive 247'}`.slice(0, 350),
      metadata: { type: 'split_payment', rental_id: ctx.rental.id, tenant_id: ctx.tenant.id, customer_id: ctx.customer.id, split_key: a.key },
    }, { ...(s.options ?? {}), idempotencyKey: `split-${a.key}` });
  } catch (cause) {
    // deno-lint-ignore no-explicit-any
    const e = cause as any;
    const code = e?.code ?? e?.raw?.code ?? e?.decline_code ?? e?.raw?.decline_code ?? '';
    console.error('[split] card refused:', ctx.rental.id, code, e?.message ?? '');
    if (code === 'authentication_required') return { ok: false, code: 'needs_customer', message: 'The bank needs the customer to approve this payment.' };
    return { ok: false, code: 'declined', message: text(e?.message) || 'The card was declined.' };
  }
  if (intent.status === 'requires_action' || intent.status === 'requires_confirmation') {
    return { ok: false, code: 'needs_customer', message: 'The bank needs the customer to approve this payment.' };
  }
  if (intent.status !== 'succeeded') return { ok: false, code: 'failed', message: `The card company answered "${intent.status}".` };

  // From here the money HAS moved. Never roll anything back.
  const { data: seen } = await sb.from('payments').select('id').eq('stripe_payment_intent_id', intent.id).limit(1);
  if (seen?.[0]?.id) return { ok: true, paymentId: seen[0].id, cents: a.cents };
  const amount = centsToAmount(a.cents);
  const { data: payment, error } = await sb.from('payments').insert({
    rental_id: ctx.rental.id, customer_id: ctx.customer.id, vehicle_id: ctx.rental.vehicle_id, tenant_id: ctx.tenant.id,
    amount, remaining_amount: amount, payment_date: new Date().toISOString().slice(0, 10), method: 'Card', payment_type: 'Payment',
    status: 'Completed', verification_status: 'approved', stripe_payment_intent_id: intent.id, capture_status: 'captured',
    paid_at: new Date().toISOString(), platform_account: s.account, booking_source: 'admin',
  }).select('id').single();
  if (error || !payment) {
    console.error(`[split] CRITICAL charged but not recorded: rental=${ctx.rental.id} pi=${intent.id} amount=${amount}:`, error?.message);
    await sb.from('audit_logs').insert({
      action: 'payment_charge_saved_card_unrecorded', entity_type: 'rental', entity_id: ctx.rental.id, tenant_id: ctx.tenant.id,
      details: { payment_intent_id: intent.id, amount, what: a.what, db_error: error?.message ?? 'unknown' },
    });
    // The customer WAS charged: say so, so nothing tries again.
    return { ok: true, paymentId: '', cents: a.cents };
  }
  const applied = await sb.functions.invoke('apply-payment', { body: { paymentId: payment.id } });
  if (applied.error) console.error('[split] apply-payment failed (the payment is recorded):', payment.id, applied.error.message);
  return { ok: true, paymentId: payment.id, cents: a.cents };
}

/* ─────────────────────────── a page to pay on ─────────────────────────── */

/** Unpaid pages emailed before are closed, so the same money can never be paid twice.
 *  Says how many were closed. A page Stripe would not close (paid this second, or Stripe did not
 *  answer) is left as it is: the webhook records it, or the next run closes it. */
export async function closeOpenLinks(sb: Sb, ctx: RentalCtx): Promise<number> {
  const { data: rows } = await sb.from('payments').select('id, stripe_checkout_session_id').eq('rental_id', ctx.rental.id)
    .eq('status', 'Pending').eq('booking_source', 'admin').not('stripe_checkout_session_id', 'is', null);
  if (!rows?.length) return 0;
  let s: ReturnType<typeof stripeFor>;
  try {
    s = stripeFor(ctx);
  } catch {
    return 0;
  }
  let closed = 0;
  for (const row of rows) {
    const session = await s.stripe.checkout.sessions.retrieve(row.stripe_checkout_session_id, undefined, s.options).catch(() => null);
    if (!session) continue; // Stripe did not answer: never call a page closed that may still be open
    if (session.status === 'complete') continue; // paid this second: the webhook records it
    if (session.status === 'open') {
      const shut = await s.stripe.checkout.sessions.expire(session.id, undefined, s.options).then(() => true).catch(() => false);
      if (!shut) continue;
    }
    // '[VOIDED]' is how an unpaid link is told apart from a refund: without it the company is told
    // "Refund processed" for money that never arrived (notify_refund_processed), and the Payments
    // page reads "Reversed" where it should read "Voided". Same words as void-payment-link.
    const { data: done } = await sb.from('payments').update({
      status: 'Reversed', remaining_amount: 0, capture_status: 'expired', refund_reason: VOIDED_LINK_NOTE, updated_at: new Date().toISOString(),
    }).eq('id', row.id).eq('status', 'Pending').is('paid_at', null).select('id');
    if (done?.length) closed += 1;
  }
  return closed;
}

/** The money came in another way (card on file, cash, the customer's own page): once nothing is
 *  owed, a page emailed before is closed, so it cannot take the same money a second time. */
export async function closeLinksIfSettled(sb: Sb, ctx: RentalCtx): Promise<number> {
  if ((await owedCents(sb, ctx.rental.id)) > 0) return 0;
  return closeOpenLinks(sb, ctx);
}

/**
 * The customer closed the card form without paying: cancel the charge it was
 * waiting on, so it can never go through later. False when that is not certain
 * (it was paid, it is still going through, or Stripe did not answer): then the
 * caller must leave the bill alone.
 */
export async function cancelOpenCardForms(sb: Sb, ctx: RentalCtx): Promise<boolean> {
  const { data: rows, error } = await sb.from('payments').select('id, stripe_payment_intent_id, platform_account').eq('rental_id', ctx.rental.id)
    .eq('status', 'Pending').eq('booking_source', 'website').is('paid_at', null).not('stripe_payment_intent_id', 'is', null);
  if (error) return false;
  for (const row of rows ?? []) {
    try {
      const s = stripeFor({ ...ctx, cardAccount: row.platform_account ?? ctx.cardAccount });
      const intent = await s.stripe.paymentIntents.retrieve(row.stripe_payment_intent_id, undefined, s.options);
      if (['succeeded', 'processing', 'requires_capture'].includes(intent.status)) return false;
      if (intent.status !== 'canceled') await s.stripe.paymentIntents.cancel(intent.id, undefined, s.options);
    } catch (cause) {
      console.error('[split] open card form not cancelled:', ctx.rental.id, cause instanceof Error ? cause.message : cause);
      return false;
    }
    await sb.from('payments').update({
      status: 'Reversed', remaining_amount: 0, capture_status: 'expired', refund_reason: VOIDED_LINK_NOTE, updated_at: new Date().toISOString(),
    }).eq('id', row.id).eq('status', 'Pending').is('paid_at', null);
  }
  return true;
}

/** Was one of this rental's emailed pages paid a moment ago (the webhook is still on its way)? */
export async function linkJustPaid(sb: Sb, ctx: RentalCtx): Promise<boolean> {
  const { data: rows } = await sb.from('payments').select('stripe_checkout_session_id').eq('rental_id', ctx.rental.id)
    .eq('status', 'Pending').not('stripe_checkout_session_id', 'is', null);
  if (!rows?.length) return false;
  try {
    const s = stripeFor(ctx);
    for (const row of rows) {
      const session = await s.stripe.checkout.sessions.retrieve(row.stripe_checkout_session_id, undefined, s.options).catch(() => null);
      if (session?.status === 'complete' || session?.payment_status === 'paid') return true;
    }
  } catch {
    // not set up: nothing can have been paid
  }
  return false;
}

/**
 * The address the customer pays at, for everything the rental owes now.
 * Stripe: a payment page that also keeps the card, so the payments after this
 * one are taken by themselves. Square, or no way to make one: the rental's own
 * page on the company's site, which has a Pay button.
 */
export async function payAddress(sb: Sb, ctx: RentalCtx): Promise<{ url: string; cents: number; page: boolean }> {
  const cents = await owedCents(sb, ctx.rental.id);
  const fallback = { url: ctx.rentalUrl, cents, page: false };
  if (cents <= 0 || ctx.tenant.payment_provider === 'square' || !ctx.customer) return fallback;
  try {
    await closeOpenLinks(sb, ctx);
    const account = getChargePlatformAccount(ctx.tenant);
    const mode: StripeMode = ctx.tenant.stripe_mode === 'live' ? 'live' : 'test';
    const connect = getConnectAccountId(ctx.tenant as Parameters<typeof getConnectAccountId>[0]) ?? null;
    if (mode === 'live' && !connect) return fallback;
    const stripe = getStripeClientForAccount(account, mode);
    const options = connect ? { stripeAccount: connect } : undefined;
    const stripeCustomer = await getCustomerIdForAccount({
      supabase: sb as unknown as Parameters<typeof getCustomerIdForAccount>[0]['supabase'],
      stripe, account, stripeAccount: connect, customerRowId: ctx.customer.id, customer: ctx.customer,
    }).catch(() => null);
    const email = text(ctx.customer.email);
    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      payment_method_types: ['card'],
      line_items: [{ quantity: 1, price_data: {
        currency: ctx.currency.toLowerCase(),
        unit_amount: cents,
        product_data: { name: `Rental ${ctx.rental.rental_number ?? ''}`.trim(), description: ctx.tenant.company_name ?? undefined },
      } }],
      ...(stripeCustomer ? { customer: stripeCustomer } : email ? { customer_email: email } : {}),
      payment_intent_data: { setup_future_usage: 'off_session' },
      success_url: `${ctx.rentalUrl}?paid=rental`,
      cancel_url: ctx.rentalUrl,
      // "portal": money for a rental that is already booked. The webhook records
      // it and leaves the rental's own state alone. No client_reference_id, so a
      // page that runs out never cancels anything.
      metadata: { rental_id: ctx.rental.id, tenant_id: ctx.tenant.id, tenant_slug: ctx.tenant.slug, stripe_mode: mode, source: 'portal', split: 'true' },
    }, options);
    if (!session.url) return fallback;
    const amount = centsToAmount(cents);
    const { error } = await sb.from('payments').insert({
      rental_id: ctx.rental.id, customer_id: ctx.customer.id, vehicle_id: ctx.rental.vehicle_id, tenant_id: ctx.tenant.id,
      amount, remaining_amount: amount, payment_date: new Date().toISOString().slice(0, 10), method: 'Card', payment_type: 'Payment',
      status: 'Pending', verification_status: 'pending', capture_status: 'requires_capture',
      stripe_checkout_session_id: session.id, platform_account: account, booking_source: 'admin',
    });
    if (error) {
      await stripe.checkout.sessions.expire(session.id, undefined, options).catch(() => {});
      console.error('[split] pay page not recorded, closed again:', error.message);
      return fallback;
    }
    return { url: session.url, cents, page: true };
  } catch (cause) {
    console.error('[split] no pay page, sending the rental page instead:', cause instanceof Error ? cause.message : cause);
    return fallback;
  }
}

/* ─────────────────────────────── messages ─────────────────────────────── */

interface Button { label: string; href: string }

function emailBody(title: string, paragraphs: string[], buttons: Button[] = [], accent = '#1a1a1a'): string {
  const links = buttons.map((b, i) =>
    `<a href="${esc(b.href)}" style="display:inline-block;margin:0 8px 8px 0;padding:12px 22px;border-radius:8px;font-size:15px;font-weight:600;text-decoration:none;` +
    (i === 0 ? `background:${accent};color:#ffffff;` : `background:#ffffff;color:${accent};border:1px solid ${accent};`) + `">${esc(b.label)}</a>`).join('');
  return `<tr><td style="padding:32px 30px;">
    <h2 style="margin:0 0 16px;font-size:20px;color:#1a1a1a;">${esc(title)}</h2>
    ${paragraphs.map((p) => `<p style="margin:0 0 12px;color:#444444;font-size:15px;line-height:1.6;">${p}</p>`).join('')}
    ${links ? `<p style="margin:20px 0 0;">${links}</p>` : ''}
  </td></tr>`;
}

/** An email to the customer, in the company's own look. `key` stops the same one going twice within a day. */
export async function emailCustomer(sb: Sb, ctx: RentalCtx, a: { key: string; subject: string; title: string; paragraphs: string[]; buttons?: Button[] }): Promise<boolean> {
  const to = text(ctx.customer?.email);
  if (!to) return false;
  try {
    const branding = await getTenantBranding(ctx.tenant.id, sb);
    const result = await sendResendEmail({
      to,
      tenantId: ctx.tenant.id,
      subject: a.subject,
      html: wrapWithBrandedTemplate(emailBody(a.title, a.paragraphs, a.buttons ?? [], branding.primaryColor || '#1a1a1a'), branding),
      idempotencyKey: `split-${a.key}`,
      source: 'split-payments',
      notificationKey: a.key.split(':')[0],
    }, sb);
    if (!result.success) console.error('[split] customer email not sent:', a.key, result.error);
    return result.success;
  } catch (cause) {
    console.error('[split] customer email failed:', a.key, cause instanceof Error ? cause.message : cause);
    return false;
  }
}

/** A notice in the company's portal, and the same by email. `key` stops a repeat. */
export async function tellCompany(sb: Sb, ctx: RentalCtx, a: { key: string; type: string; title: string; message: string }): Promise<void> {
  await notifyOperatorsInApp({ tenantId: ctx.tenant.id, type: a.type, title: a.title, message: a.message, link: ctx.portalPath, dedupeKey: a.key, metadata: { rental_id: ctx.rental.id } });
  try {
    const to = await getTenantNotificationRecipient(sb, ctx.tenant.id);
    if (!to) return;
    await sendResendEmail({
      to,
      tenantId: ctx.tenant.id,
      subject: a.title,
      html: `<p>${esc(a.message)}</p><p>Rental ${esc(ctx.rental.rental_number ?? '')} · ${esc(ctx.customer?.name ?? 'customer')} · ${esc(ctx.carName)}</p><p>Open the rental in your portal to see it.</p>`,
      idempotencyKey: `split-co-${a.key}`,
      source: 'split-payments',
      notificationKey: a.type,
    }, sb);
  } catch (cause) {
    console.error('[split] company email failed:', a.key, cause instanceof Error ? cause.message : cause);
  }
}

export async function history(sb: Sb, ctx: RentalCtx, action: string, details: Row, actorId: string | null = null): Promise<void> {
  const { error } = await sb.from('audit_logs').insert({
    actor_id: actorId, tenant_id: ctx.tenant.id, action, entity_type: 'rental', entity_id: ctx.rental.id, details,
    activity_source: actorId ? 'tenant_user' : 'system',
  });
  if (error) console.error('[split] history not written:', action, error.message);
}

/** The payments of a rental with what each still owes, in order. */
export async function splitRows(sb: Sb, rentalId: string): Promise<Row[]> {
  const { data, error } = await sb.from('rental_split_payments_view').select('*').eq('rental_id', rentalId).order('seq');
  if (error) throw error;
  return data ?? [];
}

/** "the next is $420.00 on Tue, Feb 2", or nothing when none is left. */
export function nextLine(ctx: RentalCtx, rows: Row[]): string {
  const next = rows.find((r) => r.state === 'scheduled');
  return next ? `Your next payment is ${esc(ctx.money(amountToCents(next.total_amount)))} on ${esc(day(next.charge_on))}.` : 'That was the last payment for this rental.';
}
