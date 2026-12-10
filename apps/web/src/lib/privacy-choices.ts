/**
 * Privacy choices on drive-247.com (Ghulam, 11 Dec 2026: the gaps between the new privacy policy and
 * the site). The policy promises two things this file makes true:
 *
 * 1. "Do Not Sell or Share My Personal Information" (policy section 8, for everyone, aimed at the US
 *    state laws): the footer link opens /do-not-sell, where a visitor opts out of sharing for
 *    advertising. Global Privacy Control (the browser's own opt-out signal) counts the same, and
 *    cannot be overridden from the page. Opted out means: the Meta, TikTok and Google tags are not
 *    loaded, and the signup tells our server, which then sends nothing about this person to Meta or
 *    Google either (supabase/functions/_shared/ad-opt-out.ts).
 *
 * 2. Consent first for UK and EU visitors (policy section 5): no analytics (PostHog) and no
 *    advertising tags until the visitor clicks Accept on the cookie banner. Reject, or no answer,
 *    keeps them off, and the signup is treated as opted out of ad sharing.
 *
 * Where a visitor is: the `d247_cc` cookie, set by src/proxy.ts from Vercel's country header. Without
 * it (a local dev server) the browser's time zone decides: any Europe/* zone counts as UK/EU, so the
 * mistake, when there is one, is asking a European who did not need asking.
 *
 * Everything that loads a tag goes through one gate, `window.__d247Privacy`, written into the head of
 * every page before the tags (app/layout.tsx). A tag registers its loader with `add("ads" | "analytics",
 * fn)`; the gate runs it now if allowed, or later when the visitor accepts, never twice.
 *
 * Browser-only helpers below never throw.
 */

export const CONSENT_COOKIE = "d247_consent"; // "granted" | "denied", UK/EU visitors only
export const AD_OPT_OUT_COOKIE = "d247_ad_optout"; // "1" when opted out on /do-not-sell
export const COUNTRY_COOKIE = "d247_cc"; // two-letter country, from src/proxy.ts

/** How long a choice is kept: consent 6 months (then we ask again), an opt-out 2 years. */
export const CONSENT_DAYS = 182;
export const AD_OPT_OUT_DAYS = 730;

/** UK, the EU, the rest of the EEA, and Switzerland: the visitors asked before any tracking. */
export const CONSENT_COUNTRIES = [
  "GB", "AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR", "HU", "IE", "IT", "LV",
  "LT", "LU", "MT", "NL", "PL", "PT", "RO", "SK", "SI", "ES", "SE", "IS", "LI", "NO", "CH", "GG", "JE",
  "IM", "GI",
] as const;

/** The event the footer's "Cookie settings" link sends to open the banner again. */
export const OPEN_COOKIE_SETTINGS_EVENT = "d247:cookie-settings";
/** The event the gate sends whenever a choice changes, so open screens can re-read it. */
export const PRIVACY_CHANGED_EVENT = "d247:privacy-changed";

export interface PrivacyState {
  /** A UK/EU visitor: asked before analytics and advertising. */
  consentRegion: boolean;
  /** Their answer, or null when they have not answered yet. */
  consent: "granted" | "denied" | null;
  /** The browser sends Global Privacy Control. */
  gpc: boolean;
  /** Opted out of ad sharing: GPC, or the /do-not-sell choice. */
  adOptOut: boolean;
  /** PostHog may load. */
  analytics: boolean;
  /** Meta, TikTok and Google may load, and the signup may be sent to them. */
  ads: boolean;
}

/**
 * The gate, as one inline script for the head of every page. It must come before every tag's script.
 * Plain ES5 on purpose: it runs before anything else, on any browser that reaches the site.
 */
export function privacyGateScript(): string {
  const countries = JSON.stringify(CONSENT_COUNTRIES);
  return `(function(){var w=window,d=document;if(w.__d247Privacy)return;
function ck(n){var m=d.cookie.match(new RegExp("(?:^|; )"+n+"=([^;]*)"));try{return m?decodeURIComponent(m[1]):null}catch(e){return null}}
var EU=${countries};
function read(){var cc=ck("${COUNTRY_COOKIE}"),tz="";try{tz=Intl.DateTimeFormat().resolvedOptions().timeZone||""}catch(e){}
var region=cc&&/^[A-Z]{2}$/.test(cc)?EU.indexOf(cc)>=0:/^Europe\\//.test(tz);
var c=ck("${CONSENT_COOKIE}");c=c==="granted"||c==="denied"?c:null;
var gpc=!!(w.navigator&&w.navigator.globalPrivacyControl===true);
var out=gpc||ck("${AD_OPT_OUT_COOKIE}")==="1";
var ok=c==="granted"||(!region&&c!=="denied");
return{consentRegion:region,consent:c,gpc:gpc,adOptOut:out,analytics:ok,ads:ok&&!out}}
var p={state:read(),queue:[],
add:function(kind,fn){var j={kind:kind,fn:fn,done:false};p.queue.push(j);p.flush()},
flush:function(){for(var i=0;i<p.queue.length;i++){var j=p.queue[i];if(!j.done&&p.state[j.kind]){j.done=true;try{j.fn()}catch(e){}}}},
refresh:function(){p.state=read();p.flush();try{w.dispatchEvent(new Event("${PRIVACY_CHANGED_EVENT}"))}catch(e){}}};
w.__d247Privacy=p})();`;
}

/**
 * One tag's loader, registered with the gate. `body` is the tag's own code; `kind` decides which
 * choice it waits for. The frame and live-site rules stay in `body`.
 */
export function gatedScript(kind: "ads" | "analytics", body: string): string {
  return `window.__d247Privacy&&window.__d247Privacy.add(${JSON.stringify(kind)},function(){${body}});`;
}

interface Gate {
  state: PrivacyState;
  refresh: () => void;
}

function gate(): Gate | null {
  if (typeof window === "undefined") return null;
  const g = (window as unknown as { __d247Privacy?: Gate }).__d247Privacy;
  return g && typeof g.refresh === "function" ? g : null;
}

/** The visitor's choices now. Before the gate exists (tests, a server render) nothing is allowed. */
export function privacyState(): PrivacyState {
  return (
    gate()?.state ?? {
      consentRegion: false,
      consent: null,
      gpc: false,
      adOptOut: false,
      analytics: false,
      ads: false,
    }
  );
}

function writeCookie(name: string, value: string | null, days: number): void {
  try {
    const secure = window.location.protocol === "https:" ? "; Secure" : "";
    const age = value === null ? 0 : Math.round(days * 24 * 60 * 60);
    document.cookie = `${name}=${encodeURIComponent(value ?? "")}; Path=/; Max-Age=${age}; SameSite=Lax${secure}`;
  } catch {
    /* cookies blocked: the choice lasts for this page only */
  }
}

/** The cookie banner's answer (UK/EU). Accept starts the allowed tags at once, without a reload. */
export function setConsent(answer: "granted" | "denied"): void {
  writeCookie(CONSENT_COOKIE, answer, CONSENT_DAYS);
  gate()?.refresh();
}

/**
 * The /do-not-sell choice. Opting back in cannot undo Global Privacy Control, and a tag already
 * running on this page keeps running until the next page: the page says so.
 */
export function setAdOptOut(optOut: boolean): void {
  writeCookie(AD_OPT_OUT_COOKIE, optOut ? "1" : null, AD_OPT_OUT_DAYS);
  gate()?.refresh();
}

/** Ask the cookie banner to open again (the footer's "Cookie settings"). */
export function openCookieSettings(): void {
  try {
    window.dispatchEvent(new Event(OPEN_COOKIE_SETTINGS_EVENT));
  } catch {
    /* nothing to open */
  }
}
