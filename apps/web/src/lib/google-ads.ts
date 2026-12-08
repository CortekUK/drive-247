/**
 * Google Ads tracking, browser side (Turo alternative page brief, Neema, 7 Dec 2026).
 *
 * The Google tag goes on the whole site, not only on /turo-alternative: the "Trial started"
 * conversion counts wherever the visitor landed. It is loaded in app/layout.tsx under the same two
 * rules as the Meta and TikTok pixels: not inside a frame, and on the live site only. Loaded on the
 * page an ad lands on, the tag keeps the ad's click id (gclid) in its own first-party cookie, which
 * is what credits a conversion sent pages later to the right ad.
 *
 * The ids come from the Google Ads account (Goals → Conversions → "Trial started" → Tag setup):
 *   NEXT_PUBLIC_GOOGLE_ADS_ID           the account's tag id, "AW-" and digits
 *   NEXT_PUBLIC_GOOGLE_ADS_TRIAL_LABEL  the "Trial started" conversion's label
 * With no id the tag is not loaded at all; with no label the tag loads and no conversion is sent.
 * Both are read at build time, so a change needs a redeploy.
 *
 * Every function here is browser-only and never throws: tracking must not be able to break the
 * page or the signup.
 */

function cleanId(value: string | undefined): string {
  const v = value?.trim() ?? "";
  return /^AW-\d{6,15}$/.test(v) ? v : "";
}

function cleanLabel(value: string | undefined): string {
  const v = value?.trim() ?? "";
  return /^[\w-]{4,64}$/.test(v) ? v : "";
}

export const GOOGLE_ADS_ID = cleanId(process.env.NEXT_PUBLIC_GOOGLE_ADS_ID);
export const GOOGLE_ADS_TRIAL_LABEL = cleanLabel(process.env.NEXT_PUBLIC_GOOGLE_ADS_TRIAL_LABEL);

const SENT_KEY_PREFIX = "d247_gads_sent:";

type Gtag = (...args: unknown[]) => void;

function gtag(): Gtag | null {
  if (typeof window === "undefined") return null;
  const fn = (window as unknown as { gtag?: Gtag }).gtag;
  return typeof fn === "function" ? fn : null;
}

/**
 * The Google tag's loader, for the head of every page (app/layout.tsx). Empty when no id is set.
 * `liveSiteCheck` is the same in-page test the pixels use (lib/analytics.ts).
 */
export function googleTagScript(liveSiteCheck: string): string {
  if (!GOOGLE_ADS_ID) return "";
  return `if(window.self===window.top&&${liveSiteCheck}){var s=document.createElement("script");s.async=true;s.src="https://www.googletagmanager.com/gtag/js?id=${GOOGLE_ADS_ID}";document.head.appendChild(s);window.dataLayer=window.dataLayer||[];window.gtag=function(){dataLayer.push(arguments);};gtag("js",new Date());gtag("config","${GOOGLE_ADS_ID}");}`;
}

/**
 * Send the "Trial started" conversion, once per trial on this browser. `eventId` is the id the
 * Meta StartTrial used (onboarding-provider.tsx, reportStartTrial), sent as the transaction id so
 * Google also counts a repeat as one conversion.
 */
export function trackGoogleTrialStarted(input: { eventId: string }): void {
  try {
    if (!GOOGLE_ADS_ID || !GOOGLE_ADS_TRIAL_LABEL) return;
    const send = gtag();
    if (!send) return;
    const sentKey = `${SENT_KEY_PREFIX}${input.eventId}`;
    try {
      if (window.localStorage.getItem(sentKey)) return;
      window.localStorage.setItem(sentKey, "1");
    } catch {
      /* storage blocked: the transaction id still stops a double count */
    }
    send("event", "conversion", {
      send_to: `${GOOGLE_ADS_ID}/${GOOGLE_ADS_TRIAL_LABEL}`,
      value: 0,
      currency: "USD",
      transaction_id: input.eventId,
    });
  } catch {
    /* never let tracking break the signup */
  }
}
