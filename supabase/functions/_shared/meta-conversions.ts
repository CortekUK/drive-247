// =============================================================================
// meta-conversions — tells Meta (Facebook ads) about a signup, from the server,
// through the Conversions API. Three events:
//   CompleteRegistration  the account exists (step 1 submitted)
//   StartTrial            a trial started: with a card, or with "Skip for now"
//                         (Neema, 6 Dec: both campaigns optimise for it).
//                         custom_data says card_on_file, plan and promo
//                         (Neema's brief, 10 Dec).
//   AddPaymentInfo        report only: a card was saved, at signup or later
//                         (event id `card_<stripe subscription id>`)
// TrialNoCard is no longer sent (10 Dec brief): card_on_file:false says it.
//
// Team and QA signups (team domains, +qa/+prod/+meta-style aliases) never reach
// the live dataset: they go to Test events when a code is set, else nowhere.
//
// The browser pixel sends the same events (apps/web/src/lib/meta-tracking.ts),
// but iPhone privacy settings and ad blockers drop a lot of browser events, so
// the server copy is the one Meta can rely on. Both carry the SAME `event_id`
// (`<account id>_signup`, `<account id>_trial`), which is how Meta counts one
// signup instead of two.
//
// Secrets (Supabase function secrets, never in the repo):
//   META_CAPI_ACCESS_TOKEN     Events Manager → dataset → Settings → Conversions API
//   META_CAPI_TEST_EVENT_CODE  optional; set ONLY while testing. Events then show
//                              under "Test events" and do not feed the campaign.
//   META_CAPI_QA_TEST_EVENT_CODE  optional; the test code for team/QA signups
//                              only, so a QA run on production can be checked
//                              under Test events while real signups stay live.
//   META_PIXEL_ID              optional override of the dataset below.
//
// Nothing here may fail a signup: every path catches and logs.
// =============================================================================

/** The "Cortek Systems" dataset — the same id the site's pixel uses. */
const DEFAULT_PIXEL_ID = "2196369497442053";
const GRAPH = "https://graph.facebook.com/v21.0";
const LOG = "[meta-conversions]";

/** What the browser hands over so Meta can tie the signup to the ad click. */
export interface MetaBrowserSignals {
  /** The `_fbp` cookie: Meta's browser id. */
  fbp?: string;
  /** The `_fbc` cookie, or one built from the landing page's `fbclid`. */
  fbc?: string;
  /** The page the signup happened on. */
  sourceUrl?: string;
  /** feat-021: the ad's utm_* values from the landing page, kept for a StartTrial sent days later. */
  utm?: Record<string, string>;
  /** Opted out of ad sharing (Do Not Sell, GPC, or UK/EU without consent): nothing is sent. */
  adOptOut?: boolean;
  /** Google Tag Assistant is connected to this browser (a team test of the Google conversion). */
  tagDebug?: boolean;
}

export interface MetaSignupInput {
  /** The new account's auth user id. */
  userId: string;
  email: string;
  fullName?: string | null;
  phone?: string | null;
  signals?: MetaBrowserSignals | null;
  /** The signup request, for the visitor's IP and browser. */
  req: Request;
}

export type StartTrialInput = MetaSignupInput;

/** One id per account, shared by the browser and the server event. Never reused. */
export function startTrialEventId(userId: string): string {
  return `${userId}_trial`;
}

/** The same, for `CompleteRegistration`. */
export function registrationEventId(userId: string): string {
  return `${userId}_signup`;
}

/** The production Supabase project. Every other project (staging, local) is a test environment. */
const LIVE_PROJECT_REF = "hviqoaokxvlancmftwuo";
/** The live landing site. ray1/ray2/ray3, staging and previews are test sites. */
const LIVE_SITE_HOSTS = new Set(["drive-247.com", "www.drive-247.com"]);

/**
 * Go-live checks item 4: only the live site on the production project feeds the
 * live dataset. A test environment's events are sent with the test code (they
 * show under Test events and are not counted), or not at all when no code is set.
 */
export function isLiveMetaSource(supabaseUrl: string, sourceUrl: string | null): boolean {
  if (!supabaseUrl.includes(LIVE_PROJECT_REF)) return false;
  if (!sourceUrl) return true; // the production project serves the live site only
  try {
    return LIVE_SITE_HOSTS.has(new URL(sourceUrl).hostname.toLowerCase());
  } catch {
    return false;
  }
}

/** True while a test code is set: events go to Meta's "Test events" tab. */
export function metaTestCode(): string | null {
  return Deno.env.get("META_CAPI_TEST_EVENT_CODE")?.trim() || null;
}

/**
 * Whether a signup is one Meta should hear about: a real customer (live mode,
 * not a Developer-page rehearsal), or anything at all while a test code is set.
 */
export function shouldTrackSignup(signup: { mode?: string | null; rehearsal?: unknown }): boolean {
  return (signup.mode === "live" && !signup.rehearsal) || !!metaTestCode();
}

async function sha256(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** `fb.1.<ms>.<id>` — anything else is dropped rather than sent malformed. */
function cleanFbCookie(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const v = value.trim();
  return v.length <= 500 && /^fb\.\d\.\d+\.[\w.-]+$/.test(v) ? v : undefined;
}

function cleanUrl(value: unknown): string | undefined {
  if (typeof value !== "string" || value.length > 2000) return undefined;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" && url.protocol !== "http:") return undefined;
    // The address without its query string: it can carry tokens and codes.
    return `${url.origin}${url.pathname}`;
  } catch {
    return undefined;
  }
}

function clientIp(req: Request): string | undefined {
  const forwarded = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || req.headers.get("x-real-ip")?.trim() || undefined;
}

/**
 * Send `StartTrial` for a newly created account. Returns true when Meta took it.
 *
 * Call it once, on the run that actually created the account — never on an
 * idempotent repeat. Safe to await: it gives up after five seconds.
 */
export function sendStartTrial(input: MetaSignupInput, trial: TrialDetails): Promise<boolean> {
  return sendEvent("StartTrial", startTrialEventId(input.userId), input, trialData(input, trial));
}

/** What Neema's 10 Dec brief asks StartTrial to say about the trial. */
export interface TrialDetails {
  /** A card was saved at signup (false for "Skip for now"). */
  cardOnFile: boolean;
  /** The signup plan id: "starter", "growth", ... */
  plan?: string | null;
  /** The code on the subscription, e.g. "NEWYEAR20", when one was used. */
  promo?: string | null;
}

/** `custom_data` for StartTrial and AddPaymentInfo. */
export function trialData(input: Pick<MetaSignupInput, "signals">, trial: TrialDetails): Record<string, unknown> {
  // "starter_2" is the second price list of Starter: Meta hears "starter" (Neema's brief).
  const plan = cleanShort(trial.plan)?.replace(/_\d+$/, "");
  const promo = cleanShort(trial.promo)?.toUpperCase();
  return {
    currency: "USD",
    value: 0,
    card_on_file: trial.cardOnFile,
    ...(plan ? { plan } : {}),
    ...(promo ? { promo } : {}),
    ...utmData(input.signals?.utm),
  };
}

function cleanShort(v: unknown): string | undefined {
  if (typeof v !== "string") return undefined;
  const t = v.trim();
  return t && t.length <= 60 ? t : undefined;
}

/**
 * Neema's 10 Dec brief, item 3: team and QA signups never count as real ones.
 * A team domain, or a plus alias tagged qa/prod/meta/test/staging/dev/demo
 * (`name+qa1@gmail.com`, `name+metalive@gmail.com`). Placeholder domains too.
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
 * feat-021: `StartTrial` for a signup that skipped the card and has now added
 * one, days later. Since Neema's 6 Dec change a skip gets its StartTrial at
 * signup, so this is only for someone who skipped BEFORE that (they never had
 * one). Same event id (`<user>_trial`), so an account is never counted twice.
 */
export function sendStartTrialLater(input: MetaSignupInput, trial: TrialDetails): Promise<boolean> {
  return sendEvent("StartTrial", startTrialEventId(input.userId), input, trialData(input, trial));
}

/**
 * Neema's 10 Dec brief, item 2: one AddPaymentInfo per card saved on a trial,
 * `card_<stripe subscription id>`. Without a subscription id (never expected),
 * one per account.
 */
export function addPaymentInfoEventId(userId: string, subscriptionId?: string | null): string {
  const sub = typeof subscriptionId === "string" ? subscriptionId.trim() : "";
  return /^sub_\w+$/.test(sub) ? `card_${sub}` : `${userId}_addpaymentinfo`;
}

/**
 * The standard `AddPaymentInfo` event when a card is saved: at signup (the card
 * step) or later in the portal after "Skip for now". Report only (no campaign
 * optimises for it), so a trial is never counted a second time. The click id
 * (fbc/fbp) and UTMs saved at signup tie it back to the ad.
 */
export function sendAddPaymentInfo(
  input: MetaSignupInput,
  card: { subscriptionId?: string | null; plan?: string | null; promo?: string | null },
): Promise<boolean> {
  return sendEvent(
    "AddPaymentInfo",
    addPaymentInfoEventId(input.userId, card.subscriptionId),
    input,
    trialData(input, { cardOnFile: true, plan: card.plan, promo: card.promo }),
  );
}

/** utm_* values, cleaned (short strings only), for an event's custom data. */
function utmData(utm: Record<string, string> | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(utm ?? {})) {
    if (/^utm_[a-z]{2,10}$/.test(k) && typeof v === "string" && v.length <= 200) out[k] = v;
  }
  return out;
}

/**
 * Send `CompleteRegistration` once an account has a confirmed email (the code
 * was right, or Google vouched for the address). A repeat under the same id is
 * harmless: Meta counts an event id once.
 */
export function sendCompleteRegistration(input: MetaSignupInput): Promise<boolean> {
  return sendEvent("CompleteRegistration", registrationEventId(input.userId), input);
}

async function sendEvent(
  eventName: string,
  eventId: string,
  input: MetaSignupInput,
  customData?: Record<string, unknown>,
): Promise<boolean> {
  try {
    // Privacy policy section 8: an opted-out person is never sent, not even to
    // Test events (_shared/ad-opt-out.ts).
    if (adOptedOut(input.signals, input.req)) {
      console.log(`${LOG} ${eventName} for ${eventId} not sent: the visitor opted out of ad sharing`);
      return false;
    }
    // Checked after the event is built, so a project without a token (staging)
    // still logs exactly what it would have sent.
    const token = Deno.env.get("META_CAPI_ACCESS_TOKEN")?.trim();
    const pixelId = Deno.env.get("META_PIXEL_ID")?.trim() || DEFAULT_PIXEL_ID;

    const userData: Record<string, unknown> = {
      em: [await sha256(input.email.trim().toLowerCase())],
      external_id: [await sha256(input.userId)],
    };

    const names = (input.fullName ?? "").trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (names.length) userData.fn = [await sha256(names[0])];
    if (names.length > 1) userData.ln = [await sha256(names[names.length - 1])];

    const phoneDigits = (input.phone ?? "").replace(/\D/g, "");
    if (phoneDigits.length >= 8) userData.ph = [await sha256(phoneDigits)];

    const ip = clientIp(input.req);
    if (ip) userData.client_ip_address = ip;
    const userAgent = input.req.headers.get("user-agent");
    if (userAgent) userData.client_user_agent = userAgent;

    const fbp = cleanFbCookie(input.signals?.fbp);
    if (fbp) userData.fbp = fbp;
    const fbc = cleanFbCookie(input.signals?.fbc);
    if (fbc) userData.fbc = fbc;

    const event: Record<string, unknown> = {
      event_name: eventName,
      event_time: Math.floor(Date.now() / 1000),
      event_id: eventId,
      action_source: "website",
      user_data: userData,
      ...(customData ? { custom_data: customData } : {}),
    };
    const sourceUrl = cleanUrl(input.signals?.sourceUrl) ?? cleanUrl(input.req.headers.get("referer"));
    if (sourceUrl) event.event_source_url = sourceUrl;

    const payload: Record<string, unknown> = { data: [event] };
    const testCode = metaTestCode();
    // The signup page the browser reported, never the referer: a card added
    // later is sent from the portal, whose address says nothing about the site.
    const signupPage = cleanUrl(input.signals?.sourceUrl) ?? null;
    // Neema's 10 Dec brief, item 3: a team/QA signup is never a real one. It
    // goes to Test events (its own code first, else the general one) or nowhere.
    const teamTest = isTeamTestEmail(input.email);
    if (teamTest) {
      const qaCode = Deno.env.get("META_CAPI_QA_TEST_EVENT_CODE")?.trim() || testCode;
      if (!qaCode) {
        console.log(`${LOG} ${eventName} for ${eventId} not sent: team/QA email and no test event code is set`);
        return false;
      }
      payload.test_event_code = qaCode;
    } else {
      if (!isLiveMetaSource(Deno.env.get("SUPABASE_URL") ?? "", signupPage) && !testCode) {
        console.log(`${LOG} ${eventName} for ${eventId} not sent: test environment (${signupPage ?? "no page"}) and META_CAPI_TEST_EVENT_CODE is not set`);
        return false;
      }
      if (testCode) payload.test_event_code = testCode;
    }
    if (!token) {
      // No hashed user data in the log: the event, its id, where it would go and its custom_data.
      const route = payload.test_event_code ? `Test events${teamTest ? " (team/QA email)" : ""}` : "LIVE";
      console.warn(
        `${LOG} META_CAPI_ACCESS_TOKEN is not set — ${eventName} not sent. Would send ${eventId} to ${route}, custom_data=${JSON.stringify(customData ?? {})}`,
      );
      return false;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetch(`${GRAPH}/${pixelId}/events`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      if (!res.ok) {
        console.error(`${LOG} ${eventName} refused (${res.status}):`, (await res.text()).slice(0, 500));
        return false;
      }
      // Meta's own receipt (how many events it counted, its trace id, any
      // warnings), so a "sent" that never shows in Events Manager can be traced.
      const receipt = (await res.text().catch(() => "")).slice(0, 400);
      console.log(
        `${LOG} ${eventName} sent for ${eventId}${payload.test_event_code ? ` (test event, code ${payload.test_event_code})` : ""} to ${pixelId}: ${receipt}`,
      );
      return true;
    } finally {
      clearTimeout(timer);
    }
  } catch (e) {
    console.error(`${LOG} ${eventName} threw (non-fatal):`, e);
    return false;
  }
}import { adOptedOut } from "./ad-opt-out.ts";

