/**
 * Which notices are about payments, and how to say the others without an amount.
 *
 * A manager without the Payments permission must not be shown payments (Ghulam,
 * 19 Dec 2026). One place for this: the phone push (push-operator-notification) and
 * the portal's bell both call it. No imports, so both can load it.
 */

/** A type containing any of these is about money in, out or held. */
export const PAYMENT_TYPE_WORDS = ["payment", "refund", "deposit", "insufficient_balance"] as const;

/** Fines have their own permission, so they are asked about separately. */
export const FINE_TYPE = "fine_new";

export function noticeHiddenFrom(type: string | null | undefined, can: { payments: boolean; fines: boolean }): boolean {
  const t = String(type ?? "").toLowerCase();
  if (!can.payments && PAYMENT_TYPE_WORDS.some((word) => t.includes(word))) return true;
  return !can.payments && !can.fines && t === FINE_TYPE;
}

const AMOUNT = /(?:[$£€₹]|\b(?:USD|GBP|EUR|CAD|AUD|AED|PKR)\s?)\s?\d/i;

/** The text with every sentence that names an amount left out. */
export function withoutAmounts(text: string | null | undefined): string {
  return String(text ?? "")
    .split(/(?<=[.!?])\s+/)
    .filter((sentence) => !AMOUNT.test(sentence))
    .join(" ");
}
