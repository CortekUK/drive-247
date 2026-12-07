/**
 * The portal's prepaid-card bars (Neema, 7 Dec 2026): when they show and what
 * they say. Pure, so they can be checked without the portal.
 *
 *   - While the card on file is prepaid: one short line with Change card.
 *   - In the last 3 days of the trial: a second bar, its own id, so it shows
 *     even if the first one was closed ("even if they clicked off the first
 *     one"). Closing it hides it for the rest of that day only.
 */

import { bannerDate, trialDaysLeft } from "./card-skip";

export interface PrepaidCardSub {
  status?: string | null;
  card_last4?: string | null;
  card_funding?: string | null;
  card_funding_last4?: string | null;
  trial_end?: string | null;
}

/** Subscriptions that will be charged: a bar on a closed one helps nobody. */
const LIVE = new Set(["trialing", "active", "past_due"]);

/** The trial-ending bar takes over for the trial's last 3 days. */
export const PREPAID_TRIAL_ENDING_DAYS = 3;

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

/** One line (Neema: "on one line please so it's thinner"). */
export const PREPAID_BANNER_TEXT = {
  title: "Your card on file is prepaid.",
  line: "These often fail on monthly payments.",
} as const;

/**
 * The trial-ending bar's words, or null when it should not show: trialing,
 * prepaid card on file, and the trial ends within 3 days.
 */
export function prepaidTrialEnding(
  sub: PrepaidCardSub | null | undefined,
  nowMs: number,
  timeZone?: string,
): { title: string; line: string; daysLeft: number; endDay: string } | null {
  if (!isPrepaidCardOnFile(sub) || sub?.status !== "trialing") return null;
  const end = Date.parse(sub?.trial_end ?? "");
  if (!Number.isFinite(end) || end <= nowMs) return null;
  const left = trialDaysLeft(end, nowMs);
  if (left > PREPAID_TRIAL_ENDING_DAYS) return null;
  const date = bannerDate(end, timeZone);
  return {
    title: `Your trial ends on ${date} (${left} ${left === 1 ? "day" : "days"} left).`,
    line: "Your prepaid card may fail on the first payment.",
    daysLeft: left,
    endDay: new Date(end).toISOString().slice(0, 10),
  };
}
