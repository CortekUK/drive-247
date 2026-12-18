// Installments with Klarna (feat-026).
//
// The customer pays Klarna in parts, the company gets the whole amount up
// front, and Klarna runs the plan. On our side it is ONE paid-in-full payment
// with no card behind it.
//
// Who can have it, and which payment methods Stripe may show, are decided here
// and nowhere else. The browser is handed `elements` as it is, because Stripe
// refuses a payment whose form and intent were set up differently.

/** Northwind only, until Ghulam says otherwise. The portal and the booking site ask this file, through their functions. */
const KLARNA_SLUGS: readonly string[] = ['northwind'];

export const isKlarnaTenant = (slug: string | null | undefined): boolean => !!slug && KLARNA_SLUGS.includes(slug);

export interface KlarnaTenant {
  slug?: string | null;
  payment_provider?: string | null;
  klarna_enabled?: boolean | null;
}

/** The company has switched Klarna on, and is one that may. */
export const klarnaSwitchedOn = (tenant: KlarnaTenant | null | undefined): boolean =>
  !!tenant && isKlarnaTenant(tenant.slug) && tenant.payment_provider !== 'square' && tenant.klarna_enabled === true;

export interface KlarnaPayment {
  amount: number;
  owedOnRental: number;
  autoExtend?: boolean | null;
}

/**
 * Klarna is only for paying in full. Anything charged again later by itself
 * (auto-extension) needs a card, and a part payment would leave
 * a balance that has no card to collect from.
 */
export const klarnaFitsPayment = (p: KlarnaPayment): boolean =>
  !p.autoExtend && p.amount > 0 && p.amount >= p.owedOnRental - 0.01;

/**
 * May this payment be offered with Klarna? The one question both payment
 * functions ask. It reads the switch in its own query, so a company without
 * Klarna costs one read, and any failure here means "no Klarna", never a
 * payment that cannot be made.
 */
export async function klarnaOffered(
  // deno-lint-ignore no-explicit-any
  supabase: any,
  p: { tenantId: string | null; rentalId: string | null | undefined; amount: number; notForFullPayment?: boolean },
): Promise<boolean> {
  if (!p.tenantId || !p.rentalId || p.notForFullPayment) return false;
  const { data: tenant } = await supabase
    .from('tenants').select('slug, payment_provider, klarna_enabled').eq('id', p.tenantId).maybeSingle();
  if (!klarnaSwitchedOn(tenant)) return false;

  // Split payments (feat-033): a rental paid in parts has payments still to
  // come, and they need a card. Klarna is for paying everything now.
  // A failed read here is "not split": it must never switch Klarna off for everyone.
  const { data: waiting } = await supabase
    .from('rental_split_payments').select('id').eq('rental_id', p.rentalId).eq('status', 'scheduled').limit(1);
  if ((waiting ?? []).length > 0) return false;

  const [rental, charges] = await Promise.all([
    supabase.from('rentals').select('auto_extend_enabled').eq('id', p.rentalId).eq('tenant_id', p.tenantId).maybeSingle(),
    supabase.from('ledger_entries').select('remaining_amount').eq('rental_id', p.rentalId).eq('type', 'Charge').gt('remaining_amount', 0),
  ]);
  if (rental.error || !rental.data || charges.error) return false;
  return klarnaFitsPayment({
    amount: p.amount,
    owedOnRental: (charges.data ?? []).reduce((sum: number, c: { remaining_amount: number }) => sum + Number(c.remaining_amount), 0),
    autoExtend: rental.data.auto_extend_enabled,
  });
}

/** Other "pay later" and one-time methods. The saved card used to keep these off the form. */
const ONE_TIME_METHODS = ['affirm', 'afterpay_clearpay', 'zip', 'alipay', 'wechat_pay', 'crypto'];

/** The methods we can charge again later. Each is saved by itself: saving the whole payment hides Klarna's plans. */
const SAVED_METHODS = ['card', 'link', 'cashapp'] as const;

export interface PaymentRules {
  /** Written on the PaymentIntent, so a later attempt knows how it was set up. */
  id: 'klarna' | 'card';
  // deno-lint-ignore no-explicit-any
  intent: Record<string, any>;
  /** The same rules in Stripe.js words, for `stripe.elements({ mode: 'payment', … })`. */
  elements: Record<string, unknown>;
}

export function paymentRules(withKlarna: boolean): PaymentRules {
  if (!withKlarna) {
    const excluded = [...ONE_TIME_METHODS, 'klarna'];
    return {
      id: 'card',
      intent: { setup_future_usage: 'off_session', excluded_payment_method_types: excluded },
      elements: { setupFutureUsage: 'off_session', excludedPaymentMethodTypes: excluded },
    };
  }
  return {
    id: 'klarna',
    intent: {
      payment_method_options: Object.fromEntries(SAVED_METHODS.map((m) => [m, { setup_future_usage: 'off_session' }])),
      excluded_payment_method_types: ONE_TIME_METHODS,
    },
    elements: {
      // Stripe.js spells this one in the server's way, even in the browser.
      paymentMethodOptions: Object.fromEntries(SAVED_METHODS.map((m) => [m, { setup_future_usage: 'off_session' }])),
      excludedPaymentMethodTypes: ONE_TIME_METHODS,
    },
  };
}

/** What `payments.method` should say. Everything that is not Klarna stays "Card", as it always was. */
export async function methodPaidWith(
  // deno-lint-ignore no-explicit-any
  stripe: any,
  paymentIntentId: string | null | undefined,
  stripeOptions?: { stripeAccount: string },
): Promise<'Card' | 'Klarna'> {
  if (!paymentIntentId) return 'Card';
  try {
    const intent = await stripe.paymentIntents.retrieve(paymentIntentId, { expand: ['latest_charge'] }, stripeOptions);
    return intent?.latest_charge?.payment_method_details?.type === 'klarna' ? 'Klarna' : 'Card';
  } catch (error) {
    console.error('[klarna] could not read how this was paid:', paymentIntentId, error instanceof Error ? error.message : error);
    return 'Card';
  }
}

/**
 * A checkout page that offered Klarna was paid: write down what it was paid
 * with. Every other checkout returns at once, with nothing read or written.
 */
export async function recordKlarnaCheckout(
  // deno-lint-ignore no-explicit-any
  supabase: any,
  // deno-lint-ignore no-explicit-any
  stripe: any,
  // deno-lint-ignore no-explicit-any
  session: any,
  stripeOptions?: { stripeAccount: string },
): Promise<void> {
  if (!session?.payment_method_types?.includes('klarna')) return;
  const intentId = typeof session.payment_intent === 'string' ? session.payment_intent : session.payment_intent?.id;
  if ((await methodPaidWith(stripe, intentId, stripeOptions)) !== 'Klarna') return;
  await supabase.from('payments').update({ method: 'Klarna' }).eq('stripe_checkout_session_id', session.id);
}

/**
 * Paid with Klarna, and so with no card of its own. Money that was given back
 * does not count. The only rentals that are ever asked to add a card.
 */
export async function klarnaPaidRentals(
  // deno-lint-ignore no-explicit-any
  supabase: any,
  by: { tenantId: string; customerId: string } | { tenantId: string; rentalId: string },
): Promise<string[]> {
  let query = supabase
    .from('payments').select('rental_id').eq('tenant_id', by.tenantId).eq('method', 'Klarna')
    .in('status', ['Applied', 'Completed', 'Partial', 'Credit', 'Partial Refund']).not('rental_id', 'is', null);
  query = 'rentalId' in by ? query.eq('rental_id', by.rentalId) : query.eq('customer_id', by.customerId);
  const { data, error } = await query;
  if (error) throw error;
  return [...new Set((data ?? []).map((row: { rental_id: string }) => row.rental_id))] as string[];
}

/**
 * The currencies Klarna takes, by the country of the company's Stripe account.
 * Outside this list Klarna refuses every payment, whatever the account says.
 */
const EUROPE = ['eur', 'gbp', 'dkk', 'nok', 'sek', 'czk', 'ron', 'pln', 'chf'];
const CURRENCIES_BY_COUNTRY: Record<string, readonly string[]> = {
  US: ['usd'], CA: ['cad'], AU: ['aud'], NZ: ['nzd'],
  ...Object.fromEntries(
    'AT BE CH CY CZ DE DK EE ES FI FR GB GR HR IE IT LT LU LV MT NL NO PL PT RO SE SI SK'.split(' ').map((c) => [c, EUROPE]),
  ),
};

export const klarnaTakes = (country: string | null | undefined, currency: string): boolean =>
  (CURRENCIES_BY_COUNTRY[String(country ?? '').toUpperCase()] ?? []).includes(currency.toLowerCase());
