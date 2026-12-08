/**
 * Where a signup came from, beyond the utm_* tags (Turo alternative page brief, Neema, 7 Dec 2026).
 *
 *   src    Our own page tag. Every button on /turo-alternative carries `src=turo-alt`, so signups
 *          from that page can be told apart in PostHog and on the signup lead.
 *   gclid  The click id Google Ads adds to an ad's address. Kept so the signup can be tied back to
 *          the ad. (The Google tag keeps its own copy too, in its `_gcl_aw` cookie.)
 *
 * Both are kept for 90 days in one cookie, like the Meta click id and the utm_* tags
 * (lib/meta-tracking.ts), because signup happens pages later, after a Google sign-in or a Stripe
 * redirect has dropped the query string. Unlike the utm_* cookie this one MERGES: the Turo page's
 * buttons add `src` without utm tags, and that must not wipe the ad's gclid.
 *
 * Browser-only, and never throws: tracking must not be able to break the page or the signup.
 */

const SOURCE_COOKIE = "d247_src";
const SOURCE_COOKIE_DAYS = 90;

/** The tag the Turo alternative page puts on every button. */
export const TURO_ALT_SRC = "turo-alt";

export interface SignupSource {
  src?: string;
  gclid?: string;
}

/** A page tag: short, lowercase letters, digits and dashes. */
function cleanSrc(value: string | null | undefined): string | undefined {
  const v = value?.trim().toLowerCase();
  return v && /^[a-z0-9-]{1,40}$/.test(v) ? v : undefined;
}

/** A Google click id: letters, digits, `-` and `_`, as Google issues them. */
function cleanGclid(value: string | null | undefined): string | undefined {
  const v = value?.trim();
  return v && /^[\w-]{10,200}$/.test(v) ? v : undefined;
}

function readCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const hit = document.cookie.split("; ").find((c) => c.startsWith(`${name}=`));
  if (!hit) return null;
  try {
    return decodeURIComponent(hit.slice(name.length + 1)) || null;
  } catch {
    return null;
  }
}

/** The kept `src` and `gclid`, if any. */
export function readSignupSource(): SignupSource {
  try {
    const raw = readCookie(SOURCE_COOKIE);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const src = cleanSrc(typeof parsed.src === "string" ? parsed.src : null);
    const gclid = cleanGclid(typeof parsed.gclid === "string" ? parsed.gclid : null);
    return { ...(src ? { src } : {}), ...(gclid ? { gclid } : {}) };
  } catch {
    return {};
  }
}

/** Keep `next` on top of what is already kept (a newer value replaces an older one). */
function remember(next: SignupSource): void {
  if (!next.src && !next.gclid) return;
  const merged = { ...readSignupSource(), ...next };
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${SOURCE_COOKIE}=${encodeURIComponent(JSON.stringify(merged))}; Max-Age=${
    SOURCE_COOKIE_DAYS * 24 * 60 * 60
  }; Path=/; SameSite=Lax${secure}`;
}

/** Every event PostHog records from now on carries the page tag. */
function tagPostHog(src: string): void {
  const ph = (window as unknown as { posthog?: { register?: (p: Record<string, unknown>) => void } }).posthog;
  ph?.register?.({ signup_src: src });
}

/**
 * Call on every page load (components/shared/ad-click-capture.tsx). Keeps `src` and `gclid` when
 * the address carries them, and tags PostHog with the kept `src`.
 */
export function captureSignupSource(): void {
  try {
    const params = new URLSearchParams(window.location.search);
    remember({ src: cleanSrc(params.get("src")), gclid: cleanGclid(params.get("gclid")) });
    const { src } = readSignupSource();
    if (src) tagPostHog(src);
  } catch {
    /* cookies blocked: the signup simply goes untagged */
  }
}

/**
 * For a page that is itself the source (the Turo alternative page): keep its tag as if the visitor
 * had arrived with `?src=`, so a signup started from any of its buttons is credited to it.
 */
export function rememberSignupSource(src: string): void {
  try {
    const clean = cleanSrc(src);
    if (!clean) return;
    remember({ src: clean });
    tagPostHog(clean);
  } catch {
    /* cookies blocked */
  }
}
