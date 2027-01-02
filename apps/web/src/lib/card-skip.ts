/**
 * feat-021 · "Skip for now" on the card step: is the switch on?
 *
 * Super admin → Settings → Signup → `admin_settings.card_skip_enabled`, read
 * through the anon-callable `card_skip_enabled()` (admin_settings is staff
 * only). Off on any failure: off is today's signup, card page included, so a
 * hiccup can only ever show the card page as it was.
 *
 * The server checks the switch again before building a portal with no card
 * (signup-provision), so this only decides whether the link is shown.
 */

let cached: { at: number; on: boolean } | null = null;
let inflight: Promise<boolean> | null = null;
const MAX_AGE_MS = 60_000;

export async function fetchCardSkipEnabled(): Promise<boolean> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) return false;
  try {
    const res = await fetch(`${url.replace(/\/+$/, "")}/rest/v1/rpc/card_skip_enabled`, {
      method: "POST",
      headers: { apikey: anon, Authorization: `Bearer ${anon}`, "Content-Type": "application/json" },
      body: "{}",
      cache: "no-store",
    });
    if (!res.ok) return false;
    return (await res.json()) === true;
  } catch {
    return false;
  }
}

/** Browser: the switch, asked at most once a minute. */
export function cardSkipEnabledInBrowser(): Promise<boolean> {
  if (cached && Date.now() - cached.at < MAX_AGE_MS) return Promise.resolve(cached.on);
  if (!inflight) {
    inflight = fetchCardSkipEnabled().then((on) => {
      cached = { at: Date.now(), on };
      inflight = null;
      return on;
    });
  }
  return inflight;
}

/**
 * This tab's skip, once pressed. Read when the provision request is built (and
 * rebuilt on a retry) and by the build screen's wording. The server also
 * remembers the skip, so a reload mid-build stays a skip.
 */
let skipRequested = false;
export function markCardSkipRequested(): void {
  skipRequested = true;
}
export function isCardSkipRequested(): boolean {
  return skipRequested;
}

/**
 * feat-048 · January offer (Neema, 2 Jan 2027): while a percent-off campaign runs and "Skip for now"
 * is on, every "no card needed" line on the site also says how the discount is earned:
 * "No card needed to start. Add one during your trial to get 20% off."
 *
 * The percent is the running campaign's own (super admin, Promo codes → Campaigns), never typed
 * here, so the second sentence goes by itself when the campaign ends. A referral link's offer is
 * not a campaign and leaves the line as it was.
 */
export function campaignPercentOff(
  offer: { discountType: string; discountValue: number; campaign?: unknown } | null | undefined,
): number | null {
  if (!offer?.campaign || offer.discountType !== "percent") return null;
  const value = Number(offer.discountValue);
  return Number.isFinite(value) && value > 0 && value <= 100 ? value : null;
}

/** The sentence itself, or null when there is no campaign percent to promise. */
export function noCardOfferLine(cardSkip: boolean, percentOff: number | null | undefined): string | null {
  if (!cardSkip || !percentOff) return null;
  return `No card needed to start. Add one during your trial to get ${percentOff}% off.`;
}

/**
 * Go-live checks, 4 Dec (item 3): the pricing section's trial line follows the
 * switch. On: "14-day free trial. No card needed to start." everywhere. Off:
 * each spot keeps the words it had. feat-048: with a campaign's percent, the
 * line carries on with "Add one during your trial to get 20% off."
 */
export type TrialLineSpot = "card" | "breakdown" | "shared";
export function trialLine(days: number, cardSkip: boolean, spot: TrialLineSpot, percentOff: number | null = null): string {
  if (cardSkip) return `${days}-day free trial. ${noCardOfferLine(true, percentOff) ?? "No card needed to start."}`;
  if (spot === "card") return `${days}-day free trial · card required, cancel anytime`;
  if (spot === "breakdown") return `${days}-day free trial, card required`;
  return `${days}-day free trial on every plan. Card required, cancel anytime.`;
}
