/**
 * Which payment companies the "Set up payments to add a rental" window offers,
 * and when a Square company counts as set up. (Hamza, 29 Dec 2026)
 *
 * Pure: no imports, so Vitest runs it.
 */
export type PaymentCompany = "stripe" | "square";

export interface PaymentSetupFacts {
  payment_provider?: string | null;
  /** The one-time choice between Stripe and Square has been made. */
  payment_provider_locked_at?: string | null;
  country?: string | null;
}

/** Stripe first. Square only when the company may still choose it; alone when it already has. */
export function paymentChoices(
  facts: PaymentSetupFacts | null | undefined,
  squareWorksIn: (country: string) => boolean,
): PaymentCompany[] {
  if (facts?.payment_provider === "square") return ["square"];
  if (facts?.payment_provider_locked_at) return ["stripe"];
  if (facts?.country && !squareWorksIn(facts.country)) return ["stripe"];
  return ["stripe", "square"];
}

/**
 * "I'll take cash for now" (Ghulam, 29 Dec 2026): the owner chose it, and the company still
 * cannot take a card. Connecting Stripe or Square ends it by itself: nothing to switch off.
 */
export function takingCash(chosenAt: string | null | undefined, cannotTakeCards: boolean): boolean {
  return cannotTakeCards && !!chosenAt;
}

/**
 * Choosing Square is not the same as connecting it. Connected: a Square account that
 * has not been disconnected, with a place that takes cards (`location_id` stays empty
 * when Square could not be switched on). A sign-in that has run out still counts: its
 * own warning covers that, and it must not stop a working company adding rentals.
 */
export function squareLinked(rows: ReadonlyArray<{ status: string | null; location_id: string | null }>): boolean {
  return rows.some((row) => row.status !== "revoked" && !!row.location_id);
}
