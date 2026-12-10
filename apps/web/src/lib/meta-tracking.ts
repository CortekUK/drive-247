/**
 * Meta (Facebook ads) tracking, browser side.
 *
 * Two jobs:
 *   1. Remember which ad a visitor came from. An ad link carries `?fbclid=...`;
 *      it is on the first page only, and signup happens pages later (after a
 *      Google sign-in or a Stripe redirect, both of which drop the query string).
 *   2. Send `CompleteRegistration` once an account exists, and `StartTrial`
 *      once its trial has started (with a card or with "Skip for now").
 *
 * The server sends the same two events through the Conversions API
 * (supabase/functions/_shared/meta-conversions.ts) under the same id, so Meta
 * counts one signup. The pixel itself is loaded in app/layout.tsx.
 *
 * Every function here is browser-only and never throws: tracking must not be
 * able to break the page or the signup.
 */

import { isTagDebug } from "@/lib/google-ads";
import { privacyState } from "@/lib/privacy-choices";

export const META_PIXEL_ID = "2196369497442053";

/** Our own copy of the ad click id, in Meta's `_fbc` format. */
const CLICK_COOKIE = "d247_fbc";
const CLICK_COOKIE_DAYS = 90;
/** feat-021: the ad's utm_* values, kept like the click id so a StartTrial sent days later is tied to the ad. */
const UTM_COOKIE = "d247_utm";
const UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"] as const;
/** Named for the first event it guarded; it now guards every event id. */
const SENT_KEY_PREFIX = "d247_start_trial_sent:";

type Fbq = (...args: unknown[]) => void;

function fbq(): Fbq | null {
  if (typeof window === "undefined") return null;
  const fn = (window as unknown as { fbq?: Fbq }).fbq;
  return typeof fn === "function" ? fn : null;
}

function readCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const hit = document.cookie.split("; ").find(c => c.startsWith(`${name}=`));
  if (!hit) return null;
  try {
    return decodeURIComponent(hit.slice(name.length + 1)) || null;
  } catch {
    return null;
  }
}

/**
 * Call on every page load. When the address carries an ad click id, keep it for
 * 90 days as `fb.1.<landing time in ms>.<fbclid>`, which is the form Meta expects.
 * A newer click replaces an older one.
 */
export function captureAdClick(): void {
  captureUtm();
  try {
    // Opted out of ad sharing, or a UK/EU visitor who has not accepted: no ad click id is kept.
    if (!privacyState().ads) return;
    const fbclid = new URLSearchParams(window.location.search).get("fbclid");
    if (!fbclid || fbclid.length > 400 || !/^[\w.-]+$/.test(fbclid)) return;
    const current = readCookie(CLICK_COOKIE);
    if (current?.endsWith(`.${fbclid}`)) return;
    const secure = window.location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${CLICK_COOKIE}=${encodeURIComponent(`fb.1.${Date.now()}.${fbclid}`)}; Max-Age=${CLICK_COOKIE_DAYS * 24 * 60 * 60}; Path=/; SameSite=Lax${secure}`;
  } catch {
    /* cookies blocked: the signup simply goes uncredited */
  }
}

/**
 * feat-021: when the address carries utm_* values, keep them for 90 days (a
 * newer ad replaces an older one). Short values only; nothing else is kept.
 */
function captureUtm(): void {
  try {
    const params = new URLSearchParams(window.location.search);
    const utm: Record<string, string> = {};
    for (const k of UTM_KEYS) {
      const v = params.get(k);
      if (v && v.length <= 200) utm[k] = v;
    }
    if (!Object.keys(utm).length) return;
    const secure = window.location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${UTM_COOKIE}=${encodeURIComponent(JSON.stringify(utm))}; Max-Age=${CLICK_COOKIE_DAYS * 24 * 60 * 60}; Path=/; SameSite=Lax${secure}`;
  } catch {
    /* cookies blocked */
  }
}

/**
 * Keep utm_* values brought back by a resumed signup (Neema, 6 Dec): the ad
 * visit happened in the Facebook app's browser, the account is made in Safari.
 */
export function rememberUtm(raw: unknown): void {
  try {
    if (!raw || typeof raw !== "object") return;
    const utm: Record<string, string> = {};
    for (const k of UTM_KEYS) {
      const v = (raw as Record<string, unknown>)[k];
      if (typeof v === "string" && v && v.length <= 200) utm[k] = v;
    }
    if (!Object.keys(utm).length || readUtm()) return;
    const secure = window.location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${UTM_COOKIE}=${encodeURIComponent(JSON.stringify(utm))}; Max-Age=${CLICK_COOKIE_DAYS * 24 * 60 * 60}; Path=/; SameSite=Lax${secure}`;
  } catch {
    /* cookies blocked */
  }
}

/** The kept utm_* values, if any. */
export function readUtm(): Record<string, string> | undefined {
  try {
    const raw = readCookie(UTM_COOKIE);
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const out: Record<string, string> = {};
    for (const k of UTM_KEYS) if (typeof parsed[k] === "string") out[k] = parsed[k] as string;
    return Object.keys(out).length ? out : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Go-live checks item 6: the ad click id itself, from the kept click
 * (`fb.1.<time>.<fbclid>`), for the skip event. Undefined when there is none.
 */
export function readFbclid(): string | undefined {
  try {
    if (!privacyState().ads) return undefined;
    const kept = readCookie(CLICK_COOKIE);
    const m = kept ? /^fb\.1\.\d+\.([\w.-]+)$/.exec(kept) : null;
    return m ? m[1] : undefined;
  } catch {
    return undefined;
  }
}

/** What the signup sends to the server so its event can be tied to the ad click. */
export interface MetaBrowserSignals {
  fbp?: string;
  fbc?: string;
  sourceUrl?: string;
  /** feat-021: the ad's utm_* values. */
  utm?: Record<string, string>;
  /**
   * The visitor opted out of ad sharing (Do Not Sell / Global Privacy Control), or is a UK/EU
   * visitor who has not accepted cookies (lib/privacy-choices.ts). The server then sends nothing
   * about this signup to Meta or Google (supabase/functions/_shared/ad-opt-out.ts).
   */
  adOptOut?: boolean;
  /** Google Tag Assistant is connected (lib/google-ads.ts): a team test of "Trial started". */
  tagDebug?: boolean;
}

/** Meta's own cookies, with our saved click id as the fallback for `_fbc`. */
export function readMetaSignals(): MetaBrowserSignals {
  try {
    const signals: MetaBrowserSignals = {};
    if (!privacyState().ads) {
      signals.adOptOut = true;
      signals.sourceUrl = `${window.location.origin}${window.location.pathname}`;
      const utm = readUtm();
      if (utm) signals.utm = utm;
      return signals;
    }
    if (isTagDebug()) signals.tagDebug = true;
    const fbp = readCookie("_fbp");
    if (fbp) signals.fbp = fbp;
    const fbc = readCookie("_fbc") ?? readCookie(CLICK_COOKIE);
    if (fbc) signals.fbc = fbc;
    signals.sourceUrl = `${window.location.origin}${window.location.pathname}`;
    const utm = readUtm();
    if (utm) signals.utm = utm;
    return signals;
  } catch {
    // Unreadable: send nothing to the ad platforms rather than guess.
    return { adOptOut: true };
  }
}

/** One pixel event, once per event id on this browser, with the account handed over for matching. */
function sendOnce(
  eventName: string,
  input: { eventId: string; userId: string; email: string },
  params?: Record<string, unknown>,
  custom = false,
): void {
  try {
    const send = fbq();
    if (!send) return;
    const sentKey = `${SENT_KEY_PREFIX}${input.eventId}`;
    try {
      if (window.localStorage.getItem(sentKey)) return;
      window.localStorage.setItem(sentKey, "1");
    } catch {
      /* storage blocked: Meta still deduplicates on the event id */
    }
    const email = input.email.trim().toLowerCase();
    // Neema's 10 Dec brief, item 3: team and QA signups never reach the dataset.
    if (isTeamTestEmail(email)) return;
    send("init", META_PIXEL_ID, { ...(email ? { em: email } : {}), external_id: input.userId });
    send(custom ? "trackCustom" : "track", eventName, params ?? {}, { eventID: input.eventId });
  } catch {
    /* never let tracking break the signup */
  }
}

/**
 * Send `StartTrial` from the browser, once per account on this browser.
 *
 * `eventId` must be the id the server used. The email and user id are handed to
 * the pixel for matching; it hashes them itself before anything leaves the page.
 */
export function trackStartTrial(
  input: { eventId: string; userId: string; email: string },
  trial?: MetaTrialDetails | null,
): void {
  sendOnce("StartTrial", input, trialParams(trial));
}

/** What the server says about the trial (signup-provision's `metaTrial`). */
export interface MetaTrialDetails {
  cardOnFile?: boolean;
  plan?: string | null;
  promo?: string | null;
}

/**
 * Neema's 10 Dec brief: StartTrial's custom_data, the same as the server's copy
 * (supabase/functions/_shared/meta-conversions.ts `trialData`).
 */
export function trialParams(trial?: MetaTrialDetails | null): Record<string, unknown> {
  const plan = typeof trial?.plan === "string" && trial.plan.trim().length <= 60 ? trial.plan.trim().replace(/_\d+$/, "") : "";
  const promo = typeof trial?.promo === "string" && trial.promo.trim().length <= 60 ? trial.promo.trim().toUpperCase() : "";
  return {
    currency: "USD",
    value: 0,
    ...(typeof trial?.cardOnFile === "boolean" ? { card_on_file: trial.cardOnFile } : {}),
    ...(plan ? { plan } : {}),
    ...(promo ? { promo } : {}),
  };
}

/**
 * Team and QA signups (Neema's 10 Dec brief, item 3). The same rule as the
 * server's `isTeamTestEmail` in supabase/functions/_shared/meta-conversions.ts.
 */
const TEAM_DOMAINS = new Set(["drive-247.com", "cortek.uk", "cortek.io", "example.com", "yourcompany.com"]);
const QA_ALIAS = /\+(qa|prod|meta|test|staging|stage|dev|demo|gamma)[a-z0-9._-]*@/i;
export function isTeamTestEmail(email: string | null | undefined): boolean {
  const e = String(email ?? "").trim().toLowerCase();
  const at = e.lastIndexOf("@");
  if (at < 1) return false;
  return TEAM_DOMAINS.has(e.slice(at + 1)) || QA_ALIAS.test(e);
}

/**
 * Send `CompleteRegistration` once an account exists with a confirmed email:
 * the step before the card. More people reach it than start a trial, so Meta
 * has more to learn from while trial numbers are low. The server sends its own
 * copy under the same id (`<account id>_signup`), so Meta counts the pair once.
 */
export function trackRegistration(input: { userId: string; email: string }): void {
  sendOnce("CompleteRegistration", { ...input, eventId: `${input.userId}_signup` });
}

