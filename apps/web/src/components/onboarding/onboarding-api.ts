"use client";

import { readPortalFiles } from "@/lib/portal-warm";
import { takeEarlyRedeem } from "@/lib/early-redeem";
import { DATABASE_REGION } from "@/lib/functions-region";
import type { SignupPlanId } from "@/lib/plans";
import type { GoogleTrialConversion } from "@/lib/google-ads";
import type { MetaBrowserSignals } from "@/lib/meta-tracking";
import type { SignupSource } from "@/lib/signup-source";
import type { PromoOffer } from "@/lib/promo-offer";
import type { SignupAttribution } from "@/lib/signup-attribution";
import { getBrowserSupabase } from "@/lib/supabase/browser";
import { isMockSignup, mockFunction, MockFunctionError } from "./mock-signup";
import {
  SIGNUP_ERROR_COPY,
  type OnboardingError,
  type ProvisionMilestone,
  type SignupBillView,
  type SignupErrorCode,
  type SlugCheckResult,
} from "./onboarding-types";

// ---------------------------------------------------------------------------
// Request bodies
// ---------------------------------------------------------------------------
export interface SignupBeginRequest extends SignupAttribution {
  fullName: string;
  email: string;
  password: string;
  planId: SignupPlanId;
  companyWebsite?: string;
  formStartedAt?: number;
  /** "City and state" from the business page. Kept with the answers, not on the tenant. */
  cityState?: string;
  /** Meta's browser cookies, so the server's CompleteRegistration is tied to the ad click. */
  tracking?: MetaBrowserSignals;
  /** Google's click ids, our page tag and the channel (lib/signup-source.ts), saved on the account. */
  adSource?: SignupSource;
}
export interface SlugCheckRequest {
  slug: string;
  companyName?: string;
}
export interface PaymentIntentRequest {
  planId: SignupPlanId;
  /**
   * A Drive247 promo / referral code to apply at payment.
   *
   * Present (a code, or `null`) routes to `signup-payment-intent-v2`; omitted
   * keeps the original `signup-payment-intent`, untouched. `null` means a code
   * WAS involved in this signup and has been dropped — the promo-aware
   * function still answers, so a draft subscription minted with the old code
   * is replaced at the full price instead of being reused with the discount.
   */
  promoCode?: string | null;
}
export interface ProvisionRequest {
  companyName: string;
  /** The owner's name typed on the business page, when the provider sent none. */
  fullName?: string;
  /**
   * The address the operator chose on the account step, and the reason this is
   * sent again.
   *
   * `signup-provision` honours a supplied slug (validating shape, the reserved
   * list and availability, and answering SLUG_TAKEN with suggestions) and only
   * derives one from `companyName` when it is absent. Omitting it would mean the
   * operator saw "acme is available", paid, and was silently given
   * "acme-rentals-3" — so it is always sent, and a collision comes back against
   * the field they picked.
   */
  slug?: string;
  location?: string;
  businessPhone?: string;
  fleetSize?: string;
  vehicleType?: string;
  businessColours?: string;
  /** The brand colour picked on the business page (lib/signup-look.ts). */
  brandColor?: string;
  /** The booking site's starting theme, picked on the business page. */
  siteTheme?: "light" | "dark";
  logoUrl?: string;
  operatingSchedule?: {
    alwaysOpen?: boolean;
    days?: string[];
    opensAt?: string;
    closesAt?: string;
  };
  acceptedTerms: boolean;
  /** Meta's browser cookies, so the server's StartTrial event is tied to the ad click. */
  tracking?: MetaBrowserSignals;
  /** feat-021: "Skip for now, I'll add it later" (honoured only while the switch is on). */
  skipCard?: boolean;
}

// ---------------------------------------------------------------------------
// Response bodies
// ---------------------------------------------------------------------------
export interface SignupBeginResponse {
  success: true;
  email: string;
  planId: SignupPlanId;
  stage: "account_created";
  /** True when a verification code was emailed and `verify` is the next step. */
  requiresVerification?: boolean;
  /**
   * feat-001: the 3-step signup. The account is signed in now, and the code
   * and the password come later, in the portal. The next step is the card.
   */
  threeStep?: boolean;
}
export interface SignupBeginOauthRequest extends Partial<SignupAttribution> {
  planId: SignupPlanId;
  /** Only when it was typed before pressing the Google button. */
  cityState?: string;
  /** Meta's browser cookies, so the server's CompleteRegistration is tied to the ad click. */
  tracking?: MetaBrowserSignals;
  /** Google's click ids, our page tag and the channel (lib/signup-source.ts), saved on the account. */
  adSource?: SignupSource;
}
export interface SignupBeginOauthResponse {
  success: true;
  email: string;
  planId: SignupPlanId;
  /** `already_in_signup` when this user was already stamped — the call is idempotent. */
  stage: "account_created" | "already_in_signup";
}
export interface SlugCheckResponse extends SlugCheckResult {
  success: true;
}
export interface PaymentIntentResponse {
  success: true;
  /** null when alreadyPaid is true. */
  clientSecret: string | null;
  publishableKey: string;
  stripeCustomerId: string;
  stripeSubscriptionId: string;
  amountCents: number;
  currency: "usd";
  mode: "test" | "live";
  alreadyPaid: boolean;
  /** signup-payment-intent-v2 only: the plan price before the code. */
  listAmountCents?: number;
  /** signup-payment-intent-v2 only: the promo / referral code applied, if any. */
  promo?: PromoOffer | null;
  /**
   * "setup" when the plan has a free trial: the client secret is a SetupIntent
   * that saves the card (nothing is charged today) — confirm it with
   * `confirmSetup`, not `confirmPayment`. Absent from an older deploy = payment.
   */
  intentType?: "payment" | "setup";
  /** Free-trial length on this subscription; 0 = paid today. */
  trialDays?: number;
  /** When the trial ends and the card is first charged (ISO), or null. */
  trialEndsAt?: string | null;
  /** signup-payment-intent-v2 only: the money figures the card step shows. */
  bill?: SignupBillView | null;
}
export interface ResumeSignupDTO {
  planId: SignupPlanId;
  fullName: string;
  email: string;
  /** Re-verified against Stripe on every call. Never read from metadata alone. */
  paid: boolean;
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
  mode: "test" | "live";
  resumeStep: "account" | "payment" | "business" | "provisioning" | "done";
  business: ProvisionRequest | null;
  milestones: ProvisionMilestone[];
  result: ProvisionResponse | null;
  lastError: { code: SignupErrorCode; message: string } | null;
}
export interface SignupResumeResponse {
  success: true;
  /** null when this authenticated user has no in-flight signup. */
  signup: ResumeSignupDTO | null;
}
export interface ProvisionResponse {
  success: true;
  tenantId: string;
  slug: string;
  companyName: string;
  portalUrl: string;
  bookingUrl: string;
  portalSignInUrl: string | null;
  contentSeeded: boolean;
  milestones: ProvisionMilestone[];
  /**
   * The id to send Meta's `StartTrial` under, on the run that created the
   * account. `null` on a repeat (already counted) and on rehearsals; absent
   * from a server that predates it.
   */
  startTrialEventId?: string | null;
  /** Neema's 10 Dec brief: StartTrial's card_on_file / plan / promo, for the pixel's copy. */
  metaTrial?: { cardOnFile?: boolean; plan?: string | null; promo?: string | null } | null;
  /** Google Ads "Trial started" to send now, with the user's details; null when not sent. */
  googleTrial?: GoogleTrialConversion | null;
  /** feat-021: the portal was built with no card (the person pressed Skip). */
  cardSkipped?: boolean;
  /** The saved card's Stripe `card.funding`; null when skipped, absent from older servers. */
  cardFunding?: "prepaid" | "debit" | "credit" | "unknown" | null;
}

/** The envelope every signup function returns on failure. */
export interface SignupErrorBody {
  error: string;
  code: SignupErrorCode;
  detail?: Record<string, unknown>;
}

// ---------------------------------------------------------------------------
// Error plumbing
// ---------------------------------------------------------------------------

/**
 * Thrown by every function in this module. It is a real `Error` subclass (not a
 * thrown object literal) so a stack survives, `instanceof` works across the
 * provider's many catch sites, and nothing trips `no-throw-literal`.
 */
export class OnboardingApiError extends Error implements OnboardingError {
  readonly code: SignupErrorCode;
  readonly detail?: Record<string, unknown>;

  constructor(code: SignupErrorCode, message: string, detail?: Record<string, unknown>) {
    super(message);
    this.name = "OnboardingApiError";
    this.code = code;
    this.detail = detail;
  }
}

/**
 * The set of codes this build knows how to talk about. A server that ships a
 * NEWER code than this bundle must not be able to make the UI render an unknown
 * key of SIGNUP_ERROR_COPY (which would be `undefined` and paint a blank
 * banner) — unknown codes fall back to the HTTP status mapping below and keep
 * the server's own `error` string as the message.
 */
const KNOWN_ERROR_CODES = new Set<string>(Object.keys(SIGNUP_ERROR_COPY));

function isKnownCode(code: unknown): code is SignupErrorCode {
  return typeof code === "string" && KNOWN_ERROR_CODES.has(code);
}

/**
 * Last-resort mapping when a response carries no code we recognise. Note what
 * is deliberately absent: 404 is NOT mapped to SIGNUP_NOT_FOUND. A 404 from the
 * Functions gateway means "function not deployed" and carries a numeric `code`,
 * and telling a user "we couldn't find a signup in progress" when the endpoint
 * simply does not exist sends support down the wrong path.
 */
function codeFromStatus(status: number): SignupErrorCode {
  if (status === 401 || status === 403) return "UNAUTHENTICATED";
  if (status === 429) return "RATE_LIMITED";
  if (status === 502 || status === 503 || status === 504) return "STRIPE_UNAVAILABLE";
  return "INTERNAL";
}

/**
 * Normalises anything thrown anywhere in the flow — our own API errors, Stripe.js
 * errors already shaped as OnboardingError by the payment step, `TypeError:
 * Failed to fetch`, an AbortError from a timeout, the legible env-var Error from
 * getBrowserSupabase — into the one shape the UI branches on.
 */
export function toOnboardingError(e: unknown): OnboardingError {
  if (e instanceof OnboardingApiError) {
    return { code: e.code, message: e.message, detail: e.detail };
  }
  // A plain object that already carries a valid code (e.g. B3 handing a
  // CARD_DECLINED up from Stripe.js).
  if (e && typeof e === "object" && isKnownCode((e as { code?: unknown }).code)) {
    const err = e as { code: SignupErrorCode; message?: unknown; detail?: unknown };
    return {
      code: err.code,
      message: typeof err.message === "string" ? err.message : SIGNUP_ERROR_COPY[err.code],
      detail:
        err.detail && typeof err.detail === "object"
          ? (err.detail as Record<string, unknown>)
          : undefined,
    };
  }
  if (e instanceof DOMException && e.name === "AbortError") {
    return { code: "NETWORK", message: SIGNUP_ERROR_COPY.NETWORK };
  }
  if (e instanceof TypeError) {
    // `fetch` rejects with a TypeError for DNS failures, offline, and CORS.
    return { code: "NETWORK", message: SIGNUP_ERROR_COPY.NETWORK };
  }
  const message = e instanceof Error && e.message ? e.message : SIGNUP_ERROR_COPY.INTERNAL;
  return { code: "INTERNAL", message };
}

// ---------------------------------------------------------------------------
// Transport
// ---------------------------------------------------------------------------

/**
 * Read once per call rather than at module scope: `getBrowserSupabase()` and
 * this both throw when the env is missing, and edge case 38 requires the pricing
 * section to keep rendering in that state — only pressing Subscribe may fail.
 * A module-scope throw would take the whole section down at import time.
 */
function supabaseEnv(): { url: string; anonKey: string } {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY");
  }
  return { url, anonKey };
}

type AuthMode = "anon" | "session";

interface CallOptions {
  /** Abort after this long. Every call has one — a hung request with no timeout is an infinite spinner. */
  timeoutMs: number;
  auth: AuthMode;
  /**
   * Extra attempts granted to TRANSPORT failures only (no response at all, or a
   * 5xx). Non-zero is reserved for calls that are pure reads — retrying a write
   * that may already have landed is how you get two Stripe subscriptions.
   */
  retries?: number;
  /**
   * While a call with this key is in flight, an identical call returns the SAME
   * promise instead of issuing a second request. This is the double-submit guard
   * for every mutating endpoint: the UI's `disabled={busy}` covers the common
   * case, two tabs and a stray keyboard Enter do not.
   */
  dedupeKey?: string;
  /**
   * Run beside the database instead of beside the visitor. These functions make
   * many small queries each, and by default Supabase runs them near the visitor:
   * for anyone outside Europe every query then crosses an ocean (the card step
   * took 7 s at the median and 12 s at worst, 12 Dec 2026).
   */
  nearDatabase?: boolean;
}

const inFlight = new Map<string, Promise<unknown>>();

async function authHeaders(auth: AuthMode): Promise<Record<string, string>> {
  const { anonKey } = supabaseEnv();
  if (auth === "anon") {
    return { Authorization: `Bearer ${anonKey}`, apikey: anonKey };
  }
  // getSession() transparently refreshes an expired token; if it still cannot
  // produce one the session is genuinely gone and we must not burn a request.
  const { data, error } = await getBrowserSupabase().auth.getSession();
  const token = data.session?.access_token;
  if (error || !token) {
    throw new OnboardingApiError("SESSION_LOST", SIGNUP_ERROR_COPY.SESSION_LOST);
  }
  return { Authorization: `Bearer ${token}`, apikey: anonKey };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function requestOnce<T>(
  name: string,
  body: unknown,
  opts: CallOptions,
): Promise<T> {
  const { url } = supabaseEnv();
  const headers = await authHeaders(opts.auth);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs);
  // As a query parameter, not the x-region header: the header is not on the functions' CORS list.
  const region = opts.nearDatabase ? `?forceFunctionRegion=${DATABASE_REGION}` : "";

  let response: Response;
  try {
    // Local testing only (scripts/dev-account-functions.ts): NEXT_PUBLIC_SIGNUP_FUNCTIONS_URL
    // in apps/web/.env.local. NODE_ENV is "production" in every build, so this
    // branch does not exist outside `next dev`. Same switch as the portal's.
    const localFns = process.env.NODE_ENV === "development" ? process.env.NEXT_PUBLIC_SIGNUP_FUNCTIONS_URL : "";
    response = await fetch(localFns ? `${localFns.replace(/\/+$/, "")}/${name}` : `${url}/functions/v1/${name}${region}`, {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify(body ?? {}),
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }

  // Parse before branching on status: the failure envelope IS the interesting
  // part of a non-2xx, and `functions.invoke` throwing it away is exactly why
  // this module uses raw fetch (spec §3.3 transport rules).
  const raw = await response.text();
  let parsed: unknown = null;
  if (raw) {
    try {
      parsed = JSON.parse(raw);
    } catch {
      parsed = null;
    }
  }

  if (!response.ok) {
    const envelope = (parsed ?? {}) as Partial<SignupErrorBody>;
    const code = isKnownCode(envelope.code)
      ? envelope.code
      : codeFromStatus(response.status);
    const message =
      typeof envelope.error === "string" && envelope.error
        ? envelope.error
        : SIGNUP_ERROR_COPY[code];
    throw new OnboardingApiError(code, message, envelope.detail);
  }

  if (parsed === null || typeof parsed !== "object") {
    // 2xx with a body we cannot read is a server bug, not a user error.
    throw new OnboardingApiError("INTERNAL", SIGNUP_ERROR_COPY.INTERNAL);
  }
  return parsed as T;
}

/** True when a failure is worth a second attempt: nothing reached the server, or the server was momentarily unhealthy. */
function isRetryable(err: OnboardingError): boolean {
  return err.code === "NETWORK" || err.code === "INTERNAL" || err.code === "STRIPE_UNAVAILABLE";
}

async function callFunction<T>(name: string, body: unknown, opts: CallOptions): Promise<T> {
  const run = async (): Promise<T> => {
    // Localhost rehearsal: answered without touching the server. Folds away in
    // every build. See mock-signup.ts.
    if (isMockSignup()) {
      try {
        const mocked = await mockFunction(name, body);
        if (mocked !== undefined) return mocked as T;
      } catch (e) {
        if (e instanceof MockFunctionError && isKnownCode(e.code)) {
          throw new OnboardingApiError(e.code, e.message, e.detail);
        }
        throw e;
      }
    }

    const attempts = 1 + (opts.retries ?? 0);
    let lastError: OnboardingError | null = null;
    for (let attempt = 0; attempt < attempts; attempt += 1) {
      try {
        return await requestOnce<T>(name, body, opts);
      } catch (e) {
        const err = toOnboardingError(e);
        lastError = err;
        if (attempt === attempts - 1 || !isRetryable(err)) break;
        // Exponential backoff with jitter so a flapping network does not turn
        // into a synchronised stampede from every open tab.
        await sleep(400 * 2 ** attempt + Math.random() * 200);
      }
    }
    const err = lastError ?? { code: "INTERNAL" as const, message: SIGNUP_ERROR_COPY.INTERNAL };
    throw new OnboardingApiError(err.code, err.message, err.detail);
  };

  if (!opts.dedupeKey) return run();

  const existing = inFlight.get(opts.dedupeKey) as Promise<T> | undefined;
  if (existing) return existing;

  const promise = run().finally(() => {
    inFlight.delete(opts.dedupeKey as string);
  });
  inFlight.set(opts.dedupeKey, promise);
  return promise;
}

// ---------------------------------------------------------------------------
// The five endpoints
// ---------------------------------------------------------------------------

/**
 * Step 1. The only call made with the anon key as the bearer, because by
 * definition no user session exists until this returns.
 */
/**
 * The emailed code, and the resend.
 *
 * `auth: "anon"` deliberately: the whole point is that this account is not
 * verified yet, and the endpoint identifies the caller by the address they are
 * proving they own. It answers every failure identically — see `vague()` in the
 * function — so it cannot be used to ask whether an address has an account.
 */
export interface SignupVerifyOtpRequest {
  email: string;
  action?: "verify" | "resend";
  code?: string;
  /** Meta's browser cookies, so the server's CompleteRegistration is tied to the ad click. */
  tracking?: MetaBrowserSignals;
}
export interface SignupVerifyOtpResponse {
  ok: boolean;
  verified?: boolean;
  alreadyVerified?: boolean;
  resent?: boolean;
  attemptsRemaining?: number;
  code?: string;
  error?: string;
}
export function signupVerifyOtp(b: SignupVerifyOtpRequest): Promise<SignupVerifyOtpResponse> {
  return callFunction<SignupVerifyOtpResponse>("signup-verify-otp", b, {
    auth: "anon",
    timeoutMs: 20_000,
  });
}

/**
 * Wake the two functions the last step needs while the person is still typing
 * their business name: the first call to a sleeping function takes seconds
 * longer. Asks nothing and changes nothing; a failure does not matter.
 */
function wakeSignupFunctions(): void {
  if (isMockSignup()) return;
  void readPortalFiles();
  for (const name of ["signup-payment-intent-v2", "signup-provision"]) {
    void fetch(`${supabaseEnv().url}/functions/v1/${name}?forceFunctionRegion=${DATABASE_REGION}`, { method: "OPTIONS" }).catch(() => undefined);
  }
}

export function signupBegin(b: SignupBeginRequest): Promise<SignupBeginResponse> {
  return callFunction<SignupBeginResponse>("signup-begin", b, {
    auth: "anon",
    timeoutMs: 25_000,
    dedupeKey: `signup-begin:${b.email.trim().toLowerCase()}`,
    nearDatabase: true,
  });
}

/**
 * Step 1's question: does this email already have an account? Creates nothing.
 * Returns the refusal, or null to carry on. A check that cannot be made (no
 * connection, too many tries) is null too: the last step still checks it.
 */
export async function signupEmailRefusal(
  email: string,
): Promise<"taken" | "EMAIL_INVALID" | "EMAIL_DISPOSABLE" | null> {
  const address = email.trim().toLowerCase();
  wakeSignupFunctions();
  try {
    await callFunction<{ success: true }>("signup-begin", { checkOnly: true, email: address }, {
      auth: "anon",
      timeoutMs: 8_000,
      dedupeKey: `signup-begin-check:${address}`,
      nearDatabase: true,
    });
    return null;
  } catch (e) {
    const { code } = toOnboardingError(e);
    if (code === "EMAIL_EXISTS_SIGN_IN" || code === "EMAIL_IN_SIGNUP") return "taken";
    if (code === "EMAIL_INVALID" || code === "EMAIL_DISPOSABLE") return code;
    return null;
  }
}

/**
 * Authoritative resume state. A pure read that re-verifies money against Stripe,
 * so it is both safe and worth retrying when the network hiccups.
 */
export function signupResume(opts: { portalSignIn?: boolean } = {}): Promise<SignupResumeResponse> {
  // `portalSignIn`: also make a fresh one-time sign-in to the portal. Ask for it
  // only right before opening the portal: each new one cancels the last.
  return callFunction<SignupResumeResponse>(
    "signup-resume",
    opts.portalSignIn ? { portalSignIn: true } : {},
    {
      auth: "session",
      timeoutMs: 25_000,
      retries: opts.portalSignIn ? 0 : 2,
      dedupeKey: opts.portalSignIn ? "signup-resume:portal" : "signup-resume",
      nearDatabase: true,
    },
  );
}

/** Pure read. Debounced by the caller; deduped per slug here. */
export function signupSlugCheck(b: SlugCheckRequest): Promise<SlugCheckResponse> {
  return callFunction<SlugCheckResponse>("signup-slug-check", b, {
    auth: "session",
    timeoutMs: 15_000,
    retries: 1,
    dedupeKey: `signup-slug-check:${b.slug}`,
  });
}

/**
 * The Google half of step 1.
 *
 * `signup-begin` cannot serve this path: it CREATES the auth user and hard-requires
 * a 10-character password, and a user Google has already created hits its
 * "auth user with no profile" probe and is refused with EMAIL_EXISTS_SIGN_IN.
 * Every later step then 404s with SIGNUP_NOT_FOUND, because they all key off
 * `app_metadata.d247_signup` — which only `signup-begin` writes.
 *
 * So this endpoint takes the session Google just minted and stamps that same
 * blob onto the existing user. It creates nothing and charges nothing.
 *
 * Session-authed by definition, and idempotent server-side, so it is safe to
 * retry when the browser comes back from a redirect twice.
 */
export function signupBeginOauth(
  b: SignupBeginOauthRequest,
): Promise<SignupBeginOauthResponse> {
  wakeSignupFunctions();
  return callFunction<SignupBeginOauthResponse>("signup-begin-oauth", b, {
    auth: "session",
    timeoutMs: 25_000,
    dedupeKey: `signup-begin-oauth:${b.planId}`,
    nearDatabase: true,
  });
}

/** Saves "How did you hear about us?" for someone who is already signed in. */
export function signupSaveAttribution(b: SignupAttribution): Promise<{ success: true }> {
  return callFunction<{ success: true }>("signup-attribution", b, {
    auth: "session",
    timeoutMs: 15_000,
    dedupeKey: "signup-attribution",
  });
}

/**
 * Saves "City and state" for someone who is already signed in: the Google path,
 * and anyone who names the business on its own screen. Same function as the
 * answers above; it takes the city on its own.
 */
export function signupSaveCityState(cityState: string): Promise<{ success: true }> {
  return callFunction<{ success: true }>("signup-attribution", { cityState }, {
    auth: "session",
    timeoutMs: 15_000,
    dedupeKey: "signup-attribution:city-state",
  });
}

// ---------------------------------------------------------------------------
// The card step's one-time offer, and "Email me a link to finish later"
// (signup-finish-later)
// ---------------------------------------------------------------------------

/** "Not ready just yet?" was shown: remember it on the account. */
export function signupExitOfferSeen(): Promise<{ success: true; exitOfferSeenAt: string }> {
  return callFunction("signup-finish-later", { action: "offer_seen" }, {
    auth: "session",
    timeoutMs: 15_000,
    dedupeKey: "signup-finish-later:offer_seen",
  });
}

/** Email a link that opens the card step on another device. Not retried: a retry could send twice. */
export function signupFinishLaterSend(code: string | null): Promise<{ success: true; sent: boolean }> {
  return callFunction("signup-finish-later", { action: "send", code }, {
    auth: "session",
    timeoutMs: 20_000,
    dedupeKey: "signup-finish-later:send",
  });
}

/**
 * A 2-hour token for carrying this signup out of the Facebook or Instagram app
 * into Safari or Chrome, where Apple Pay and Google Pay show. The page builds
 * the link itself (`/?signup=finish&t=…`), so it works on any of our hosts.
 */
export function signupBrowserHandoff(
  code: string | null,
  app: string | null,
): Promise<{ success: true; token: string }> {
  return callFunction("signup-finish-later", { action: "handoff", code, app }, {
    auth: "session",
    timeoutMs: 15_000,
    dedupeKey: "signup-finish-later:handoff",
    nearDatabase: true,
  });
}

export interface FinishLaterRedeemResponse {
  success: true;
  email: string;
  /** A one-time Supabase sign-in, spent at once with verifyOtp. */
  tokenHash: string;
  planId: string | null;
  /** The code the link was sent with, if it is still the offer's. */
  code: string | null;
}

/** The emailed link was opened. Anon by definition: this device has no session. */
export async function signupFinishLaterRedeem(token: string): Promise<FinishLaterRedeemResponse> {
  // Asked already, while this page was loading (lib/early-redeem.ts).
  const early = (await takeEarlyRedeem(token)) as FinishLaterRedeemResponse | null;
  if (early?.success && typeof early.tokenHash === "string") return early;
  return callFunction("signup-finish-later", { action: "redeem", token }, {
    auth: "anon",
    timeoutMs: 20_000,
    dedupeKey: "signup-finish-later:redeem",
    nearDatabase: true,
  });
}

// ---------------------------------------------------------------------------
// Slug availability without a session
// ---------------------------------------------------------------------------

/**
 * The web-address field moved onto the account step, which runs BEFORE the auth
 * user exists — and `signup-slug-check` cannot serve it there. That function
 * requires a session AND an existing `d247_signup` blob (it refuses with
 * SIGNUP_NOT_FOUND otherwise), deliberately, so that holding the anon key is not
 * enough to enumerate tenant slugs.
 *
 * This is the pre-session equivalent, and it is the SAME query: the edge
 * function's availability test is literally `select id from tenants where slug =
 * $1`, and `tenants` carries a `tenants_public_select` policy with `USING (true)`
 * for `anon`. So this reads exactly what the endpoint reads, through a policy
 * that already grants it — it opens nothing that the booking sites (which
 * resolve their own tenant by slug from the browser) have not needed all along.
 *
 * Shape and the reserved list are checked by the CALLER before this runs, so a
 * malformed address never costs a round trip.
 *
 * It is advisory either way. `signup-provision` re-runs every check and holds
 * the `tenants_slug_key` unique index, which is the only thing that actually
 * closes the check-then-insert race.
 */
export async function slugAvailabilityAnon(slug: string): Promise<SlugCheckResult> {
  const supabase = getBrowserSupabase();

  const { data, error } = await supabase
    .from("tenants")
    .select("slug")
    .eq("slug", slug)
    .maybeSingle();

  if (error) throw new OnboardingApiError("NETWORK", SIGNUP_ERROR_COPY.NETWORK);
  if (!data) return { slug, available: true, reason: "ok", suggestions: [] };

  return {
    slug,
    available: false,
    reason: "taken",
    suggestions: await suggestFreeSlugs(supabase, slug),
  };
}

/**
 * Up to three free alternatives, in one round trip.
 *
 * Mirrors `suggestSlugs` in `_shared/tenant-provisioning.ts` — same candidates
 * (`-rentals`, `-cars`, then `1`…`9`), same "ask which of them exist and return
 * the rest" shape — so the operator is offered the same names whichever side
 * answered them.
 *
 * Suggestions are a nicety. A failed lookup returns none rather than turning
 * "that address is taken" into an error.
 */
async function suggestFreeSlugs(
  supabase: ReturnType<typeof getBrowserSupabase>,
  base: string,
  limit = 3,
): Promise<string[]> {
  const root = base.slice(0, 40).replace(/-+$/g, "");
  if (!root) return [];

  const candidates: string[] = [];
  const push = (candidate: string) => {
    if (
      candidate.length >= 3 &&
      candidate.length <= 50 &&
      /^[a-z][a-z0-9-]*$/.test(candidate) &&
      candidate !== base &&
      !candidates.includes(candidate)
    ) {
      candidates.push(candidate);
    }
  };
  push(`${root}-rentals`);
  push(`${root}-cars`);
  for (let n = 1; n <= 9 && candidates.length < limit + 6; n += 1) push(`${root}${n}`);
  if (!candidates.length) return [];

  try {
    const { data, error } = await supabase
      .from("tenants")
      .select("slug")
      .in("slug", candidates);
    if (error) throw error;
    const taken = new Set((data ?? []).map((row: { slug: string }) => row.slug));
    return candidates.filter((c) => !taken.has(c)).slice(0, limit);
  } catch (e) {
    console.warn("[onboarding] slug suggestion lookup failed (non-fatal)", e);
    return [];
  }
}

/**
 * Creates (or re-uses) the Stripe Customer + incomplete Subscription. Not
 * auto-retried: it is server-side idempotent, but a silent second attempt makes
 * a Stripe-side failure indistinguishable from a client-side one in the logs.
 * The user retries explicitly via `onRetryIntent`.
 */
export function signupPaymentIntent(b: PaymentIntentRequest): Promise<PaymentIntentResponse> {
  // feat-002: ALWAYS the promo-aware function. A running campaign is applied
  // by the server itself, so a signup that carries no code must still reach
  // the function that knows about campaigns (the original one does not: it
  // would charge the full price during Black Friday).
  const promoAware = true;
  return callFunction<PaymentIntentResponse>(
    "signup-payment-intent-v2",
    b.promoCode ? { planId: b.planId, promoCode: b.promoCode } : { planId: b.planId },
    {
      auth: "session",
      timeoutMs: 30_000,
      // The code is part of the key: a call with a different code is a
      // different request, never the same in-flight promise.
      dedupeKey: `signup-payment-intent:${b.planId}:${promoAware ? b.promoCode ?? "none" : "v1"}`,
      nearDatabase: true,
    },
  );
}

/** What `lookupPromoCode` answers: the offer, or why the code can't be used. */
export type PromoLookupResult =
  | { valid: true; offer: PromoOffer }
  | { valid: false; reason: string };

/**
 * Is this Drive247 promo / referral code usable on this plan? The public
 * `promo-code-lookup` function (rate-limited per visitor on the server). Used
 * by the "Have a promo code?" field before a new intent is minted, so a typo
 * never throws away a code that is already applied.
 */
export async function lookupPromoCode(code: string, planId: SignupPlanId): Promise<PromoLookupResult> {
  const body = await callFunction<Record<string, unknown>>(
    "promo-code-lookup",
    { code, planKey: planId },
    { auth: "anon", timeoutMs: 15_000, dedupeKey: `promo-code-lookup:${code}:${planId}` },
  );
  if (body?.valid === true) return { valid: true, offer: body as unknown as PromoOffer };
  return { valid: false, reason: typeof body?.reason === "string" ? body.reason : "not_found" };
}

/**
 * Password recovery, step 1: ask for a code.
 *
 * ALWAYS resolves to `{ ok: true }` — the server returns the same envelope
 * whether the address is unknown, ineligible or fine, so the UI has nothing to
 * branch on and cannot become an existence oracle. Anon-authed by definition:
 * the whole premise is that the caller cannot sign in.
 *
 * Not retried. A retry on a timeout could mint a second code and invalidate the
 * one already in the user's inbox, which reads as "the code you were sent is
 * wrong". The user resends explicitly instead.
 */
export function signupResetRequest(email: string): Promise<{ ok: true }> {
  return callFunction<{ ok: true }>(
    "signup-password-reset",
    { action: "request", email: email.trim().toLowerCase() },
    {
      auth: "anon",
      timeoutMs: 25_000,
      dedupeKey: `signup-reset-request:${email.trim().toLowerCase()}`,
    },
  );
}

/**
 * Password recovery, step 2: verify the code AND set the new password in ONE
 * server call. There is deliberately no "verify only" endpoint — a client-side
 * gate followed by a separate password write is exactly the shape of the
 * platform's existing `reset-password-with-otp` hole.
 *
 * Never retried: it consumes the code, so a transparent second attempt would
 * always fail with RESET_CODE_INVALID and look like the user mistyped.
 *
 * NOT DEDUPED. `callFunction` returns the FIRST in-flight promise for a
 * matching key without inspecting the new body, so a bare constant key here
 * was a silent wrong-outcome bug: submit code+password A, close the dialog
 * while it hangs, reopen, submit the same code with password B — the second
 * call never leaves the browser, resolves with the first call's `{ok:true}`,
 * and the user is told "Password updated" for a password that was never set.
 * The server consumes the code, so a genuine duplicate fails safely on its own
 * and needs no client-side guard.
 */
export function signupResetComplete(b: {
  email: string;
  code: string;
  newPassword: string;
}): Promise<{ ok: true }> {
  return callFunction<{ ok: true }>(
    "signup-password-reset",
    {
      action: "complete",
      email: b.email.trim().toLowerCase(),
      code: b.code,
      newPassword: b.newPassword,
    },
    { auth: "anon", timeoutMs: 25_000 },
  );
}

/** After a password is set from the emailed reset link: clears the signup's "password still owed" flag. */
export function accountPasswordSet(resetProof?: string | null): Promise<unknown> {
  return callFunction<unknown>(
    "account-identity-check",
    resetProof ? { action: "password_set", resetProof } : { action: "password_set" },
    { auth: "session", timeoutMs: 15_000 },
  );
}

/**
 * The long one. 3 minutes because it inserts a tenant, calls OpenAI, seeds ~10
 * CMS pages and makes several Stripe round trips; a shorter timeout would abort
 * a request that is still succeeding server-side. Even if this DOES time out the
 * work continues — the milestone poller is what actually decides the outcome
 * (edge case 41).
 */
export function signupProvision(b: ProvisionRequest): Promise<ProvisionResponse> {
  return callFunction<ProvisionResponse>("signup-provision", b, {
    auth: "session",
    timeoutMs: 180_000,
    dedupeKey: "signup-provision",
    // Dozens of small queries: near the visitor it took 21 s at the median (24 Dec).
    nearDatabase: true,
  });
}

// ---------------------------------------------------------------------------
// Reading the signup blob out of the user's own app_metadata
// ---------------------------------------------------------------------------

export type ClientSignupStatus =
  | "account_created"
  | "payment_pending"
  | "paid"
  | "provisioning"
  | "provisioned"
  | "failed";

/**
 * The browser-visible projection of `auth.users.raw_app_meta_data.d247_signup`
 * (written service-role-side by the signup functions — see spec §3.6).
 *
 * Everything here is a HINT used to pick a starting step and to drive the boot
 * screen. It is never treated as proof: `signup-resume` and `signup-provision`
 * both re-retrieve the subscription from Stripe before believing anything about
 * money. `app_metadata` (not `user_metadata`) is used precisely because the end
 * user cannot write it — but a hint is still all it is.
 */
export interface ClientSignupMeta {
  v: number;
  status: ClientSignupStatus;
  planId: string;
  fullName?: string;
  email?: string;
  /** "How did you hear about us?" Absent until it has been answered. */
  heardAbout?: string;
  /** "How many cars do you rent out?" Absent until it has been answered. */
  fleetSize?: string;
  /** The phone number from the account step. Absent until it has been given. */
  phone?: string;
  /** "City and state" from the business page. Absent until it has been given. */
  cityState?: string;
  /** When the card step's one-time offer was shown (ISO), on any device. */
  exitOfferSeenAt?: string;
  mode?: "test" | "live";
  stripeCustomerId?: string;
  stripeSubscriptionId?: string;
  business?: {
    companyName?: string;
    slug?: string;
    location?: string;
    businessPhone?: string;
    fleetSize?: string;
    vehicleType?: string;
    businessColours?: string;
    brandColor?: string;
    siteTheme?: "light" | "dark";
    logoUrl?: string;
    operatingSchedule?: {
      alwaysOpen?: boolean;
      days?: string[];
      opensAt?: string;
      closesAt?: string;
    };
  };
  tenantId?: string;
  slug?: string;
  portalUrl?: string;
  bookingUrl?: string;
  portalSignInUrl?: string | null;
  contentSeeded?: boolean;
  milestones?: ProvisionMilestone[];
  lastError?: { code?: string; message?: string; at?: string };
  /** Written by signup-provision once the card is verified (Neema, 6 Dec). */
  cardFunding?: "prepaid" | "debit" | "credit" | "unknown";
}

const SIGNUP_STATUSES: ReadonlySet<string> = new Set<ClientSignupStatus>([
  "account_created",
  "payment_pending",
  "paid",
  "provisioning",
  "provisioned",
  "failed",
]);

/** Pull the signup blob off a GoTrue user object. Returns null when absent, malformed, or a foreign schema version. */
export function readSignupMeta(
  user: { app_metadata?: Record<string, unknown> | null } | null | undefined,
): ClientSignupMeta | null {
  const blob = user?.app_metadata?.["d247_signup"];
  if (!blob || typeof blob !== "object") return null;
  const meta = blob as Partial<ClientSignupMeta>;
  // A future version of the blob must be ignored rather than half-read: an old
  // bundle guessing at a new shape is how you resume someone onto the wrong step.
  if (meta.v !== 1) return null;
  if (typeof meta.status !== "string" || !SIGNUP_STATUSES.has(meta.status)) return null;
  return meta as ClientSignupMeta;
}

/**
 * Round-trips to GoTrue and returns the freshest signup blob.
 *
 * `getUser()`, never `getSession()`: the cached session holds the JWT that was
 * minted at sign-in, and `app_metadata` inside it is frozen at that moment. The
 * boot screen would therefore never see a single milestone. `getUser()` hits
 * `/auth/v1/user` and returns what the row actually says right now.
 *
 * Returns null (rather than throwing) when there is no session at all, so the
 * passive mount check on a first-time visitor costs nothing and logs nothing.
 */
export async function fetchSignupMeta(): Promise<ClientSignupMeta | null> {
  const { data, error } = await getBrowserSupabase().auth.getUser();
  if (error || !data.user) return null;
  return readSignupMeta(data.user);
}
