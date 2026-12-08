/**
 * feat-002 · The campaign running now (Black Friday was the first), and the
 * code the leave offer gives. Nothing about any campaign is written here any
 * more: Ghulam creates them in super admin (Promo codes → Campaigns), and the
 * public `promo-code-lookup` function answers `current_offer`.
 *
 * The SERVER decides the code a signup gets (signup-payment-intent-v2 applies
 * the running campaign itself). The page only shows it. When a campaign ends,
 * the next answer has no campaign and the banner goes; open pages re-ask every
 * minute.
 *
 * Test clock (staging and local only, never drive-247.com): add
 * `?offer_now=2026-12-02T00:00:00Z` (or the old `?bf_now=`) to any page. It is
 * remembered for the tab and sent to the function, which honours it only on
 * the staging project.
 */
import type { PromoOffer } from "@/lib/promo-offer";

export interface CurrentCampaign {
  code: string;
  name: string;
  bannerText: string;
  headline: string;
  finePrint: string;
  startsAt: string;
  endsAt: string;
  offer: PromoOffer | null;
}

export interface CurrentOffer {
  campaign: CurrentCampaign | null;
  /** The code the leave offer gives (super admin, or the campaign's), when usable. */
  leaveOfferCode: string | null;
  leaveOffer?: PromoOffer | null;
  /** feat-005 F8: days a referral link is remembered (super admin setting); null = unknown. */
  linkCookieDays?: number | null;
}

/** What the card step's code carries while a campaign is the reason for it. */
export interface CampaignWords {
  name: string;
  headline: string;
  finePrint: string;
  bannerText: string;
  endsAt: string;
}

export const NO_OFFER: CurrentOffer = { campaign: null, leaveOfferCode: null };
export const OFFER_NOW_PARAMS = ["offer_now", "bf_now"] as const;
const OFFER_NOW_STORAGE_KEY = "d247.offerNow";

/** drive-247.com itself never honours the test clock. */
export function isProductionHost(host: string | null | undefined): boolean {
  const h = (host ?? "").toLowerCase().split(":")[0];
  return h === "drive-247.com" || h === "www.drive-247.com";
}

/** A test-clock value as an ISO string, or null. */
export function parseOfferNow(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const t = Date.parse(value.trim());
  return Number.isFinite(t) ? new Date(t).toISOString() : null;
}

/**
 * Where the functions are. Development builds only: NEXT_PUBLIC_SIGNUP_FUNCTIONS_URL
 * points at a local runner serving this checkout's functions against staging.
 * Production builds always use the project's own functions.
 */
export function functionsBase(): string | null {
  const local = process.env.NODE_ENV === "development" ? process.env.NEXT_PUBLIC_SIGNUP_FUNCTIONS_URL : "";
  if (local) return local.replace(/\/+$/, "");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  return url ? `${url}/functions/v1` : null;
}

/** Ask the function. Never throws: no answer is "no campaign". */
export async function fetchCurrentOffer(nowIso: string | null, extraHeaders: Record<string, string> = {}): Promise<CurrentOffer> {
  const base = functionsBase();
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!base || !anon) return NO_OFFER;
  try {
    const res = await fetch(`${base}/promo-code-lookup`, {
      method: "POST",
      headers: { apikey: anon, Authorization: `Bearer ${anon}`, "Content-Type": "application/json", ...extraHeaders },
      body: JSON.stringify({ action: "current_offer", ...(nowIso ? { now: nowIso } : {}) }),
      cache: "no-store",
    });
    if (!res.ok) return NO_OFFER;
    const body = (await res.json()) as Partial<CurrentOffer>;
    return { campaign: body.campaign ?? null, leaveOfferCode: body.leaveOfferCode ?? null, leaveOffer: body.leaveOffer ?? null, linkCookieDays: body.linkCookieDays ?? null };
  } catch {
    return NO_OFFER;
  }
}

/** Browser only: the tab's test clock, if it carries one. */
export function offerNowInBrowser(): string | null {
  if (typeof window === "undefined" || isProductionHost(window.location.hostname)) return null;
  try {
    const params = new URLSearchParams(window.location.search);
    for (const p of OFFER_NOW_PARAMS) {
      const fromUrl = parseOfferNow(params.get(p));
      if (fromUrl) {
        window.sessionStorage.setItem(OFFER_NOW_STORAGE_KEY, fromUrl);
        return fromUrl;
      }
    }
    return parseOfferNow(window.sessionStorage.getItem(OFFER_NOW_STORAGE_KEY));
  } catch {
    return null;
  }
}

let cached: { at: number; value: CurrentOffer } | null = null;
let inflight: Promise<CurrentOffer> | null = null;

/** Browser only: the current offer, re-asked at most once a minute. */
export function currentOfferInBrowser(maxAgeMs = 60_000): Promise<CurrentOffer> {
  if (cached && Date.now() - cached.at < maxAgeMs) return Promise.resolve(cached.value);
  if (!inflight) {
    inflight = fetchCurrentOffer(offerNowInBrowser()).then((value) => {
      cached = { at: Date.now(), value };
      inflight = null;
      return value;
    });
  }
  return inflight;
}

/** Synchronous peek at the last answer (null before the first one arrives). */
export function lastKnownOffer(): CurrentOffer | null {
  return cached?.value ?? null;
}

/**
 * feat-019 · The leave popup's words for the running campaign, from what super
 * admin saved (Black Friday's words used to be written into the popup). Pure,
 * so Vitest runs it.
 *
 *   name "New Year 2026", 20% repeating 3 months, ends 2027-01-01T04:59:59Z
 *   -> { label: "New Year", terms: "20% off your first 3 months", until: "Thu, Dec 31" }
 *
 * US dates ("Dec 31", Google Ads and SEO list item 6), like the rest of the site.
 */
export function campaignPopupWords(campaign: Pick<CurrentCampaign, "name" | "endsAt" | "offer">): {
  label: string;
  terms: string;
  until: string | null;
} {
  const label = campaign.name.replace(/\s*\b(19|20)\d{2}\b\s*$/, "").trim() || campaign.name.trim();
  const o = campaign.offer;
  let terms = "your offer";
  if (o) {
    const off = o.discountType === "percent" ? `${o.discountValue}% off` : `$${o.discountValue} off`;
    const months = o.duration === "repeating" ? Math.max(1, o.durationMonths ?? 1) : 1;
    terms =
      o.duration === "forever"
        ? `${off} every month`
        : months === 1
          ? `${off} your first month`
          : `${off} your first ${months} months`;
  }
  // The end is exclusive (11:59:59pm ET is the last moment), so the day shown is
  // the one a second before it, in Eastern time, where the ads say it ends.
  const endMs = Date.parse(campaign.endsAt);
  let until: string | null = null;
  if (Number.isFinite(endMs)) {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "America/New_York",
      weekday: "short",
      day: "numeric",
      month: "short",
    }).formatToParts(new Date(endMs - 1000));
    const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
    until = `${get("weekday")}, ${get("month")} ${get("day")}`;
  }
  return { label, terms, until };
}

/**
 * The plan cards' small print while a campaign runs (Neema, 2 Dec 2026: the
 * cards must say "new accounts only" and the end time in ET). Pure.
 *
 *   ends 2027-01-01T04:59:59Z -> "New accounts only. Ends Dec 31, 11:59pm ET."
 */
export function campaignCardSmallPrint(endsAt: string | null | undefined): string {
  const endMs = Date.parse(endsAt ?? "");
  if (!Number.isFinite(endMs)) return "New accounts only.";
  // The last moment of the offer, in Eastern time, where the ads say it ends.
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).formatToParts(new Date(endMs - 1000));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  const time = `${get("hour")}:${get("minute")}${get("dayPeriod").toLowerCase()}`;
  return `New accounts only. Ends ${get("month")} ${get("day")}, ${time} ET.`;
}
