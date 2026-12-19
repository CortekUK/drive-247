/**
 * What happens to a refund when the payment behind it is reversed.
 *
 * Found live on 19 Dec 2026 (Luxurious, R-8bd483): staff recorded a $200 deposit
 * by hand, pressed Refund because it never arrived, then reversed the payment.
 * The payment went, the refund stayed, and an unpaid deposit read "Refunded"
 * with no way left to collect it.
 *
 * The rule: a charge can never have more refunded than was paid towards it. When
 * a reversal would break that, the surplus refund never happened either.
 *
 * Only refunds written down by hand are ever cleared. A refund that went through
 * a card processor moved real money and stays, whatever the sums say.
 */

export interface RefundEntry {
  id: string;
  /** Stored negative; the sign is ignored here. */
  amount: number | string;
  reference: string | null;
  created_at: string;
}

export interface RefundClearing {
  remove: string[];
  /** Refund rows that are only partly surplus, with their new (negative) amount. */
  reduce: Array<{ id: string; amount: number }>;
  cleared: number;
  /** Surplus that could not be cleared because no hand-written refund covers it. */
  left: number;
}

const cents = (v: number | string | null | undefined) => Math.round(Math.abs(Number(v) || 0) * 100);

/** process-refund writes "Refund: reason", and adds "(Stripe: re_…)" when a card was refunded. */
export function isHandRecordedRefund(reference: string | null): boolean {
  const text = (reference ?? "").trim();
  return /^refund:/i.test(text) && !/\((stripe|square)\s*:/i.test(text);
}

/**
 * @param reversedAmount what the payment being reversed had paid towards this charge type
 * @param stillPaid      what every other payment has paid towards it
 */
export function planRefundClearing(
  reversedAmount: number | string,
  stillPaid: number | string,
  refunds: RefundEntry[],
): RefundClearing {
  const refunded = refunds.reduce((sum, r) => sum + cents(r.amount), 0);
  let surplus = Math.min(cents(reversedAmount), Math.max(0, refunded - cents(stillPaid)));

  const plan: RefundClearing = { remove: [], reduce: [], cleared: 0, left: 0 };
  const byHand = refunds
    .filter((r) => isHandRecordedRefund(r.reference))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));

  let cleared = 0;
  for (const refund of byHand) {
    if (surplus <= 0) break;
    const size = cents(refund.amount);
    if (size <= 0) continue;
    const take = Math.min(size, surplus);
    if (take === size) plan.remove.push(refund.id);
    else plan.reduce.push({ id: refund.id, amount: -(size - take) / 100 });
    surplus -= take;
    cleared += take;
  }
  plan.cleared = cleared / 100;
  plan.left = surplus / 100;
  return plan;
}
