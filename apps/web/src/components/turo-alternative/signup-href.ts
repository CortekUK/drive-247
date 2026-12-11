import { SIGNUP_START_HREF } from "@/lib/open-signup";
import { TURO_ALT_SRC } from "@/lib/signup-source";

/**
 * Where every "Start your free trial" button on /turo-alternative goes (Neema's brief, 7 Dec 2026):
 * the signup on the landing page, tagged `src=turo-alt` so these signups can be told apart.
 * Relative, so the ray and staging sites send their visitors to their own signup.
 */
export const TURO_ALT_SIGNUP_HREF = `${SIGNUP_START_HREF}&src=${TURO_ALT_SRC}`;

/**
 * The v5 page (Neema's handover, 11 Dec 2026, note 5): each button says where on the page it was,
 * `src=turo-alt-hero`, `src=turo-alt-calculator` and so on, so the signups show which button sold.
 */
export function turoAltHref(position: string): string {
  return `${SIGNUP_START_HREF}&src=${TURO_ALT_SRC}-${position}`;
}

/**
 * The ad's parameters a button passes on to the signup: Google's click ids (gclid, and gbraid /
 * wbraid from iPhone app and web-to-app clicks), Meta's click id (fbclid) and the utm_* tags.
 */
const CARRIED = [
  "gclid",
  "gbraid",
  "wbraid",
  "fbclid",
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_content",
  "utm_term",
] as const;

/** `href` with the ad parameters from `search` (this page's query string) added, when it has them. */
export function withAdParams(href: string, search: string): string {
  try {
    const from = new URLSearchParams(search);
    const url = new URL(href, "https://drive-247.invalid");
    for (const key of CARRIED) {
      const value = from.get(key);
      if (value && value.length <= 200 && !url.searchParams.has(key)) url.searchParams.set(key, value);
    }
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return href;
  }
}
