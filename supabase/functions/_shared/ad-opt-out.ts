// Ad-sharing opt-out, server side (Ghulam, 11 Dec 2026; privacy policy section 8).
//
// The privacy policy says: opt out with the "Do Not Sell or Share My Personal
// Information" link, or with Global Privacy Control, "We honor both". UK/EU
// visitors are also asked for consent first (section 5). The site's side is
// apps/web/src/lib/privacy-choices.ts: an opted-out visitor, or a UK/EU one
// who has not accepted, gets no Meta/TikTok/Google tags, and every signup
// request carries `tracking.adOptOut: true`.
//
// Here, the same promise for what our server sends: nothing about that person
// goes to Meta (Conversions API) or to Google Ads ("Became paying"). Two
// signals, either is enough:
//   - `adOptOut: true` in the signals the signup page sent (kept on the signup
//     record for a card added later, and as `d247_ad_opt_out` on the Stripe
//     subscription for the first payment);
//   - the browser's own `Sec-GPC: 1` header on the request being handled.

/** Stripe subscription metadata key: set at signup for an opted-out person. */
export const STRIPE_AD_OPT_OUT_KEY = "d247_ad_opt_out";

/** Did this person opt out of ad sharing? Never throws. */
export function adOptedOut(signals: unknown, req?: Request | null): boolean {
  try {
    if (signals && typeof signals === "object" && (signals as { adOptOut?: unknown }).adOptOut === true) {
      return true;
    }
    return req?.headers.get("sec-gpc")?.trim() === "1";
  } catch {
    return false;
  }
}

/** The signals to keep on the signup record, with the opt-out made explicit. */
export function withAdOptOut<T extends object>(signals: T | null | undefined, req?: Request | null): (T & { adOptOut?: boolean }) | null {
  const optedOut = adOptedOut(signals, req);
  if (!signals && !optedOut) return null;
  return { ...((signals ?? {}) as T), ...(optedOut ? { adOptOut: true } : {}) };
}
