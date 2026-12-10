/**
 * Google Ads tracking, browser side (Turo alternative page brief, Neema, 7 Dec 2026).
 *
 * The Google tag goes on the whole site, not only on /turo-alternative: the "Trial started"
 * conversion counts wherever the visitor landed. It is loaded in app/layout.tsx under the same two
 * rules as the Meta and TikTok pixels: not inside a frame, and on the live site only. Loaded on the
 * page an ad lands on, the tag keeps the ad's click id (gclid) in its own first-party cookie, which
 * is what credits a conversion sent pages later to the right ad.
 *
 * The ids come from the Google Ads account (Goals → Conversions → <action> → Tag setup):
 *   NEXT_PUBLIC_GOOGLE_ADS_ID            the account's tag id, "AW-" and digits
 *   NEXT_PUBLIC_GOOGLE_ADS_TRIAL_LABEL   "Trial started": PRIMARY, the one bidding optimizes for
 *   NEXT_PUBLIC_GOOGLE_ADS_SIGNUP_LABEL  "Signup started": SECONDARY, for diagnosis only (set it
 *                                        as a secondary action in Google Ads so it never bids)
 * The tag itself is the Google tag container (GOOGLE_TAG_CONTAINER_ID below, always on). With no
 * AW- id or no label the tag still loads and that conversion is not
 * sent. All read at build time, so a change needs a redeploy.
 *
 * Enhanced conversions (Google Ads and SEO list, item 4, Dec 8 2026): each conversion first hands
 * the tag the signup's email, SHA-256 hashed here, so nothing readable leaves the page. Turn on
 * "Enhanced conversions for web" (Google tag, gtag.js) on both actions in Google Ads to use it.
 * "Became paying" is uploaded from the server when Stripe moves the trial to paid
 * (supabase/functions/_shared/google-ads-conversions.ts).
 *
 * Every function here is browser-only and never throws: tracking must not be able to break the
 * page or the signup.
 */

function cleanId(value: string | undefined): string {
  const v = value?.trim() ?? "";
  return /^AW-\d{6,15}$/.test(v) ? v : "";
}

function cleanContainerId(value: string | undefined): string {
  const v = value?.trim().toUpperCase() ?? "";
  return /^GTM-[A-Z0-9]{4,12}$/.test(v) ? v : "";
}

function cleanLabel(value: string | undefined): string {
  const v = value?.trim() ?? "";
  return /^[\w-]{4,64}$/.test(v) ? v : "";
}

/**
 * The Google tag container Google Ads made for drive-247.com (Neema, 11 Dec 2026): "Install
 * manually" in the account, container GTM-P9GK2HJK, "All tags". It is a public id (it is in every
 * page's source), so it is the default here; NEXT_PUBLIC_GOOGLE_TAG_ID overrides it. This is the one
 * Google tag on the site: with the container loaded, the AW- id below is only used to address
 * conversions (`send_to`), never loaded as a second tag.
 */
export const GOOGLE_TAG_CONTAINER_ID = cleanContainerId(process.env.NEXT_PUBLIC_GOOGLE_TAG_ID) || "GTM-P9GK2HJK";

export const GOOGLE_ADS_ID = cleanId(process.env.NEXT_PUBLIC_GOOGLE_ADS_ID);
export const GOOGLE_ADS_TRIAL_LABEL = cleanLabel(process.env.NEXT_PUBLIC_GOOGLE_ADS_TRIAL_LABEL);
export const GOOGLE_ADS_SIGNUP_LABEL = cleanLabel(process.env.NEXT_PUBLIC_GOOGLE_ADS_SIGNUP_LABEL);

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
 *
 * With the container (the normal case) this is Google's own snippet: gtm.js for the container,
 * then the gtag queue and gtag("js"). The AW- id, once set, is configured on that same queue so
 * conversions can be addressed to it; no second script is loaded. Without a container it falls
 * back to the plain gtag.js loader for the AW- id.
 */
export function googleTagScript(
  liveSiteCheck: string,
  ids: { container?: string; adsId?: string } = { container: GOOGLE_TAG_CONTAINER_ID, adsId: GOOGLE_ADS_ID },
): string {
  const container = cleanContainerId(ids.container);
  const adsId = cleanId(ids.adsId);
  const src = container
    ? `https://www.googletagmanager.com/gtm.js?id=${container}`
    : adsId
      ? `https://www.googletagmanager.com/gtag/js?id=${adsId}`
      : "";
  if (!src) return "";
  const config = adsId ? `gtag("config","${adsId}",{allow_enhanced_conversions:true});` : "";
  return `if(window.self===window.top&&${liveSiteCheck}){var s=document.createElement("script");s.async=true;s.src="${src}";document.head.appendChild(s);window.dataLayer=window.dataLayer||[];window.gtag=function(){dataLayer.push(arguments);};gtag("js",new Date());${config}}`;
}

async function sha256(value: string): Promise<string | null> {
  try {
    const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
    return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
  } catch {
    return null;
  }
}

/**
 * One conversion, once per id on this browser, with the hashed email set first for enhanced
 * conversions. `transaction_id` also makes Google count a repeat as one.
 */
function sendConversion(label: string, eventId: string, email: string | undefined): void {
  try {
    if (!GOOGLE_ADS_ID || !label) return;
    const send = gtag();
    if (!send) return;
    const sentKey = `${SENT_KEY_PREFIX}${eventId}`;
    try {
      if (window.localStorage.getItem(sentKey)) return;
      window.localStorage.setItem(sentKey, "1");
    } catch {
      /* storage blocked: the transaction id still stops a double count */
    }
    const normalized = email?.trim().toLowerCase() ?? "";
    void (normalized ? sha256(normalized) : Promise.resolve(null))
      .then((hash) => {
        if (hash) send("set", "user_data", { sha256_email_address: hash });
        send("event", "conversion", {
          send_to: `${GOOGLE_ADS_ID}/${label}`,
          value: 0,
          currency: "USD",
          transaction_id: eventId,
        });
      })
      .catch(() => {
        /* never let tracking break the signup */
      });
  } catch {
    /* never let tracking break the signup */
  }
}

/**
 * "Trial started" (PRIMARY), card or "Skip for now". `eventId` is the id the Meta StartTrial used
 * (onboarding-provider.tsx, reportStartTrial).
 */
export function trackGoogleTrialStarted(input: { eventId: string; email?: string }): void {
  sendConversion(GOOGLE_ADS_TRIAL_LABEL, input.eventId, input.email);
}

/** "Signup started" (SECONDARY, diagnosis only): the account exists, before the business details. */
export function trackGoogleSignupStarted(input: { userId: string; email?: string }): void {
  sendConversion(GOOGLE_ADS_SIGNUP_LABEL, `${input.userId}_signup_started`, input.email);
}
