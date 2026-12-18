// The money rules for staff payments in New Rental (feat-030). Pure: no imports,
// so Vitest can prove them. Money is whole cents everywhere here.

/** "Paid in person": how the money came in. Same words the portal's Add payment uses. */
export const PAID_IN_PERSON_METHODS = ['Cash', 'Card', 'Bank Transfer'];

/** What a payment link that was closed unpaid carries in `payments.refund_reason`. The '[VOIDED]'
 *  start is what tells it apart from a refund: `notify_refund_processed` skips it (no "Refund
 *  processed" notice for money that never arrived) and the Payments page reads "Voided". */
export const VOIDED_LINK_NOTE = '[VOIDED] The payment link was closed before it was paid';

/** What the rental still owes, in cents, from its charges' remaining amounts (dollars, as stored). */
export function centsOwed(remaining: Array<number | string | null | undefined>): number {
  const cents = remaining.reduce<number>((sum, value) => sum + Math.round(Number(value ?? 0) * 100), 0);
  return Math.max(0, cents);
}

/** The amount on the staff member's button still matches what is owed: within 1 cent. */
export function priceMatches(owedCents: number, expectedCents: unknown): boolean {
  const expected = Number(expectedCents);
  if (!Number.isFinite(expected)) return false;
  return Math.abs(Math.round(expected) - owedCents) <= 1;
}
