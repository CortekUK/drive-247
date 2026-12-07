/**
 * The portal's prepaid-card bar (Neema, 7 Dec 2026): when it shows and what it
 * says. Pure, so it can be checked without the portal.
 */

export interface PrepaidCardSub {
  status?: string | null;
  card_last4?: string | null;
  card_funding?: string | null;
  card_funding_last4?: string | null;
}

/** Subscriptions that will be charged: a bar on a closed one helps nobody. */
const LIVE = new Set(["trialing", "active", "past_due"]);

/**
 * True while the card on file is the prepaid card the signup (or the portal's
 * Add card) recorded. A changed card has new last 4 digits, so the bar goes.
 */
export function isPrepaidCardOnFile(sub: PrepaidCardSub | null | undefined): boolean {
  if (!sub || !LIVE.has(String(sub.status))) return false;
  if (sub.card_funding !== "prepaid") return false;
  return !!sub.card_last4 && sub.card_funding_last4 === sub.card_last4;
}

/** Only on the dashboard and the billing page, not on every screen. */
export function onPrepaidBannerPage(pathname: string | null | undefined): boolean {
  const p = pathname ?? "";
  return p === "/" || p === "/subscription" || p.startsWith("/subscription/");
}

export const PREPAID_BANNER_TEXT = {
  title: "Your card on file is prepaid.",
  line: "Prepaid cards often fail on monthly payments. Switch to a debit or credit card to keep your account running.",
} as const;
