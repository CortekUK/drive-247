/**
 * What one payment can still give back, charge by charge (feat-044, spec 03).
 *
 * A payment settles several charges at once (rental, tax, service fee, extras),
 * but `process-refund` hands money back for ONE charge type at a time and never
 * more than was paid for it. So "refund the whole payment" is a list of refunds,
 * and this is the one place that list is worked out. Whole cents in, whole cents out.
 *
 * No imports, so the tests can load it.
 */

export type RefundPart = {
  key: string;
  category: string;
  /** Set on an extension's charges: the refund has to name which extension. */
  extensionId: string | null;
  cents: number;
};

type Allocated = { chargeId: string; amountCents: number };
type PaymentLike = {
  id: string;
  amountCents: number;
  refundedCents: number;
  depositAppliedCents: number;
  allocations: Allocated[];
};
type ChargeLike = { id: string; category: string; extensionId?: string | null };
type RefundLike = { category: string; amountCents: number; extensionId?: string | null };

const DEPOSIT = "Security Deposit";
const keyOf = (category: string, extensionId: string | null) => (extensionId ? `${category}|${extensionId}` : category);

export function refundableParts(
  payment: PaymentLike,
  payments: PaymentLike[],
  charges: ChargeLike[],
  refunds: RefundLike[],
  depositRefundedCents = 0
): RefundPart[] {
  const chargeById = new Map(charges.map((c) => [c.id, c]));

  /** What a payment put into each charge type. */
  const appliedBy = (p: PaymentLike) => {
    const map = new Map<string, { category: string; extensionId: string | null; cents: number }>();
    const add = (category: string, extensionId: string | null, cents: number) => {
      if (cents <= 0) return;
      const key = keyOf(category, extensionId);
      const had = map.get(key);
      map.set(key, { category, extensionId, cents: (had?.cents ?? 0) + cents });
    };
    for (const a of p.allocations) {
      const c = chargeById.get(a.chargeId);
      if (c) add(c.category, c.extensionId ?? null, a.amountCents);
    }
    add(DEPOSIT, null, p.depositAppliedCents);
    return map;
  };

  const refundedFor = new Map<string, number>();
  for (const r of refunds) {
    const key = keyOf(r.category, r.extensionId ?? null);
    refundedFor.set(key, (refundedFor.get(key) ?? 0) + r.amountCents);
  }
  if (depositRefundedCents > 0) refundedFor.set(DEPOSIT, depositRefundedCents);

  const paidFor = new Map<string, number>();
  const payersOf = new Map<string, number>();
  for (const p of payments) {
    for (const [key, v] of appliedBy(p)) {
      paidFor.set(key, (paidFor.get(key) ?? 0) + v.cents);
      payersOf.set(key, (payersOf.get(key) ?? 0) + 1);
    }
  }

  // What is left in this payment after what it has already given back.
  let budget = Math.max(0, payment.amountCents - payment.refundedCents);
  const rows = [...appliedBy(payment)].map(([key, v]) => ({
    key,
    ...v,
    cents: Math.max(0, Math.min(v.cents, (paidFor.get(key) ?? 0) - (refundedFor.get(key) ?? 0))),
    shared: (payersOf.get(key) ?? 1) > 1,
  }));

  /* A charge only this payment settled is certain. Where two payments share a
     charge, the refund rows do not say whose money went back, so those take
     whatever this payment still has after the certain ones. */
  const parts: RefundPart[] = [];
  for (const row of [...rows.filter((r) => !r.shared), ...rows.filter((r) => r.shared)]) {
    const cents = Math.min(row.cents, budget);
    if (cents <= 0) continue;
    budget -= cents;
    parts.push({ key: row.key, category: row.category, extensionId: row.extensionId, cents });
  }
  return parts.sort((a, b) => b.cents - a.cents || a.key.localeCompare(b.key));
}

/**
 * Splits an amount over the parts in the proportion they were paid, to the cent.
 * The shares always add up to the amount, and no share is more than its part.
 */
export function splitRefund(parts: RefundPart[], cents: number): RefundPart[] {
  const total = parts.reduce((sum, p) => sum + p.cents, 0);
  const wanted = Math.min(Math.round(cents), total);
  if (wanted <= 0) return [];
  const shares = parts.map((p) => {
    const exact = (p.cents * wanted) / total;
    return { part: p, cents: Math.floor(exact), over: exact - Math.floor(exact) };
  });
  let left = wanted - shares.reduce((sum, s) => sum + s.cents, 0);
  for (const s of [...shares].sort((a, b) => b.over - a.over || b.part.cents - a.part.cents)) {
    if (left <= 0) break;
    if (s.cents < s.part.cents) {
      s.cents += 1;
      left -= 1;
    }
  }
  return shares.filter((s) => s.cents > 0).map((s) => ({ ...s.part, cents: s.cents }));
}
