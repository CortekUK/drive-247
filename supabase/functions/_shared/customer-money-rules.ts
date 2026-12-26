// feat-024 spec 04 · What a customer owes and has received, in whole cents.
// Pure: no imports. Every screen and the export use these, so one customer
// shows one number everywhere.

/** Dollars to cents, rounding half away from zero. The small nudge undoes float error (10.005*100 = 1000.4999…). */
export function toCents(dollars: number | string | null | undefined): number {
  const x = Number(dollars ?? 0);
  if (!Number.isFinite(x)) return 0;
  const cents = Math.round(Math.abs(x) * 100 + 1e-6);
  return x < 0 && cents !== 0 ? -cents : cents;
}

/** Owed = what is left unpaid on the charges, never below zero. Refunds play no part. */
export function owedCents(chargeRemainingCents: number[]): number {
  return Math.max(0, chargeRemainingCents.reduce((s, c) => s + c, 0));
}

/** Received = payments less refunds. May be below zero when more was refunded than paid here. */
export function receivedCents(paymentCents: number[], refundCents: number[] = []): number {
  const sum = (a: number[]) => a.reduce((s, c) => s + c, 0);
  return sum(paymentCents) - sum(refundCents);
}

const NOT_ARRIVED = new Set(["pending", "failed", "cancelled", "canceled", "released", "reversed"]);
const HOLD_ONLY = new Set(["requires_capture", "expired", "cancelled", "canceled"]);

/** Did this payment really arrive? A card hold that is waiting, ran out or was let go never did (04.11). */
export function moneyArrived(status: string | null | undefined, captureStatus?: string | null): boolean {
  return !NOT_ARRIVED.has((status ?? "").toLowerCase()) && !HOLD_ONLY.has((captureStatus ?? "").toLowerCase());
}

/** Cents to "$1,234.56". */
export function formatCents(cents: number, currency = "USD"): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(cents / 100);
}
