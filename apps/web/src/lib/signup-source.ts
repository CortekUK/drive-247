/**
 * Where a signup came from, beyond the utm_* tags (Turo alternative page brief, Neema, 7 Dec 2026;
 * Google Ads and SEO list, items 4, 5 and 7, Dec 8 2026).
 *
 *   src      Our own page tag. Every button on /turo-alternative carries `src=turo-alt`, so signups
 *            from that page can be told apart in PostHog and on the signup lead.
 *   gclid    The click id Google Ads adds to an ad's address. Kept so the signup can be tied back
 *   gbraid   to the ad, and so "became paying" can be uploaded to Google against it (item 4).
 *   wbraid   gbraid / wbraid replace gclid on clicks from iPhones (app and web-to-app).
 *   channel  The first channel that brought this browser: google, meta, tiktok, organic, referral
 *            or direct (item 5: the PostHog funnel by source; item 7: Bryan's daily report).
 *
 * All kept for 90 days in one cookie, like the Meta click id and the utm_* tags
 * (lib/meta-tracking.ts), because signup happens pages later, after a Google sign-in or a Stripe
 * redirect has dropped the query string. Unlike the utm_* cookie this one MERGES: the Turo page's
 * buttons add `src` without utm tags, and that must not wipe the ad's gclid.
 *
 * Browser-only, and never throws: tracking must not be able to break the page or the signup.
 */

import { privacyState } from "@/lib/privacy-choices";

const SOURCE_COOKIE = "d247_src";
const SOURCE_COOKIE_DAYS = 90;

/** The tag the Turo alternative page puts on every button. */
export const TURO_ALT_SRC = "turo-alt";

export const CHANNELS = ["google", "meta", "tiktok", "organic", "referral", "direct"] as const;
export type Channel = (typeof CHANNELS)[number];

export interface SignupSource {
  src?: string;
  gclid?: string;
  gbraid?: string;
  wbraid?: string;
  channel?: Channel;
}

/** A page tag: short, lowercase letters, digits and dashes. */
function cleanSrc(value: string | null | undefined): string | undefined {
  const v = value?.trim().toLowerCase();
  return v && /^[a-z0-9-]{1,40}$/.test(v) ? v : undefined;
}

/** A Google click id (gclid, gbraid, wbraid): letters, digits, `-` and `_`, as Google issues them. */
function cleanClickId(value: string | null | undefined): string | undefined {
  const v = value?.trim();
  return v && /^[\w-]{10,200}$/.test(v) ? v : undefined;
}

function cleanChannel(value: unknown): Channel | undefined {
  return typeof value === "string" && (CHANNELS as readonly string[]).includes(value) ? (value as Channel) : undefined;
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

/** The kept tags, if any. */
export function readSignupSource(): SignupSource {
  try {
    const raw = readCookie(SOURCE_COOKIE);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const out: SignupSource = {};
    const src = cleanSrc(typeof parsed.src === "string" ? parsed.src : null);
    if (src) out.src = src;
    // The ad click ids only while ad sharing is allowed (lib/privacy-choices.ts): an opt-out, or a
    // UK/EU visitor without consent, keeps the page tag and the channel but no Google click id.
    const clickIds = privacyState().ads;
    for (const key of clickIds ? (["gclid", "gbraid", "wbraid"] as const) : []) {
      const id = cleanClickId(typeof parsed[key] === "string" ? (parsed[key] as string) : null);
      if (id) out[key] = id;
    }
    const channel = cleanChannel(parsed.channel);
    if (channel) out.channel = channel;
    return out;
  } catch {
    return {};
  }
}

/** Keep `next` on top of what is already kept (a newer value replaces an older one). */
function remember(next: SignupSource): void {
  const clean = Object.fromEntries(Object.entries(next).filter(([, v]) => v)) as SignupSource;
  if (Object.keys(clean).length === 0) return;
  if (!privacyState().ads) {
    delete clean.gclid;
    delete clean.gbraid;
    delete clean.wbraid;
  }
  const merged = { ...readSignupSource(), ...clean };
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${SOURCE_COOKIE}=${encodeURIComponent(JSON.stringify(merged))}; Max-Age=${
    SOURCE_COOKIE_DAYS * 24 * 60 * 60
  }; Path=/; SameSite=Lax${secure}`;
}

interface PostHogLike {
  register?: (p: Record<string, unknown>) => void;
}

function posthog(): PostHogLike | undefined {
  return (window as unknown as { posthog?: PostHogLike }).posthog;
}

/** Every event PostHog records from now on carries the page tag. */
function tagPostHog(src: string): void {
  posthog()?.register?.({ signup_src: src });
}

/**
 * Every event PostHog records from now on carries the channel (item 5: landing → signup started →
 * trial → paid, broken down by `acquisition_channel`). The property names are new; no existing
 * PostHog event or property is renamed.
 */
function tagPostHogChannel(channel: Channel): void {
  posthog()?.register?.({ acquisition_channel: channel });
}

const SEARCH_ENGINES = /(^|\.)(google|bing|yahoo|duckduckgo|ecosia|baidu|yandex|brave|startpage)\./i;
const META_HOSTS = /(^|\.)(facebook|instagram|fb|messenger)\.com$|(^|\.)(l\.facebook|lm\.facebook|l\.instagram)\.com$/i;
const TIKTOK_HOSTS = /(^|\.)tiktok\.com$/i;

/**
 * This visit's channel. A paid click id or an ad's utm_source wins; then the page we came from;
 * no referrer is "direct". Pure, so Vitest runs it.
 */
export function channelOf(params: URLSearchParams, referrer: string, ownHost: string): Channel | null {
  const source = (params.get("utm_source") ?? "").trim().toLowerCase();
  const medium = (params.get("utm_medium") ?? "").trim().toLowerCase();
  if (params.get("gclid") || params.get("gbraid") || params.get("wbraid") || /^(google|adwords|gads)$/.test(source)) {
    return "google";
  }
  if (params.get("fbclid") || /^(facebook|fb|instagram|ig|meta)$/.test(source)) return "meta";
  if (params.get("ttclid") || /^(tiktok|tt)$/.test(source)) return "tiktok";
  if (source || /^(cpc|ppc|paid|paidsocial|paid_social|display)$/.test(medium)) return "referral";

  let host = "";
  try {
    host = referrer ? new URL(referrer).hostname : "";
  } catch {
    host = "";
  }
  if (!host) return "direct";
  if (host === ownHost || host.endsWith(".drive-247.com") || host === "drive-247.com") return null; // our own pages
  if (SEARCH_ENGINES.test(host)) return "organic";
  if (META_HOSTS.test(host)) return "meta";
  if (TIKTOK_HOSTS.test(host)) return "tiktok";
  return "referral";
}

/**
 * Call on every page load (components/shared/ad-click-capture.tsx). Keeps `src` and the click ids
 * when the address carries them, decides the channel, and tags PostHog.
 *
 * The channel is FIRST touch: kept once, and only replaced by a later paid click (a visitor who
 * found us on Google and later clicked a Meta ad counts for the ad), so a return visit typed in
 * directly does not wipe where they came from.
 */
export function captureSignupSource(): void {
  try {
    const params = new URLSearchParams(window.location.search);
    const kept = readSignupSource();
    const now = channelOf(params, document.referrer, window.location.hostname);
    const paid = now === "google" || now === "meta" || now === "tiktok";
    remember({
      src: cleanSrc(params.get("src")),
      gclid: cleanClickId(params.get("gclid")),
      gbraid: cleanClickId(params.get("gbraid")),
      wbraid: cleanClickId(params.get("wbraid")),
      channel: now && (!kept.channel || paid) ? now : undefined,
    });
    const { src, channel } = readSignupSource();
    if (src) tagPostHog(src);
    if (channel) tagPostHogChannel(channel);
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
