/**
 * Square companies on the new booking site pay on our /checkout/<paymentId> page
 * (Square's own card fields), not in the Stripe card form.
 *
 * `create-booking-payment-intent` answers `{ provider: 'square', paymentId }` for
 * them. The path is built here from a checked id, never taken from the response,
 * so nothing can send a customer to another address.
 */

/** A row id: a payment's or a rental's. */
const PAYMENT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DOCUMENTS_TOKEN = /^[A-Za-z0-9-]{20,100}$/;

/** Where to go after paying: the booking's documents page, or the customer portal. */
export function afterSquarePayment(params: { get(name: string): string | null }): { href: string; label: string } | null {
  const token = params.get('docs');
  if (token && DOCUMENTS_TOKEN.test(token)) return { href: `/booking/documents/${token}`, label: 'Continue' };
  const rental = params.get('rental');
  if (rental && PAYMENT_ID.test(rental)) return { href: `/portal/rentals/${rental}`, label: 'Back to my booking' };
  if (params.get('from') === 'portal') return { href: '/portal', label: 'Back to my bookings' };
  return null;
}

/** The card page for a Square answer, or null when the answer is not Square's. */
export function squareCheckoutPath(payload: unknown, from?: 'portal'): string | null {
  if (payload === null || typeof payload !== 'object') return null;
  const body = payload as { provider?: unknown; paymentId?: unknown; documentsToken?: unknown };
  if (body.provider !== 'square' || typeof body.paymentId !== 'string' || !PAYMENT_ID.test(body.paymentId)) return null;
  const path = `/checkout/${body.paymentId}`;
  if (typeof body.documentsToken === 'string' && DOCUMENTS_TOKEN.test(body.documentsToken)) {
    return `${path}?docs=${body.documentsToken}`;
  }
  return `${path}?from=${from ?? 'portal'}`;
}

/** Leave for the card page. A browser Back shows a fresh page, not a stuck spinner. */
export function goToSquareCheckout(path: string): void {
  window.addEventListener('pageshow', (event) => { if (event.persisted) window.location.reload(); }, { once: true });
  window.location.assign(path);
}
