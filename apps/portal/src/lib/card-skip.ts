/**
 * feat-021 · "Skip for now": the portal's words and rules, pure (Vitest runs
 * this file: docs/application/feat-021-card-skip/evals).
 *
 * Someone who skipped the card at signup is on a free trial with no card.
 * Every portal page carries a banner until a card is added; the last 3 days
 * it turns amber and says when the account closes.
 */

const DAY_MS = 86_400_000;

/** A trial with no card on the Drive247 subscription: the banner's condition. */
export function needsCard(sub: { status?: string | null; card_last4?: string | null; trial_end?: string | null } | null | undefined, nowMs: number): boolean {
  if (!sub || sub.status !== "trialing" || sub.card_last4) return false;
  const end = Date.parse(sub.trial_end ?? "");
  return Number.isFinite(end) && end > nowMs;
}

/** Whole days left, rounded up. */
export function trialDaysLeft(trialEndMs: number, nowMs: number): number {
  return Math.max(0, Math.ceil((trialEndMs - nowMs) / DAY_MS));
}

/** "December 17", the trial end as the banners say it (Neema, 7 Dec: US format). */
export function bannerDate(ms: number, timeZone?: string): string {
  return new Date(ms).toLocaleDateString("en-US", { month: "long", day: "numeric", ...(timeZone ? { timeZone } : {}) });
}

/**
 * The banner (Neema's spec, item 2): "Your free trial ends on [date] ([n] days
 * left). Add a card to keep your account and booking site." In the last 3 days
 * it is amber: "Your account closes on [date]".
 */
export function noCardBanner(trialEndMs: number, nowMs: number, timeZone?: string): {
  text: string;
  closing: boolean;
  daysLeft: number;
} {
  const left = trialDaysLeft(trialEndMs, nowMs);
  const date = bannerDate(trialEndMs, timeZone);
  const closing = left <= 3;
  const text = closing
    ? `Your account closes on ${date} (${left} ${left === 1 ? "day" : "days"} left). Add a card to keep your account and booking site.`
    : `Your free trial ends on ${date} (${left} days left). Add a card to keep your account and booking site.`;
  return { text, closing, daysLeft: left };
}

/**
 * The same banner on a phone, one short line; "Add card" follows it as a link
 * (Ghulam, 22 Dec 2026): "Trial ends Jan 5 · 20% off saved".
 */
export function noCardPhoneLine(trialEndMs: number, nowMs: number, percentOff?: number | null, timeZone?: string): string {
  const date = new Date(trialEndMs).toLocaleDateString("en-US", { month: "short", day: "numeric", ...(timeZone ? { timeZone } : {}) });
  const lead = trialDaysLeft(trialEndMs, nowMs) <= 3 ? `Account closes ${date}` : `Trial ends ${date}`;
  return percentOff ? `${lead} · ${percentOff}% off saved` : lead;
}

/**
 * The same one line once a card is saved: "Trial ends Jan 5, then $103.20"
 * (Hamza, 22 Dec 2026). The price is the first charge as Stripe will make it,
 * and is left out until it is known.
 */
export function cardOnFilePhoneLine(o: { endsOn: string | null; daysLeft: number; price: string | null; cancelling: boolean }): string {
  const when = o.daysLeft <= 0 ? "today" : (o.endsOn ?? "soon");
  if (o.cancelling) return `Cancelled · access ends ${when}`;
  return `Trial ends ${when}${o.price ? `, then ${o.price}` : ""}`;
}

/** Where the card form was opened from (PostHog `card_added_later.source`). */
export type CardSource = "banner" | "email_day1" | "email_day7" | "email_day12" | "email_day13" | "publish" | "bryan" | "billing";

export function cardSourceFromQuery(value: string | null | undefined): CardSource {
  const v = (value ?? "").trim();
  return (["banner", "email_day1", "email_day7", "email_day12", "email_day13", "publish", "bryan", "billing"] as const).includes(v as CardSource)
    ? (v as CardSource)
    : "banner";
}

/** The card form's heading and line for where it was opened from. */
export function addCardWords(source: CardSource, trialEndMs: number | null, timeZone?: string): { title: string; line: string } {
  const until = trialEndMs ? bannerDate(trialEndMs, timeZone) : null;
  if (source === "publish") {
    return {
      title: "Add a card to go live",
      line: until ? `No charge until ${until}.` : "No charge until your trial ends.",
    };
  }
  return {
    title: "Add a card",
    line: until
      ? `Keep your account and booking site. No charge until ${until}; your trial still ends then.`
      : "Keep your account and booking site. No charge until your trial ends.",
  };
}

/** The heading and line of the first screen: Google Pay, Apple Pay or a card (Ghulam, 24 Dec 2026). */
export function choosePayWords(source: CardSource, trialEndMs: number | null, timeZone?: string): { title: string; line: string } {
  const noCharge = `No charge until ${trialEndMs ? bannerDate(trialEndMs, timeZone) : "your trial ends"}.`;
  return {
    title: "Choose how to pay",
    line: source === "publish"
      ? `Save a way to pay and your booking site goes live. ${noCharge}`
      : `Save a way to pay to keep your account and booking site. ${noCharge}`,
  };
}

/** Whether Stripe found a wallet for this device; with none, the card form opens at once. */
export function hasWallet(available: { applePay?: boolean; googlePay?: boolean } | null | undefined): boolean {
  return !!available && (available.applePay === true || available.googlePay === true);
}

/** The event the banner, the emails' link and Publish use to open the card form. */
export const OPEN_ADD_CARD_EVENT = "d247:open-add-card";

export interface OpenAddCardDetail {
  source: CardSource;
  /** Resolves true once the card is saved, false if the form was closed. */
  resolve?: (added: boolean) => void;
}

/** Open the card form from anywhere in the portal. Resolves when it closes. */
export function openAddCard(source: CardSource): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof window === "undefined") return resolve(false);
    window.dispatchEvent(new CustomEvent<OpenAddCardDetail>(OPEN_ADD_CARD_EVENT, { detail: { source, resolve } }));
  });
}
