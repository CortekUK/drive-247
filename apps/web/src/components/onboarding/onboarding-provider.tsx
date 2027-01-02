"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from "react";

import {
  entryPlanId,
  getSignupPlan,
  isSignupPlanId,
  SIGNUP_PLANS,
  type SignupPlan,
  type SignupPlanId,
} from "@/lib/plans";
import { warmPortal } from "@/lib/portal-warm";
import { captureSignup, captureStepCompleted, captureStepViewed, identifyAccount } from "@/lib/analytics";
import {
  adoptLeadToken,
  forgetLead,
  hideResumeToken,
  inAppBrowser,
  isLeadTokenShape,
  leadToken,
  RESUME_PARAM,
  resumeLead,
  saveLead,
  type LeadResume,
} from "@/lib/signup-lead";
import { handoffLink } from "@/lib/open-in-browser";
import { readFbclid, readMetaSignals, readUtm, rememberUtm, trackRegistration, trackStartTrial } from "@/lib/meta-tracking";
import { trackGoogleSignupStarted, trackGoogleTrialStarted } from "@/lib/google-ads";
import { readSignupSource } from "@/lib/signup-source";
import { rememberSignupEmail } from "@/lib/signup-device";
import { oauthProvidersInBrowser } from "@/lib/apple-sign-in";
import { CARD_STEP_AT_SIGNUP, cardSkipEnabledInBrowser, isCardSkipRequested, markCardSkipRequested } from "@/lib/card-skip";
import { isBookDemoOpen } from "@/lib/book-demo-open";
import {
  isHeardAbout,
  type HeardAbout,
  hasCompleteAttribution,
  type SignupAttribution,
} from "@/lib/signup-attribution";
import { DEFAULT_BRAND_COLOR, DEFAULT_SITE_THEME, isBrandColor, isSiteTheme } from "@/lib/signup-look";
import { isFleetSize, planForFleetSize, type FleetSize } from "@/lib/fleet-size";
import { promoRejectionText, type PromoOffer } from "@/lib/promo-offer";
import {
  clearReferralCodeInDocument,
  normalizeReferralCode,
  readReferralCodeFromDocument,
  writeReferralCodeInDocument,
} from "@/lib/referral-cookie";
import {
  checkSlugShape,
  deriveSlugFromCompanyName,
  normalizeCityState,
  normalizeSlugClient,
} from "@/lib/signup-validation";
import { OPEN_SIGNUP_EVENT } from "@/lib/open-signup";
import { takeSignupPrefill } from "@/lib/signup-prefill";
import { getBrowserSupabase } from "@/lib/supabase/browser";

import {
  fetchSignupMeta,
  lookupPromoCode,
  readSignupMeta,
  signupBegin,
  signupBeginOauth,
  signupExitOfferSeen,
  signupFinishLaterRedeem,
  signupFinishLaterSend,
  signupBrowserHandoff,
  signupSaveAttribution,
  signupSaveCityState,
  signupVerifyOtp,
  signupPaymentIntent,
  signupProvision,
  signupResume,
  signupSlugCheck,
  slugAvailabilityAnon,
  toOnboardingError,
  type ClientSignupMeta,
  type PaymentIntentRequest,
  type PaymentIntentResponse,
  type ProvisionRequest,
  type ProvisionResponse,
  type ResumeSignupDTO,
} from "./onboarding-api";
import {
  clearPendingOauth,
  clearTenantDraft,
  draftToBusiness,
  readLocalTenantDraft,
  readPendingOauth,
  resolveTenantDraft,
  saveTenantDraft,
  writeLocalTenantDraft,
  writePendingOauth,
} from "./tenant-draft";
import { isMockSignup, mockResetSignup } from "./mock-signup";
import {
  forgetStandIn,
  isPasswordPending,
  makeStandInPassword,
  PASSWORD_PENDING_META_KEY,
  readStandIn,
  rememberStandIn,
} from "./signup-stand-in";
import { EXIT_OFFER_CODE, readExitOfferSeen, writeExitOfferSeen } from "./exit-offer";
import { currentOfferInBrowser, lastKnownOffer } from "@/lib/campaign";
import {
  clearPendingVerify,
  readPendingVerify,
  writePendingVerify,
} from "./pending-verify";
import { OnboardingContext, useOptionalOnboarding } from "./onboarding-context";
import { OnboardingScreen } from "./onboarding-screen";
import { consumeFreshStart, FRESH_START_PARAM } from "./fresh-start";

// `?fresh=1` (the developer hub's "Start fresh"): clear this browser's signup
// data before anything below reads it. Client only; once per load.
consumeFreshStart();

/** This tab's open signup screen, so a refresh can reopen it. */
const OPEN_PLAN_KEY = "d247.signup.openPlan";
/**
 * "1" when the plan in OPEN_PLAN_KEY was the visitor's own choice (a pricing
 * card, or "Change plan"), so the fleet-size answer leaves it alone. Session
 * storage, so it survives a refresh and the Google round trip in this tab.
 */
const PLAN_PICKED_KEY = "d247.signup.planPicked";
import { ProvisioningScreen } from "./provisioning-screen";
import {
  EMPTY_BUSINESS_DRAFT,
  PROVISION_MILESTONES,
  SIGNUP_ERROR_COPY,
  isCardFunding,
  type AccountFormValues,
  type AccountStepMode,
  type BusinessDraft,
  type OnboardingContextValue,
  type OnboardingError,
  type OnboardingState,
  type OauthProvider,
  type ProvisionMilestone,
  type ProvisioningState,
  type ProvisionResult,
  type SignupStep,
  type SlugCheckResult,
  type TenantFormValues,
} from "./onboarding-types";

// ---------------------------------------------------------------------------
// Tunables
// ---------------------------------------------------------------------------

/** How often the boot screen asks GoTrue what the server has actually finished. */
const POLL_INTERVAL_MS = 1500;
/** How long a finished build waits for this tab's own answer before the poller goes in. */
const READY_GRACE_MS = 2_000;
/**
 * The trial is being set up and nothing went wrong: the loading screen has the
 * window. Only while the signup has no card page (CARD_STEP_AT_SIGNUP in
 * lib/card-skip.ts). With the card step on, that step is the screen, and the
 * loading screen comes after it, once a card is saved or "Skip for now" is pressed.
 */
export function isStartingTrial(state: { step: string; error: unknown }): boolean {
  return !CARD_STEP_AT_SIGNUP && state.step === "payment" && !state.error && !isMockSignup();
}

/** Long enough for the build request to leave the browser before the screen changes. */
const REQUEST_HEAD_START_MS = 80;

/**
 * No new milestone for this long, with the provision still unsettled, means
 * something is genuinely wrong (edge case 42). Deliberately generous: the
 * brand-palette step calls OpenAI and CMS seeding writes ~10 pages, so a 30 s
 * gap between two milestones is normal on a cold function.
 */
const STALL_MS = 90_000;

/**
 * After the stall panel appears we keep polling for another minute — a late
 * success still wins and replaces the panel, because the server request is
 * completely independent of our fetch.
 */
const STALL_GRACE_MS = 60_000;

const STALL_MESSAGE = "This is taking longer than it should.";

// ---------------------------------------------------------------------------
// The state machine
// ---------------------------------------------------------------------------

/**
 * Every legal edge of §2.1, plus the recovery edges the error taxonomy needs.
 * Anything not listed here is refused with a console.warn, which is what makes
 * it impossible to drive the flow into an incoherent state from the UI.
 *
 * `plan` is the closed/idle state, so it is reachable from everywhere (closing)
 * and leads everywhere (opening / resuming).
 *
 * Three edges are NOT in the spec's table and are here on purpose:
 *  - `payment|provisioning -> account` is the SESSION_LOST / UNAUTHENTICATED
 *    recovery. It undoes nothing — the auth user still exists and the card is
 *    still charged; it only puts the sign-in panel back on screen so the user
 *    can re-attach a session and resume forwards.
 *  - `provisioning -> payment` is extended from PAYMENT_EXPIRED to
 *    PAYMENT_REQUIRED, because the remedy is identical.
 *  - `account -> provisioning` is the account step in `tenant` mode: a paid
 *    signup whose tenant details had to be re-asked. There is nothing to pay,
 *    so payment is not on the way.
 */
/** DEV ONLY pretend codes for `applyPromoCode`. Never reach production. */
const DEV_PREVIEW_CODES: Record<string, PromoOffer> = {
  PREVIEW20: {
    kind: "campaign", displayCode: "PREVIEW20", discountText: "20% off", durationText: "for 3 months",
    referrerName: null, duration: "repeating", durationMonths: 3, discountType: "percent", discountValue: 20, currency: "usd",
  },
  FRIEND50: {
    kind: "referral", displayCode: "FRIEND50", discountText: "50% off", durationText: "your first month",
    referrerName: "Sam", duration: "once", durationMonths: null, discountType: "percent", discountValue: 50, currency: "usd",
  },
};

const ALLOWED_TRANSITIONS: Record<SignupStep, readonly SignupStep[]> = {
  plan: ["plan", "account", "payment", "provisioning", "done"],
  account: ["account", "verify", "payment", "provisioning", "plan"],
  /*
   * `verify -> payment` when the business was named on the page before the
   * code (the normal path; see `verifyEmailCode`). `verify -> account` when it
   * was not, e.g. a reload on the code screen lost it, so the business fields
   * come first. `plan` is the way back out for someone who mistyped the address.
   */
  verify: ["verify", "account", "payment", "plan"],
  // `payment -> done` is the second-tab recovery: signup-payment-intent answers
  // ALREADY_PROVISIONED when another tab has already finished the whole signup,
  // and the only coherent destination from there is the success panel.
  payment: ["payment", "provisioning", "account", "done", "plan"],
  provisioning: ["provisioning", "done", "payment", "account", "plan"],
  done: ["done", "plan"],
};

type Action =
  | { type: "goto"; step: SignupStep }
  | { type: "resumeTo"; step: SignupStep }
  | { type: "busy"; busy: boolean }
  | { type: "error"; error: OnboardingError | null }
  | { type: "setPlan"; planId: SignupPlanId }
  | { type: "setAccount"; account: { fullName: string; email: string } | null }
  | { type: "signInPrompt"; prompt: OnboardingState["signInPrompt"] }
  | { type: "payment"; patch: Partial<OnboardingState["payment"]> }
  | { type: "business"; patch: Partial<BusinessDraft> }
  | { type: "provisioning"; patch: Partial<ProvisioningState> }
  | { type: "milestones"; completed: ProvisionMilestone[] }
  | { type: "result"; result: ProvisionResult | null }
  | { type: "resumed"; resumed: boolean };

/** `EMPTY_BUSINESS_DRAFT` is a shared module constant; state must never alias it. */
function freshBusinessDraft(): BusinessDraft {
  return { ...EMPTY_BUSINESS_DRAFT };
}

const INITIAL_STATE: OnboardingState = {
  step: "plan",
  planId: null,
  account: null,
  payment: {
    stripeCustomerId: null,
    stripeSubscriptionId: null,
    clientSecret: null,
    publishableKey: null,
    mode: null,
    paid: false,
    amountDueCents: null,
    promo: null,
    promoNotice: null,
    intentType: "payment",
    trialDays: 0,
    trialEndsAt: null,
    bill: null,
  },
  business: freshBusinessDraft(),
  provisioning: { completed: [], phase: "idle", failure: null, activeSince: null },
  result: null,
  error: null,
  busy: false,
  signInPrompt: null,
  resumed: false,
};

function reducer(state: OnboardingState, action: Action): OnboardingState {
  switch (action.type) {
    case "goto": {
      if (state.step === action.step) return state;
      if (!ALLOWED_TRANSITIONS[state.step].includes(action.step)) {
        console.warn(
          `[onboarding] refused illegal transition ${state.step} -> ${action.step}`,
        );
        return state;
      }
      // Entering a step always clears the step-level banner and any stale busy
      // flag. Handlers that carry an error ACROSS a transition (e.g. going back
      // to payment with PAYMENT_EXPIRED) dispatch the error after the goto.
      return { ...state, step: action.step, error: null, busy: false };
    }
    /**
     * Server-authoritative jump, exempt from ALLOWED_TRANSITIONS.
     *
     * That table governs USER navigation — it is what stops someone reaching
     * the business form without paying. Resume is not navigation: the server has
     * just told us, having re-verified the money against Stripe, which step this
     * account is actually on. Routing it through `goto` meant a tenant who had
     * already paid and come back was refused `account -> business` and left
     * staring at "Create account" with no way forward, because `resolveResume`
     * pre-emptively parks the machine on `account` before it knows the answer.
     */
    case "resumeTo": {
      if (state.step === action.step) return state;
      return { ...state, step: action.step, error: null, busy: false };
    }
    case "busy":
      return state.busy === action.busy ? state : { ...state, busy: action.busy };
    case "error":
      return { ...state, error: action.error };
    case "setPlan":
      return state.planId === action.planId ? state : { ...state, planId: action.planId };
    case "setAccount":
      return { ...state, account: action.account };
    case "signInPrompt":
      return { ...state, signInPrompt: action.prompt };
    case "payment":
      return { ...state, payment: { ...state.payment, ...action.patch } };
    case "business":
      return { ...state, business: { ...state.business, ...action.patch } };
    case "provisioning":
      return { ...state, provisioning: { ...state.provisioning, ...action.patch } };
    case "milestones":
      return {
        ...state,
        provisioning: {
          ...state.provisioning,
          completed: action.completed,
          // "activeSince" is when the CURRENT milestone became the active one,
          // i.e. the moment the previous one landed. It is the only input to the
          // slow-milestone hint, and it must never be a render timestamp.
          activeSince: Date.now(),
        },
      };
    case "result":
      return { ...state, result: action.result };
    case "resumed":
      return { ...state, resumed: action.resumed };
    default:
      return state;
  }
}

// ---------------------------------------------------------------------------
// Contexts
// ---------------------------------------------------------------------------

// The context itself lives in onboarding-context.ts, so the plan cards can read it without
// importing this whole file (and, through the payment step, Stripe.js). Re-exported here unchanged.
export { OnboardingContext, useOptionalOnboarding };
/** Exported only for the dev build-screen replay. */
export const INITIAL_ONBOARDING_STATE = (): OnboardingState => INITIAL_STATE;

/**
 * Shell-only extras. Kept out of `OnboardingContextValue` because that interface
 * is the cross-builder contract (spec §3.2) and must stay byte-identical; these
 * two flags are private to the dialog and the boot screen.
 */
interface OnboardingShellValue {
  /** True while `signup-resume` is deciding which step this user belongs on. */
  resolving: boolean;
  /** Set when the user clicked a plan we refused to switch them to (edge case 27). */
  planSwitchBlocked: SignupPlanId | null;
  /**
   * The catalogue the cards were rendered from — the live `signup_plans` rows
   * when the page fetched them, the hardcoded three otherwise.
   *
   * Exposed because the business step's fleet check answers "which plan do you
   * need instead?", and that answer has to come from the same list the operator
   * was quoted from. It lives on the shell context rather than
   * `OnboardingContextValue` for the reason above: that interface is the
   * cross-builder contract and stays byte-identical.
   */
  plans: readonly SignupPlan[];
  /**
   * Which face the account step is wearing.
   *
   * `create` everywhere except one recovery: a signup that is already PAID but
   * whose tenant details cannot be found in either draft store. Rendering the
   * create-account form there would ask a paying customer to sign up again, so
   * the step drops to the three tenant fields instead.
   */
  accountMode: AccountStepMode;
  /**
   * Whether "Continue with Google" is offered.
   *
   * On when `NEXT_PUBLIC_SIGNUP_GOOGLE_ENABLED` is exactly "true", or when
   * Supabase's `/auth/v1/settings` reports the Google provider on, the same
   * check Apple uses (lib/apple-sign-in.ts). `signup-begin-oauth` is deployed on
   * both projects, so a configured provider is enough for the button to work.
   */
  googleEnabled: boolean;
  /** Whether "Continue with Apple" is offered (Apple switched on in Supabase; lib/apple-sign-in.ts). */
  appleEnabled: boolean;
  /**
   * When the code on the code screen was sent (Date.now()), so a code screen
   * restored after a reload resumes the resend countdown instead of restarting
   * it. Null when unknown.
   */
  verifySentAt: number | null;
  /**
   * The payment step's "Change plan": switch the plan being bought before
   * paying. A new intent is minted for it; the server cancels the old
   * incomplete subscription.
   */
  changePlan(planId: SignupPlanId): void;
  /**
   * "How many cars do you rent out?" was tapped. Moves the plan to match
   * (1–5 Starter, 6–20 Growth, 21+ Scale) unless the visitor chose a plan on
   * the pricing grid or with "Change plan".
   */
  chooseFleetSize(fleetSize: FleetSize): void;
  /**
   * The card step's one-time "Not ready just yet?" offer has been shown to
   * this person already: in this browser, or on the account from any device.
   */
  exitOfferSeen: boolean;
  /** The offer is on screen now: remember it here and on the account, and tell PostHog. */
  noteExitOfferShown(trigger: "exit_intent" | "close" | "back"): void;
  /** PostHog for the offer's buttons, with the plan and fleet size attached. */
  trackExitOffer(event: "exit_offer_accepted" | "exit_offer_dismissed" | "finish_later_requested"): void;
  /** "Email me a link to finish later". Resolves true once the email is on its way. */
  sendFinishLaterLink(): Promise<boolean>;
  /**
   * The app whose own browser this page is open in ("facebook", "instagram",
   * ...), or null in a real browser. Apple Pay and Google Pay never show in
   * those, so the card step offers to carry on in Safari or Chrome.
   */
  inAppBrowser: string | null;
  /**
   * A link that opens this signup, signed in and on the card step, in another
   * browser (2 hours). Null when it could not be made.
   */
  makeBrowserHandoffLink(): Promise<string | null>;
  /** feat-021: the super-admin switch, so the card step shows "Skip for now". */
  cardSkipEnabled: boolean;
  /** feat-021: "Skip for now, I'll add it later": build the portal with no card. */
  skipCard(): Promise<void>;
  /** feat-021: true from the press of Skip (the leave popup stays away). */
  cardSkipping: boolean;
  /**
   * A `/?r=<token>` resume asked the account form to open on this page (1 =
   * the business page, the details being saved). Read once, then cleared.
   */
  accountResumePage: number | null;
  takeAccountResumePage(): void;
}

/**
 * `"true"` and nothing else. Read once, at module scope: `NEXT_PUBLIC_` values
 * are inlined at build time, so there is nothing to re-read per render.
 */
const GOOGLE_ENABLED = process.env.NEXT_PUBLIC_SIGNUP_GOOGLE_ENABLED === "true";

const OnboardingShellContext = createContext<OnboardingShellValue>({
  resolving: false,
  planSwitchBlocked: null,
  plans: SIGNUP_PLANS,
  accountMode: "create",
  googleEnabled: GOOGLE_ENABLED,
  appleEnabled: false,
  verifySentAt: null,
  changePlan: () => {},
  chooseFleetSize: () => {},
  exitOfferSeen: true,
  noteExitOfferShown: () => {},
  trackExitOffer: () => {},
  sendFinishLaterLink: async () => false,
  inAppBrowser: null,
  makeBrowserHandoffLink: async () => null,
  cardSkipEnabled: false,
  skipCard: async () => {},
  cardSkipping: false,
  accountResumePage: null,
  takeAccountResumePage: () => {},
});

export function useOnboarding(): OnboardingContextValue {
  const ctx = useContext(OnboardingContext);
  if (!ctx) {
    throw new Error("useOnboarding must be used inside <OnboardingProvider>");
  }
  return ctx;
}

// `useOptionalOnboarding` (null outside a provider) is in onboarding-context.ts, re-exported above.

export function useOnboardingShell(): OnboardingShellValue {
  return useContext(OnboardingShellContext);
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function err(code: OnboardingError["code"], detail?: Record<string, unknown>): OnboardingError {
  return { code, message: SIGNUP_ERROR_COPY[code], detail };
}

/** Keep only known milestones, in the canonical order, so "first incomplete" is always meaningful. */
/**
 * Mark the signed-in account as still on its stand-in password (see
 * signup-stand-in.ts), so a later resume asks for one before the card. Never
 * throws: the flag is a safety net, and the password screen is next anyway.
 */
async function markPasswordPending(): Promise<void> {
  try {
    const { error } = await getBrowserSupabase().auth.updateUser({ data: { [PASSWORD_PENDING_META_KEY]: true } });
    if (error) console.warn("[onboarding] could not flag the stand-in password", error);
  } catch (e) {
    console.warn("[onboarding] could not flag the stand-in password", e);
  }
}

/** The signed-in account is still on its stand-in password. Local read, no request. */
async function passwordStillPending(): Promise<boolean> {
  try {
    const { data } = await getBrowserSupabase().auth.getSession();
    return isPasswordPending(data.session?.user);
  } catch {
    return false;
  }
}

function sanitiseMilestones(raw: unknown): ProvisionMilestone[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set(raw.filter((m): m is string => typeof m === "string"));
  return PROVISION_MILESTONES.filter((m) => seen.has(m));
}

/**
 * The signup is over and this tab is leaving for the portal: coming back to
 * this site must show the page, not reopen the signup (Hamza, 22 Dec).
 */
export function forgetOpenSignup(): void {
  try {
    window.sessionStorage.removeItem(OPEN_PLAN_KEY);
    window.sessionStorage.removeItem(PLAN_PICKED_KEY);
  } catch {
    /* storage blocked: nothing was remembered */
  }
}

/**
 * A finished signup signed in on this site: a fresh one-time sign-in
 * to its portal, made now (each new one cancels the last), else the portal's
 * own sign-in with the email filled in (Hamza, 22 Dec).
 */
async function openPortalSignedIn(portalUrl: string, email: string): Promise<void> {
  let signIn: string | null = null;
  try {
    const res = await signupResume({ portalSignIn: true });
    const fresh = res.signup?.result?.portalSignInUrl;
    if (fresh && /^https:\/\//.test(fresh)) signIn = fresh;
  } catch (e) {
    console.warn("[onboarding] could not make a portal sign-in link", e);
  }
  forgetOpenSignup();
  window.location.assign(signIn ?? `${portalUrl}/login?email=${encodeURIComponent(email)}`);
}

function stripTrailingSlash(url: string): string {
  return url.endsWith("/") ? url.slice(0, -1) : url;
}

/** Everything the success panel needs, rebuilt from the metadata blob alone (edge cases 40 + 41). */
function resultFromMeta(meta: ClientSignupMeta | null): ProvisionResult | null {
  if (!meta?.tenantId || !meta.slug || !meta.portalUrl || !meta.bookingUrl) return null;
  return {
    tenantId: meta.tenantId,
    slug: meta.slug,
    companyName: meta.business?.companyName ?? "",
    portalUrl: stripTrailingSlash(meta.portalUrl),
    bookingUrl: stripTrailingSlash(meta.bookingUrl),
    portalSignInUrl: meta.portalSignInUrl ?? null,
    // Absent means "no partial-seed warning was recorded", which is the good case.
    contentSeeded: meta.contentSeeded !== false,
  };
}

/** ALREADY_PROVISIONED may carry the finished result inline; use it before falling back to a metadata read. */
function resultFromDetail(detail: Record<string, unknown> | undefined): ProvisionResult | null {
  if (!detail) return null;
  const { tenantId, slug, portalUrl, bookingUrl } = detail as Record<string, unknown>;
  if (
    typeof tenantId !== "string" ||
    typeof slug !== "string" ||
    typeof portalUrl !== "string" ||
    typeof bookingUrl !== "string"
  ) {
    return null;
  }
  return {
    tenantId,
    slug,
    companyName: typeof detail.companyName === "string" ? detail.companyName : "",
    portalUrl: stripTrailingSlash(portalUrl),
    bookingUrl: stripTrailingSlash(bookingUrl),
    portalSignInUrl:
      typeof detail.portalSignInUrl === "string" ? detail.portalSignInUrl : null,
    contentSeeded: detail.contentSeeded !== false,
  };
}

/** The two codes that mean "the browser's session is gone", not "the signup is gone". */
function isSessionLoss(e: OnboardingError): boolean {
  return e.code === "UNAUTHENTICATED" || e.code === "SESSION_LOST";
}

function suggestionsFrom(e: OnboardingError): string[] {
  const raw = e.detail?.suggestions;
  return Array.isArray(raw) ? raw.filter((s): s is string => typeof s === "string") : [];
}

/**
 * Map the server's business snapshot back onto the form draft.
 *
 * Only reached when `signup-provision` has already run at least once (it is the
 * only writer of that snapshot), so it is a fallback behind the operator's own
 * draft rather than the primary source.
 */
function draftFromSnapshot(b: NonNullable<ResumeSignupDTO["business"]>): BusinessDraft {
  return {
    companyName: b.companyName ?? "",
    slug: b.slug ?? "",
    // The slug came back from the server, so it is already the value we want —
    // re-deriving it from the company name would silently overwrite a choice.
    slugTouched: Boolean(b.slug),
    // A snapshot only exists because a submit carrying acceptedTerms === true
    // reached the server. Making them re-tick it would be theatre.
    acceptedTerms: true,
    // Not part of the snapshot: it is a signup answer, saved on its own.
    cityState: "",
    // The look picked on the business page; the defaults for a snapshot that
    // predates it.
    brandColor: isBrandColor(b.brandColor) ? b.brandColor.toUpperCase() : DEFAULT_BRAND_COLOR,
    siteTheme: isSiteTheme(b.siteTheme) ? b.siteTheme : DEFAULT_SITE_THEME,
  };
}

/**
 * The draft as something safe to provision with, or null when it is not
 * complete enough to try.
 *
 * Null is not an error here — it is the signal that the tenant details have to
 * be recovered from a store or asked for again, which is exactly what
 * `continueToProvisioning` does with it.
 */
function tenantValuesFrom(d: BusinessDraft): TenantFormValues | null {
  const companyName = d.companyName.trim();
  const slug = normalizeSlugClient(d.slug);
  if (companyName.length < 2) return null;
  if (!checkSlugShape(slug).ok) return null;
  if (!d.acceptedTerms) return null;
  // "City and state" rides along when it is there, but never holds up a build:
  // a signup that started before the question existed has none.
  const cityState = normalizeCityState(d.cityState);
  return {
    companyName,
    slug,
    acceptedTerms: true,
    ...(cityState ? { cityState } : {}),
    // The look rides along too; the build defaults whatever is missing.
    ...lookOf(d),
  };
}

/**
 * The look picked on the business page, kept only when it is one the signup
 * offers (lib/signup-look.ts). Every place that rebuilds the tenant values
 * field by field spreads this in, or the pick is silently dropped.
 */
function lookOf(v: { brandColor?: unknown; siteTheme?: unknown }): Pick<TenantFormValues, "brandColor" | "siteTheme"> {
  return {
    ...(isBrandColor(v.brandColor) ? { brandColor: v.brandColor.toUpperCase() } : {}),
    ...(isSiteTheme(v.siteTheme) ? { siteTheme: v.siteTheme } : {}),
  };
}

/**
 * The provision body.
 *
 * `slug` IS sent, unlike the previous design. The operator picked it on the
 * account step and watched it come back available, so letting the server derive
 * its own from the company name would hand them a different address than the one
 * they chose. `signup-provision` validates and claims it, and answers SLUG_TAKEN
 * with suggestions if it lost a race — which the boot screen can now fix inline.
 */
function buildProvisionRequest(v: TenantFormValues): ProvisionRequest {
  return {
    companyName: v.companyName,
    slug: v.slug,
    acceptedTerms: v.acceptedTerms,
    // The look picked on the business page (lib/signup-look.ts).
    ...(v.brandColor ? { brandColor: v.brandColor } : {}),
    ...(v.siteTheme ? { siteTheme: v.siteTheme } : {}),
    tracking: readMetaSignals(),
    ...(v.ownerName ? { fullName: v.ownerName } : {}),
    // feat-021: "Skip for now". The server honours it only while the switch is on.
    ...(isCardSkipRequested() ? { skipCard: true } : {}),
  };
}

/**
 * Tell Meta's pixel a trial started, under the id the server used for its own
 * copy of the event, so the two count as one signup.
 *
 * Only ever called with the answer to a provision THIS tab submitted. A server
 * that says `null` has already counted this account (a repeat) or is not
 * counting it (a rehearsal); one that predates the field says nothing, and the
 * id is then built the way the server builds it. Never in the dev mock.
 */
async function reportStartTrial(res: ProvisionResponse): Promise<void> {
  if (isMockSignup()) return;
  // Google Ads "Trial started" (Neema's dev brief, 10 Dec v2): the server says whether to send it
  // and with which details (null for team/QA signups and opted-out visitors), card or skip alike.
  trackGoogleTrialStarted(res.googleTrial);
  // Neema, 6 Dec (replaces the 2 Dec rule): a skip IS a StartTrial, under the
  // id the server used for its copy. Neema's 10 Dec brief: it says
  // card_on_file:false (TrialNoCard is no longer sent). Adding the card later
  // sends AddPaymentInfo from the server, never a second StartTrial.
  if (res.cardSkipped) {
    try {
      const { data } = await getBrowserSupabase().auth.getSession();
      const user = data.session?.user;
      if (user) {
        // `null`: the server did not count it (a repeat, a rehearsal, or a
        // server from before this change), so the pixel does not either.
        if (res.startTrialEventId) {
          trackStartTrial(
            { eventId: res.startTrialEventId, userId: user.id, email: user.email ?? "" },
            res.metaTrial ?? { cardOnFile: false },
          );
        }
      }
    } catch {
      /* tracking never gets in the way */
    }
    return;
  }
  if (res.startTrialEventId === null) return;
  try {
    const { data } = await getBrowserSupabase().auth.getSession();
    const user = data.session?.user;
    if (!user) return;
    trackStartTrial(
      {
        eventId: res.startTrialEventId ?? `${user.id}_trial`,
        userId: user.id,
        email: user.email ?? "",
      },
      res.metaTrial ?? { cardOnFile: true },
    );
    captureSignup("signup_trial_started", {
      tenant_slug: res.slug,
      // Neema, 6 Dec: the mix of prepaid / debit / credit cards at signup.
      card_funding: res.cardFunding ?? "unknown",
      ...promoCodeProps(),
      ...(await heardAboutProps()),
    });
  } catch {
    /* tracking never gets in the way of the success screen */
  }
}

/**
 * The code the server put on this signup's subscription, once the card step
 * has asked (feat-019: someone keeping BF30 during New Year is reported as
 * BF30, not NEWYEAR20).
 */
let appliedSignupCode: string | null = null;

/**
 * The code this signup is using, for PostHog: the code the server applied when
 * known, else the running campaign's (NEWYEAR20 during New Year), else the
 * carried promo / referral code. Nothing when there is none.
 */
function promoCodeProps(): { promo_code?: string } {
  const code = appliedSignupCode ?? lastKnownOffer()?.campaign?.code ?? readReferralCodeFromDocument();
  return code ? { promo_code: code } : {};
}

/**
 * The PostHog properties for this account's answers, read from the server's
 * record so they are right on every path (a reload, another device, a Google
 * return).
 */
async function heardAboutProps(): Promise<{ heard_about?: HeardAbout; fleet_size?: FleetSize; city_state?: string }> {
  const meta = await fetchSignupMeta();
  const cityState = normalizeCityState(meta?.cityState);
  return {
    ...(isHeardAbout(meta?.heardAbout) ? { heard_about: meta.heardAbout } : {}),
    ...(isFleetSize(meta?.fleetSize) ? { fleet_size: meta.fleetSize } : {}),
    ...(cityState ? { city_state: cityState } : {}),
  };
}

/** Sets the answer on the PostHog person and records `signup_account_created`. */
async function reportAccountCreated(userId: string, method: "email" | "oauth"): Promise<void> {
  const props = await heardAboutProps();
  identifyAccount(userId, props);
  captureSignup("signup_account_created", { method, ...promoCodeProps(), ...props });
}

/**
 * An account now exists with a confirmed email and a session: the step before
 * the card. Tells Meta's pixel (`CompleteRegistration`) and PostHog, and ties
 * this browser's earlier page views to the account. Never in the dev mock.
 *
 * `holdPostHog` is for a Google signup that has not answered "How did
 * you hear about us?" yet. Meta is told now; PostHog waits for the answer, so
 * `signup_account_created` carries `heard_about` (see `submitAttribution`).
 */
async function reportRegistration(
  method: "email" | "oauth",
  { holdPostHog = false }: { holdPostHog?: boolean } = {},
): Promise<void> {
  if (isMockSignup()) return;
  try {
    const { data } = await getBrowserSupabase().auth.getSession();
    const user = data.session?.user;
    if (!user) return;
    trackRegistration({ userId: user.id, email: user.email ?? "" });
    // Google Ads "Signup started" (secondary, item 4): the account exists.
    trackGoogleSignupStarted({ userId: user.id, email: user.email ?? "" });
    if (!holdPostHog) await reportAccountCreated(user.id, method);
  } catch {
    /* tracking never gets in the way of the signup */
  }
}

/** PostHog's half of the report, once the question on its own screen is answered. */
async function reportAttributionAnswered(): Promise<void> {
  if (isMockSignup()) return;
  try {
    const { data } = await getBrowserSupabase().auth.getSession();
    const user = data.session?.user;
    if (!user) return;
    const provider = user.app_metadata?.provider;
    if (provider === "google" || provider === "apple") {
      await reportAccountCreated(user.id, "oauth");
    } else {
      // A password account already reported its creation when it was made.
      identifyAccount(user.id, await heardAboutProps());
    }
  } catch {
    /* tracking never gets in the way of the signup */
  }
}

// ---------------------------------------------------------------------------
// Provider
// ---------------------------------------------------------------------------

interface OnboardingProviderProps {
  children: React.ReactNode;
  /**
   * The live catalogue, handed down from the server-rendered pricing section.
   *
   * Defaulted to the hardcoded three so the provider still works anywhere it is
   * mounted without one. When it IS supplied, every price, name and fleet band
   * the dialog shows comes from here — the card the visitor clicked and the
   * dialog they land in are then reading the same row, which is the whole point
   * of passing it rather than letting the dialog resolve its own.
   */
  plans?: readonly SignupPlan[];
}

export function OnboardingProvider({
  children,
  plans = SIGNUP_PLANS,
}: OnboardingProviderProps) {
  const [state, dispatch] = useReducer(reducer, INITIAL_STATE);

  // Inside Instagram or Facebook's own browser Google refuses to sign anyone
  // in, so its button is hidden there and the email form is the way in
  // (Neema, 2026-11-25). Read after mount: the server has no user agent here.
  const [inApp, setInApp] = useState<string | null>(null);
  useEffect(() => {
    setInApp(inAppBrowser());
  }, []);

  // `signup_step_viewed` for the code and card screens (the account step logs
  // its own pages), so PostHog shows where people stop, not only what they finish.
  useEffect(() => {
    if (isMockSignup()) return;
    if (state.step === "verify") captureStepViewed(3);
    else if (state.step === "payment") captureStepViewed(5);
  }, [state.step]);
  const [isOpen, setIsOpen] = useState(false);
  /** See OnboardingShellValue.accountResumePage. */
  const [accountResumePage, setAccountResumePage] = useState<number | null>(null);
  const takeAccountResumePage = useCallback(() => setAccountResumePage(null), []);
  /**
   * The `?r=<token>` this page was opened with (Neema, 6 Dec 2026), read once
   * before anything rewrites the address. A token that another return (Google,
   * Stripe, an emailed link, `?fresh=1`) owns is ignored.
   */
  const resumeTokenRef = useRef<string | null | undefined>(undefined);
  if (resumeTokenRef.current === undefined && typeof window !== "undefined") {
    const params = new URLSearchParams(window.location.search);
    const marker = params.get("signup");
    const t = params.get(RESUME_PARAM);
    resumeTokenRef.current =
      isLeadTokenShape(t) && (!marker || marker === "start") && params.get(FRESH_START_PARAM) !== "1" ? t : null;
  }
  const [hasResumableSignup, setHasResumableSignup] = useState(false);
  const [resolving, setResolving] = useState(false);
  // A finished signup that signed in: the portal is opening (see hydrateFromResume).
  const [openingPortal, setOpeningPortal] = useState(false);
  const [planSwitchBlocked, setPlanSwitchBlocked] = useState<SignupPlanId | null>(null);
  const [accountMode, setAccountMode] = useState<AccountStepMode>("create");
  const [verifySentAt, setVerifySentAt] = useState<number | null>(null);
  /** See OnboardingShellValue.exitOfferSeen. Starts true so nothing flashes before the read. */
  const [exitOfferSeen, setExitOfferSeen] = useState(true);
  useEffect(() => {
    setExitOfferSeen(readExitOfferSeen());
  }, []);

  /**
   * The plan on screen was the visitor's own choice (a pricing card, "Change
   * plan"), rather than the default a "Start free trial" button opens on. Only
   * a default is moved by the fleet-size answer.
   */
  const planPickedRef = useRef(false);
  const setPlanPicked = useCallback((picked: boolean) => {
    planPickedRef.current = picked;
    try {
      if (picked) window.sessionStorage.setItem(PLAN_PICKED_KEY, "1");
      else window.sessionStorage.removeItem(PLAN_PICKED_KEY);
    } catch {
      /* storage blocked: this page still knows */
    }
  }, []);
  /** The fleet-size answer given on this page, for PostHog. */
  const fleetSizeRef = useRef<FleetSize | null>(null);

  /**
   * Remember the code screen in this browser (pending-verify.ts), so leaving to
   * read the email, a reload or a closed tab comes back to the code for the
   * same address rather than to an empty form. Called each time a code is sent.
   */
  const rememberCodeSent = useCallback(
    (account: { fullName: string; email: string }, planId: SignupPlanId) => {
      const sentAt = Date.now();
      setVerifySentAt(sentAt);
      writePendingVerify({ email: account.email, fullName: account.fullName, planId, sentAt });
    },
    [],
  );

  /*
   * `submitTenantDetails` needs `startPayment`, which is declared further down
   * this component — a const cannot be closed over before it exists. The ref is
   * assigned right after that declaration, and only ever read inside an async
   * handler, long after the first render has run.
   */
  const startPaymentRef = useRef<(() => Promise<void>) | null>(null);
  const [verifyError, setVerifyError] = useState<string | null>(null);

  // Async work reads state through this ref, never through the closure it was
  // created in: a poller created once must see the newest state on every tick.
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  });

  /** The passive hint read from app_metadata on mount. A hint — never proof of payment. */
  /**
   * The password, held ONLY between `signup-begin` and the verification code.
   *
   * With verification on, `signup-begin` creates the account UNCONFIRMED on
   * purpose — and GoTrue refuses a password sign-in for an unconfirmed address.
   * The old order signed in immediately after creating the account, so every
   * verified signup died on the first screen: the sign-in failed, the dialog
   * showed "An account already exists for this email", and the code screen was
   * never reached. Reproduced on a brand-new address on 2 Oct 2026, with one
   * signup-begin call in the log and no second attempt.
   *
   * So the sign-in moves to AFTER the code, which is the moment the address
   * becomes confirmed. A ref, not state: it is never rendered, never
   * serialised into a devtools snapshot, and cleared the moment it is spent.
   */
  const pendingPasswordRef = useRef<string | null>(null);
  /** The business values typed before the code; saved once a session exists. */
  const pendingTenantRef = useRef<TenantFormValues | null>(null);
  const resumeHintRef = useRef<ClientSignupMeta | null>(null);
  /** Where the flow carries on once "How did you hear about us?" is answered. */
  const afterAttributionRef = useRef<(() => void | Promise<void>) | null>(null);
  /**
   * Set once they have answered on this page. If saving failed, the server still
   * has no answer on record, and asking again would trap them on the question.
   */
  const attributionAnsweredRef = useRef(false);

  /**
   * The passive mount read itself, so `open()` can wait for it instead of
   * racing it. A returning user who presses Subscribe in the first few hundred
   * milliseconds would otherwise be treated as brand new.
   */
  const resumeProbeRef = useRef<Promise<void> | null>(null);
  const resumeProbeSettledRef = useRef(false);

  const pollTimerRef = useRef<number | null>(null);
  const pollBusyRef = useRef(false);
  const provisionSettledRef = useRef(false);
  const lastMilestoneCountRef = useRef(0);
  const lastMilestoneAtRef = useRef(0);
  const watchdogFiredAtRef = useRef<number | null>(null);
  const paymentIntentInFlightRef = useRef(false);
  /** A card-step request sent early, while signup-resume is still answering (prefetchIntent). */
  const earlyIntentRef = useRef<{ key: string; promise: Promise<PaymentIntentResponse> } | null>(null);
  const markPaidInFlightRef = useRef(false);

  /**
   * Set once a promo code has been refused or removed in this signup. Intents
   * then still go through the promo-aware function, with no code, so a draft
   * subscription minted with the old code is replaced rather than reused at
   * the discount.
   */
  const promoDroppedRef = useRef(false);

  /**
   * `continueToProvisioning`, reachable from code defined above it.
   *
   * The callbacks form a genuine cycle — `startPaymentInternal` needs to hand
   * off to provisioning when Stripe reports the plan is already paid for, and
   * `handleProvisionFailure` needs to hand back to `startPaymentInternal` on a
   * PAYMENT_REQUIRED — so one of the two edges has to go through a ref. This is
   * the one that does, because it is the rarer path and keeps the dependency
   * arrays of the common ones honest.
   */
  const continueToProvisioningRef = useRef<(() => Promise<void>) | null>(null);

  // -------------------------------------------------------------------------
  // Poller
  // -------------------------------------------------------------------------

  const stopPoller = useCallback(() => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  const settleSuccess = useCallback(
    (result: ProvisionResult) => {
      if (provisionSettledRef.current) return;
      provisionSettledRef.current = true;
      stopPoller();
      // The tenant exists; the local draft has no job left. The `user_metadata`
      // copy is left in place — clearing it would cost a GoTrue round trip on
      // the success screen to delete three values the operator typed about their
      // own business, and `signup-provision` is idempotent, so a stale copy can
      // only ever re-describe the tenant it already built.
      clearTenantDraft();
      // A promo / referral code has done its job once the operator exists: the
      // landing page must not keep offering it to them on this browser.
      clearReferralCodeInDocument();
      // The resume token is spent (the server refuses it from now on): off the
      // address, and the next signup on this browser gets a new one.
      hideResumeToken();
      forgetLead();
      dispatch({ type: "result", result });
      dispatch({
        type: "provisioning",
        patch: {
          // Success means all eight landed; the poller may simply have missed the
          // last tick, and showing 7/8 next to "You're live." would be a lie.
          completed: [...PROVISION_MILESTONES],
          phase: "succeeded",
          failure: null,
        },
      });
      dispatch({ type: "goto", step: "done" });
    },
    [stopPoller],
  );

  // True while this tab's own provision request is unanswered.
  const provisionRequestRef = useRef(false);
  const readySeenAtRef = useRef<number | null>(null);

  const pollOnce = useCallback(async () => {
    // Never stack reads: on a slow connection a 1.5 s interval would otherwise
    // queue requests faster than they resolve.
    if (pollBusyRef.current) return;
    pollBusyRef.current = true;
    try {
      const meta = await fetchSignupMeta();
      if (meta) {
        const completed = sanitiseMilestones(meta.milestones);
        if (completed.length !== lastMilestoneCountRef.current) {
          lastMilestoneCountRef.current = completed.length;
          lastMilestoneAtRef.current = Date.now();
          dispatch({ type: "milestones", completed });
        }
        // The card's type lands early in the build, so a prepaid note can show
        // while the portal is still being built.
        if (isCardFunding(meta.cardFunding) && stateRef.current.payment.cardFunding !== meta.cardFunding) {
          dispatch({ type: "payment", patch: { cardFunding: meta.cardFunding } });
        }

        // The poller is authoritative for SUCCESS only. It deliberately does not
        // act on `status === "failed"`: after a retry the blob still says
        // "failed" until the server rewrites it, and a stale read would kill a
        // run that is going fine. Failures come from the fetch, or the watchdog.
        if (meta.status === "provisioned") {
          const result = resultFromMeta(meta);
          // Our own request is about to answer with the same thing, plus what the
          // ads need to count this trial: give it a moment before going in.
          const waited = readySeenAtRef.current === null ? 0 : Date.now() - readySeenAtRef.current;
          readySeenAtRef.current ??= Date.now();
          if (result && (!provisionRequestRef.current || waited > READY_GRACE_MS)) {
            settleSuccess(result);
            return;
          }
        }
      }

      if (
        !provisionSettledRef.current &&
        lastMilestoneAtRef.current > 0 &&
        Date.now() - lastMilestoneAtRef.current > STALL_MS
      ) {
        if (watchdogFiredAtRef.current === null) {
          watchdogFiredAtRef.current = Date.now();
          dispatch({
            type: "provisioning",
            patch: {
              phase: "failed",
              failure: {
                code: "INTERNAL",
                message: STALL_MESSAGE,
                // The boot screen uses this to show the stall copy instead of
                // the generic "something went wrong on our end".
                detail: { watchdog: true },
              },
            },
          });
        } else if (Date.now() - watchdogFiredAtRef.current > STALL_GRACE_MS) {
          stopPoller();
        }
      }
    } catch (e) {
      // One failed poll is not a failed provision. The watchdog covers a poller
      // that can never read again.
      console.warn("[onboarding] milestone poll failed", e);
    } finally {
      pollBusyRef.current = false;
    }
  }, [settleSuccess, stopPoller]);

  const startPoller = useCallback(() => {
    stopPoller();
    // Read immediately — waiting a full interval for the first frame makes the
    // boot screen look stuck before it has even started.
    void pollOnce();
    pollTimerRef.current = window.setInterval(() => {
      void pollOnce();
    }, POLL_INTERVAL_MS);
  }, [pollOnce, stopPoller]);

  useEffect(() => stopPoller, [stopPoller]);

  // -------------------------------------------------------------------------
  // Session-loss recovery, shared by every authenticated call
  // -------------------------------------------------------------------------

  const handleSessionLoss = useCallback((e: OnboardingError) => {
    const email = stateRef.current.account?.email ?? resumeHintRef.current?.email ?? "";
    stopPoller();
    dispatch({ type: "provisioning", patch: { phase: "idle" } });
    dispatch({ type: "goto", step: "account" });
    if (email) {
      dispatch({ type: "signInPrompt", prompt: { email, reason: "SESSION_LOST" } });
    }
    dispatch({ type: "error", error: e });
    setIsOpen(true);
  }, [stopPoller]);

  // -------------------------------------------------------------------------
  // Payment intent
  // -------------------------------------------------------------------------

  /** What the card step asks for: the plan, and the code this visitor carries. */
  const intentRequest = useCallback((planId: SignupPlanId): PaymentIntentRequest => {
    const carried = readReferralCodeFromDocument();
    return { planId, ...(carried ? { promoCode: carried } : promoDroppedRef.current ? { promoCode: null } : {}) };
  }, []);

  /**
   * Ask for the card step while `signup-resume` is still deciding, instead of
   * after it. Only for an account that is plainly heading for the card: the
   * answer is picked up by `startPaymentInternal` when it asks the same thing,
   * and dropped otherwise. The function re-uses the signup's open subscription,
   * so asking early never makes a second one.
   */
  const prefetchIntent = useCallback(
    (planId: SignupPlanId) => {
      const request = intentRequest(planId);
      const promise = signupPaymentIntent(request);
      // Read (and handled) by startPaymentInternal; never an unhandled rejection.
      promise.catch(() => undefined);
      earlyIntentRef.current = { key: JSON.stringify(request), promise };
    },
    [intentRequest],
  );

  const startPaymentInternal = useCallback(
    /**
     * `carryError` is the banner the user must still be able to read once the
     * new intent has landed.
     *
     * Minting an intent normally clears the step's error, and it has to: the
     * previous attempt's decline is not about the card form we are about to
     * render. But two callers arrive here BECAUSE something went wrong with the
     * money — an expired PaymentIntent, or a provision refused for
     * PAYMENT_REQUIRED — and both need the explanation to survive. Dispatching
     * the error before calling this does not work: the clear below runs in the
     * same React batch and wins, so the user is silently dropped onto a fresh
     * card form having been told nothing.
     */
    async (planId: SignupPlanId | null, carryError: OnboardingError | null = null) => {
      if (!planId) {
        dispatch({ type: "error", error: err("PLAN_UNKNOWN") });
        return;
      }
      // Safe to return silently: the in-flight call owns `busy` and always
      // clears it in its own `finally`, so a hand-off from `submitAccount`
      // (which deliberately leaves `busy` set) is still resolved by the runner
      // that is already going. There is no reachable state where this ref is
      // true with nothing running.
      if (paymentIntentInFlightRef.current) return;
      paymentIntentInFlightRef.current = true;
      dispatch({ type: "busy", busy: true });
      dispatch({ type: "error", error: carryError });
      // Drop any stale secret first: Elements must never be mounted against an
      // intent we are about to replace.
      dispatch({ type: "payment", patch: { clientSecret: null } });
      try {
        // A Drive247 promo / referral code the visitor carries: the /r/{code}
        // cookie, which survives the Google and Stripe redirects. During Black
        // Friday it is always BF30 (lib/black-friday.ts), worked out here rather
        // than written to the cookie, so it stops by itself when the offer ends.
        // feat-002: the carried code (a referral or an ad's ?promo=) goes as
        // is. The SERVER applies a running campaign itself and still credits a
        // carried referral, so nothing here decides which code wins.
        const carried = readReferralCodeFromDocument();
        let promoNotice: string | null = null;
        let res: PaymentIntentResponse;
        const request = intentRequest(planId);
        const early = earlyIntentRef.current;
        earlyIntentRef.current = null;
        try {
          res = await (early?.key === JSON.stringify(request) ? early.promise : signupPaymentIntent(request));
        } catch (e) {
          // A code that can't be used never blocks the signup: forget it, say
          // why, and carry on at the full price.
          const refused = toOnboardingError(e);
          if (!carried || refused.code !== "PROMO_INVALID") throw e;
          clearReferralCodeInDocument();
          promoDroppedRef.current = true;
          const reason = refused.detail?.reason;
          promoNotice = `${promoRejectionText(typeof reason === "string" ? reason : null)} You're subscribing at the full price.`;
          res = await signupPaymentIntent({ planId, promoCode: null });
        }
        if (res.alreadyPaid) {
          // They already hold a live subscription for this plan (a resume, or a
          // second tab that paid). Skip the card form entirely.
          dispatch({
            type: "payment",
            patch: {
              stripeCustomerId: res.stripeCustomerId,
              stripeSubscriptionId: res.stripeSubscriptionId,
              publishableKey: res.publishableKey,
              clientSecret: null,
              mode: res.mode,
              paid: true,
              amountDueCents: null,
              promo: null,
              promoNotice: null,
            },
          });
          // Nothing left to collect and nothing left to charge — go straight to
          // building. `continueToProvisioning` finds the tenant details (state,
          // localStorage, or user_metadata) and asks for them again only if all
          // three are empty.
          void continueToProvisioningRef.current?.();
          return;
        }
        appliedSignupCode = res.promo?.displayCode ?? null;
        dispatch({
          type: "payment",
          patch: {
            stripeCustomerId: res.stripeCustomerId,
            stripeSubscriptionId: res.stripeSubscriptionId,
            clientSecret: res.clientSecret,
            publishableKey: res.publishableKey,
            mode: res.mode,
            paid: false,
            // What Stripe's first invoice asks for, shown only when a code
            // changed it; otherwise the step shows the plan price as before.
            amountDueCents: res.promo ? res.amountCents : null,
            promo: res.promo ?? null,
            promoNotice,
            intentType: res.intentType ?? "payment",
            trialDays: res.trialDays ?? 0,
            trialEndsAt: res.trialEndsAt ?? null,
            bill: res.bill ?? null,
          },
        });
      } catch (e) {
        const error = toOnboardingError(e);
        if (isSessionLoss(error)) {
          handleSessionLoss(error);
        } else if (error.code === "ALREADY_PROVISIONED") {
          // Another tab — or an earlier session on another device — finished the
          // whole signup while this one was sitting on the card form. There is
          // nothing left to pay for, and the banner alone would strand the user
          // on a payment step with no forward action, so read the finished
          // result out of app_metadata and show the success panel instead.
          const finished = resultFromMeta(await fetchSignupMeta());
          if (finished) {
            settleSuccess(finished);
          } else {
            // Metadata says provisioned but is missing the URLs we would need to
            // hand them over. The banner is then the honest answer.
            dispatch({ type: "error", error });
          }
        } else {
          dispatch({ type: "error", error });
        }
      } finally {
        paymentIntentInFlightRef.current = false;
        dispatch({ type: "busy", busy: false });
      }
    },
    [handleSessionLoss, intentRequest, settleSuccess],
  );

  // -------------------------------------------------------------------------
  // Provisioning
  // -------------------------------------------------------------------------

  const handleProvisionFailure = useCallback(
    (error: OnboardingError) => {
      // A poller success already won the race — the server finished, our fetch
      // just died on the way back. Say nothing.
      if (provisionSettledRef.current) return;

      switch (error.code) {
        case "ALREADY_PROVISIONED": {
          const inline = resultFromDetail(error.detail);
          if (inline) {
            settleSuccess(inline);
            return;
          }
          // The server says it is done but did not hand us the result inline.
          // The metadata blob has everything; the poller will pick it up on its
          // next tick, so simply keep going rather than showing a failure.
          return;
        }
        case "PROVISION_IN_PROGRESS":
          // Edge case 19: another tab owns the write. Show NOTHING — the poller
          // converges both tabs onto the same success panel. Left unsettled on
          // purpose so the watchdog still protects us if that tab dies.
          return;
        case "PAYMENT_EXPIRED":
        case "PAYMENT_REQUIRED": {
          // Their money state cannot support provisioning. The only useful place
          // to be is the payment step, with a fresh (idempotent) intent.
          provisionSettledRef.current = true;
          stopPoller();
          dispatch({ type: "provisioning", patch: { phase: "idle", failure: null } });
          dispatch({ type: "goto", step: "payment" });
          dispatch({ type: "error", error });
          setIsOpen(true);
          // The banner ALSO travels with the request. Dispatching it here is not
          // enough on its own: `startPaymentInternal` clears the step error
          // before its first await, in this same React batch, so the user would
          // be dropped onto a fresh card form having been told nothing about
          // why. (The dispatch above still matters for the one path that never
          // reaches that clear — a request already in flight.)
          void startPaymentInternal(stateRef.current.planId, error);
          return;
        }
        case "UNAUTHENTICATED":
        case "SESSION_LOST": {
          provisionSettledRef.current = true;
          handleSessionLoss(error);
          return;
        }
        default: {
          // PAYMENT_INCOMPLETE lands here deliberately: a `processing` payment
          // may simply need a few more seconds, and "Try again" re-runs a
          // provision that re-checks Stripe and never re-charges.
          provisionSettledRef.current = true;
          stopPoller();
          dispatch({ type: "provisioning", patch: { phase: "failed", failure: error } });
        }
      }
    },
    [handleSessionLoss, settleSuccess, startPaymentInternal, stopPoller],
  );

  /**
   * One provisioning attempt. `body === null` means "watch only": we know a
   * provision is under way (a second tab, or a session resumed straight into the
   * provisioning state) and must not issue a competing write.
   *
   * Safe to call repeatedly. `signup-provision` is idempotent — it returns the
   * existing tenant when one exists and never touches Stripe money — so the
   * retry button can be pressed as often as the user likes.
   */
  const runProvision = useCallback(
    async (body: ProvisionRequest | null, sent?: ReturnType<typeof signupProvision>) => {
      provisionSettledRef.current = false;
      watchdogFiredAtRef.current = null;
      readySeenAtRef.current = null;
      // A watch-only run is joining a provision already in progress, so the
      // milestones we already know about stay on screen; a real (re)submit
      // restarts the list from the top, which is what edge case 17 describes.
      const keep = body === null ? stateRef.current.provisioning.completed : [];
      lastMilestoneCountRef.current = keep.length;
      lastMilestoneAtRef.current = Date.now();
      dispatch({
        type: "provisioning",
        patch: { phase: "running", failure: null, completed: keep, activeSince: Date.now() },
      });
      startPoller();

      if (!body) return;

      provisionRequestRef.current = true;
      try {
        const res = await (sent ?? signupProvision(body));
        if (isCardFunding(res.cardFunding)) {
          dispatch({ type: "payment", patch: { cardFunding: res.cardFunding } });
        }
        void reportStartTrial(res);
        settleSuccess({
          tenantId: res.tenantId,
          slug: res.slug,
          companyName: res.companyName,
          portalUrl: stripTrailingSlash(res.portalUrl),
          bookingUrl: stripTrailingSlash(res.bookingUrl),
          portalSignInUrl: res.portalSignInUrl,
          contentSeeded: res.contentSeeded,
        });
      } catch (e) {
        handleProvisionFailure(toOnboardingError(e));
      } finally {
        provisionRequestRef.current = false;
      }
    },
    [handleProvisionFailure, settleSuccess, startPoller],
  );

  /**
   * The single door from "paid" to "building".
   *
   * There is no business step to pass through any more, so every caller that
   * used to send the operator to one — the payment step finishing, and a resume
   * that lands on the server's `business` step — comes here instead. It has one
   * job: find the tenant details, then start the provision.
   *
   * Three places are tried, in order of trustworthiness:
   *   1. React state, which is where they are on the happy path (the operator
   *      typed them on the account step minutes ago and never left the tab);
   *   2. `localStorage`, which survives a refresh and the Stripe redirect;
   *   3. the operator's own `user_metadata`, which survives a device switch.
   *
   * If all three come back empty — which needs a mid-payment device switch AND a
   * failed metadata write — the account step is dropped into `tenant` mode and
   * asks for the three fields again. That is the honest answer: the alternative
   * is inventing a business name for someone who has already been charged.
   */
  const continueToProvisioning = useCallback(async () => {
    const inState = tenantValuesFrom(stateRef.current.business);
    const values = inState ?? (await resolveTenantDraft());

    if (!values) {
      console.warn("[onboarding] paid signup with no tenant draft — asking again");
      setAccountMode("tenant");
      // `resumeTo`, not `goto`: this is not user navigation and must not be
      // policed by ALLOWED_TRANSITIONS, which cannot express "backwards, but
      // only to re-collect something we lost".
      dispatch({ type: "resumeTo", step: "account" });
      setIsOpen(true);
      return;
    }

    if (!inState) dispatch({ type: "business", patch: draftToBusiness(values) });
    // Asked for BEFORE the screen changes: hiding the landing page behind the
    // build screen can hold the browser for a second, and the build would only
    // start after it.
    const body = buildProvisionRequest(values);
    if (!isMockSignup()) void warmPortal(body.slug);
    const sent = signupProvision(body);
    sent.catch(() => undefined); // read, and handled, by runProvision
    await new Promise((r) => window.setTimeout(r, REQUEST_HEAD_START_MS));
    dispatch({ type: "resumeTo", step: "provisioning" });
    await runProvision(body, sent);
  }, [runProvision]);

  /**
   * Kept in an effect rather than assigned during render: writing a ref while
   * rendering is exactly what React asks you not to do, and there is no need to
   * here. Every caller that reads this ref is either a click handler or an async
   * continuation of one, so it cannot run before mount effects have flushed.
   */
  useEffect(() => {
    continueToProvisioningRef.current = continueToProvisioning;
  }, [continueToProvisioning]);

  // -------------------------------------------------------------------------
  // Resume
  // -------------------------------------------------------------------------

  const hydrateFromResume = useCallback(
    (dto: ResumeSignupDTO, requestedPlanId: SignupPlanId, opts: { passwordFirst?: boolean } = {}) => {
      // Once money has moved the plan is fixed. Before that, the user is free to
      // click a different card and we re-mint the intent for it (edge case 28).
      const planLocked =
        dto.paid ||
        // The server still calls the paid-but-unbuilt state "business" — that
        // is its own step name, not ours, and renaming it would mean redeploying
        // `signup-resume`. It maps onto `provisioning` here.
        dto.resumeStep === "business" ||
        dto.resumeStep === "provisioning" ||
        dto.resumeStep === "done";
      const planId = planLocked ? dto.planId : requestedPlanId;
      if (planLocked && dto.planId !== requestedPlanId) {
        setPlanSwitchBlocked(requestedPlanId);
      }

      dispatch({ type: "setPlan", planId });
      dispatch({ type: "setAccount", account: { fullName: dto.fullName, email: dto.email } });
      dispatch({ type: "signInPrompt", prompt: null });
      dispatch({
        type: "payment",
        patch: {
          stripeCustomerId: dto.stripeCustomerId,
          stripeSubscriptionId: dto.stripeSubscriptionId,
          mode: dto.mode,
          paid: dto.paid,
          clientSecret: null,
          publishableKey: null,
        },
      });
      if (dto.business) {
        dispatch({ type: "business", patch: draftFromSnapshot(dto.business) });
      }
      const milestones = sanitiseMilestones(dto.milestones);
      if (milestones.length) {
        dispatch({ type: "milestones", completed: milestones });
      }
      if (isCardFunding(dto.result?.cardFunding)) {
        dispatch({ type: "payment", patch: { cardFunding: dto.result.cardFunding } });
      }
      if (dto.result) {
        dispatch({
          type: "result",
          result: {
            tenantId: dto.result.tenantId,
            slug: dto.result.slug,
            companyName: dto.result.companyName,
            portalUrl: stripTrailingSlash(dto.result.portalUrl),
            bookingUrl: stripTrailingSlash(dto.result.bookingUrl),
            portalSignInUrl: dto.result.portalSignInUrl,
            contentSeeded: dto.result.contentSeeded,
          },
        });
      }
      dispatch({ type: "resumed", resumed: true });

      // `resumeTo`, not `goto` — the server has re-verified this against Stripe
      // and is authoritative. `goto` is policed by ALLOWED_TRANSITIONS, which
      // does not permit account -> business/provisioning/done, so every one of
      // these except "payment" was silently refused and left a returning tenant
      // on the create-account form.
      switch (dto.resumeStep) {
        case "payment":
          // Left on the password screen: it comes before the card, so the
          // portal never opens on a login nobody knows (signup-stand-in.ts).
          if (opts.passwordFirst) {
            setAccountMode("password");
            dispatch({ type: "resumeTo", step: "account" });
            break;
          }
          dispatch({ type: "resumeTo", step: "payment" });
          void startPaymentInternal(planId);
          break;
        case "business":
          // Paid, and no provision currently in flight. There is nothing left to
          // ask, so this goes straight to building — or, if the tenant details
          // are genuinely unrecoverable, to the `tenant` recovery form.
          void continueToProvisioning();
          break;
        case "provisioning":
          // The server believes a provision is under way. Watch, do not write.
          dispatch({ type: "resumeTo", step: "provisioning" });
          void runProvision(null);
          break;
        case "done": {
          const portalUrl = dto.result?.portalUrl ? stripTrailingSlash(dto.result.portalUrl) : null;
          if (portalUrl && /^https:\/\//.test(portalUrl)) {
            // Hamza, 22 Dec: straight to the portal, with "Checking your setup"
            // kept on screen (no build screen in between), and a one-time
            // sign-in made at this moment, so no other resume can cancel it.
            setOpeningPortal(true);
            void openPortalSignedIn(portalUrl, dto.email ?? "");
            break;
          }
          dispatch({ type: "resumeTo", step: "done" });
          dispatch({ type: "provisioning", patch: { phase: "succeeded" } });
          break;
        }
        case "account":
        default:
          dispatch({ type: "resumeTo", step: "account" });
          break;
      }
    },
    [continueToProvisioning, runProvision, startPaymentInternal],
  );

  const resolveResume = useCallback(
    /**
     * `freshMeta` is the signup blob read a moment ago by a sign-in on this same
     * load. With it, the card step is asked for alongside `signup-resume`.
     */
    async (requestedPlanId: SignupPlanId, freshMeta: ClientSignupMeta | null = null) => {
      setResolving(true);
      dispatch({ type: "goto", step: "account" });
      earlyIntentRef.current = null;
      try {
        const resuming = signupResume();
        if (
          freshMeta &&
          freshMeta.status !== "paid" &&
          freshMeta.status !== "provisioning" &&
          freshMeta.status !== "provisioned" &&
          hasCompleteAttribution(freshMeta) &&
          !(await passwordStillPending())
        ) {
          prefetchIntent(requestedPlanId);
        }
        const { signup } = await resuming;
        if (!signup) {
          // A session exists but carries no signup blob — a stray auth user who
          // signed in (edge case 4). There is no server-side path to start a
          // signup on an account that already exists, so free the session and
          // put them back on the create-account form with an explanation.
          await getBrowserSupabase().auth.signOut();
          resumeHintRef.current = null;
          setHasResumableSignup(false);
          dispatch({ type: "goto", step: "account" });
          dispatch({ type: "error", error: err("SIGNUP_NOT_FOUND") });
          return;
        }

        // Still on the random stand-in password the account was created with
        // (they left on the password screen): that screen is asked again first.
        const passwordFirst =
          signup.resumeStep === "payment" && !signup.paid && (await passwordStillPending());

        // Heading for the card with no phone number on record: a Google signup
        // that closed the question screen and came back, or a signup from before
        // the phone became required (2026-11-24). Ask once, then carry on. "How
        // did you hear about us?" stays optional and never stops anyone here.
        // (No longer asked: "How did you hear about us?" and the phone are not
        // part of signup any more, Neema, 20 Dec, item 2.)

        hydrateFromResume(signup, requestedPlanId, { passwordFirst });
      } catch (e) {
        const error = toOnboardingError(e);
        if (isSessionLoss(error)) {
          handleSessionLoss(error);
        } else {
          dispatch({ type: "goto", step: "account" });
          dispatch({ type: "error", error });
        }
      } finally {
        setResolving(false);
      }
    },
    [handleSessionLoss, hydrateFromResume, prefetchIntent],
  );

  /**
   * Passive resume detection — §1.9. Runs once per mount, makes exactly one
   * GoTrue read, opens nothing and shows nothing. Everything it learns is a hint
   * that `open()` turns into an authoritative answer via `signup-resume`.
   */
  useEffect(() => {
    let cancelled = false;
    const probe = (async () => {
      try {
        const meta = await fetchSignupMeta();
        if (cancelled || !meta) return;
        resumeHintRef.current = meta;
        if (meta.status === "provisioned") {
          const result = resultFromMeta(meta);
          if (result) {
            dispatch({ type: "result", result });
            dispatch({
              type: "provisioning",
              patch: { phase: "succeeded", completed: [...PROVISION_MILESTONES] },
            });
          }
          if (meta.fullName && meta.email) {
            dispatch({
              type: "setAccount",
              account: { fullName: meta.fullName, email: meta.email },
            });
          }
        }
        setHasResumableSignup(meta.status !== "provisioned");
      } catch (e) {
        // Edge case 38: a missing NEXT_PUBLIC_SUPABASE_* pair throws here. The
        // pricing section is static and must still render — only pressing
        // Subscribe is allowed to fail, and it fails with a banner.
        console.warn("[onboarding] resume detection unavailable", e);
      } finally {
        // Settled either way — a failed probe is an answer ("we could not
        // find a signup"), and `open()` must not wait on it forever.
        resumeProbeSettledRef.current = true;
      }
    })();
    resumeProbeRef.current = probe;
    void probe;
    return () => {
      cancelled = true;
    };
  }, []);

  // -------------------------------------------------------------------------
  // Public actions
  // -------------------------------------------------------------------------

  /**
   * `picked` is false only for the "Start free trial" buttons outside the
   * pricing grid, which open on the entry plan without anyone choosing it; the
   * fleet-size answer may then move it. Everything else that opens the signup
   * is a plan the visitor chose (or chose before a refresh).
   */
  const openSignup = useCallback(
    (planId: SignupPlanId, picked: boolean) => {
      if (stateRef.current.step === "plan") setPlanPicked(picked);
      setPlanSwitchBlocked(null);
      setIsOpen(true);
      if (!isMockSignup()) {
        captureSignup("signup_opened", { plan: planId, in_app_browser: Boolean(inAppBrowser()), ...promoCodeProps() });
      }

      const current = stateRef.current;

      // Already finished: their portal, signed in. The saved result carries no
      // sign-in link, so without a fresh one they met the portal's own sign-in
      // page, asking for a password a new owner never set (Hamza, 22 Dec).
      if (current.result) {
        dispatch({ type: "setPlan", planId: current.planId ?? planId });
        if (current.step !== "done" && /^https:\/\//.test(current.result.portalUrl)) {
          setOpeningPortal(true);
          dispatch({ type: "resumeTo", step: "account" });
          void openPortalSignedIn(current.result.portalUrl, current.account?.email ?? "");
          return;
        }
        dispatch({ type: "goto", step: "done" });
        return;
      }

      // Mid-flow in this page session: reopen exactly where they were. No network.
      if (current.step !== "plan") {
        if (current.payment.paid && current.planId && current.planId !== planId) {
          setPlanSwitchBlocked(planId);
        } else if (
          current.planId !== planId &&
          current.step === "payment" &&
          !current.payment.paid
        ) {
          // Edge case 28 — plan change before paying. The server cancels the old
          // incomplete subscription so two live subscriptions are impossible.
          dispatch({ type: "setPlan", planId });
          void startPaymentInternal(planId);
        }
        return;
      }

      dispatch({ type: "setPlan", planId });

      // A name typed into the landing page's closing section. Only fills an
      // empty field, and the web address follows it exactly as if it had been
      // typed here (`slugTouched` stays false). A resume that hydrates the draft
      // from the server still overwrites it, which is the right way round.
      const prefill = takeSignupPrefill();
      if (prefill && !current.business.companyName.trim()) {
        dispatch({
          type: "business",
          patch: {
            companyName: prefill,
            slug: deriveSlugFromCompanyName(prefill),
            slugTouched: false,
          },
        });
      }

      /**
       * Resume, or start fresh?
       *
       * The mount hint alone is the wrong test. It is null in two cases that
       * both MUST resume: someone who created their account earlier in this
       * same page session (the hint is only ever written at mount and by a
       * manual sign-in), and a returning user who pressed Subscribe before the
       * mount read resolved. Both were being dropped onto "Create account" —
       * which, for the first, means a customer whose card is already charged is
       * asked to sign up again, burns one of their three `signup-begin`
       * attempts per hour and gets a 409 for their trouble.
       *
       * So: any local evidence that a signup exists routes through
       * `signup-resume`, which is the only authority on which step they belong
       * on and will put them back on the account form itself if it disagrees.
       */
      const decide = () => {
        const s = stateRef.current;
        if (resumeHintRef.current || s.account || s.payment.stripeSubscriptionId) {
          void resolveResume(planId);
          return;
        }
        dispatch({ type: "goto", step: "account" });
      };

      if (!resumeProbeSettledRef.current && resumeProbeRef.current) {
        // Show the dialog's "Checking your setup" state rather than guessing.
        setResolving(true);
        dispatch({ type: "goto", step: "account" });
        void resumeProbeRef.current.finally(() => {
          setResolving(false);
          decide();
        });
        return;
      }
      decide();
    },
    [resolveResume, setPlanPicked, startPaymentInternal],
  );

  const open = useCallback((planId: SignupPlanId) => openSignup(planId, true), [openSignup]);

  /**
   * The other end of the `return_url` the payment step hands Stripe
   * (`/?signup=resume`).
   *
   * That redirect is not expected to happen — the subscription is created
   * card-only and confirmed with `redirect: "if_required"`, so 3-D Secure runs
   * inside Stripe's iframe. But `confirmParams.return_url` is mandatory, and if
   * Stripe ever does use it the user comes back to a marketing page with a paid
   * subscription, a live session and no dialog on screen. Without this they would
   * have to guess that pressing Subscribe again is what resumes them.
   *
   * Runs after the passive detection above has had a chance to populate
   * `resumeHintRef`, which is what supplies the plan. The parameter is stripped
   * with `replaceState` so a refresh does not re-open the dialog, and nothing
   * happens at all when there is no resumable signup.
   */
  useEffect(() => {
    if (!hasResumableSignup) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("signup") !== "resume") return;

    params.delete("signup");
    const query = params.toString();
    window.history.replaceState(
      null,
      "",
      `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`,
    );

    const hinted = resumeHintRef.current?.planId;
    // `signup-resume` is authoritative about the plan; this only decides which
    // card the user is treated as having pressed, so an unrecognised id falls
    // back to the highlighted tier rather than blocking the recovery.
    //
    // `isSignupPlanId` rather than a cast: the hint comes from app_metadata,
    // which is server-written but still just JSON, and `open()` types its
    // argument as the literal union.
    const planId = isSignupPlanId(hinted) ? hinted : entryPlanId(plans);
    open(planId);
  }, [hasResumableSignup, open, plans]);

  /**
   * The other end of "Continue with Google".
   *
   * Google sends the browser back to `?signup=google&code=…` — a completely
   * fresh page load, no React state, and (deliberately) a Supabase client with
   * `detectSessionInUrl: false`, so nothing has consumed that code yet. This is
   * the only place that does, and only for a URL carrying our own marker.
   *
   * Then the piece that has no equivalent on the password path:
   * `signup-begin-oauth`. Google created the `auth.users` row, so nothing has
   * written `app_metadata.d247_signup` — and every later endpoint keys off that
   * blob and would answer SIGNUP_NOT_FOUND without it. That call stamps it.
   *
   * `signup-begin` cannot do this job. It CREATES the user and hard-requires a
   * password; a user who already exists is refused with EMAIL_EXISTS_SIGN_IN by
   * its "auth user with no profile" probe.
   */
  const completeGoogleReturn = useCallback(
    async (code: string | null, oauthError: string | null) => {
      const pending = readPendingOauth();
      if (!pending && !code && !oauthError) return;

      setIsOpen(true);
      setResolving(true);
      try {
        if (oauthError) {
          clearPendingOauth();
          console.error("[onboarding] Google returned an error:", oauthError);
          dispatch({ type: "goto", step: "account" });
          dispatch({ type: "error", error: err("SIGN_IN_FAILED") });
          return;
        }

        if (code) {
          const { error: exchangeError } =
            await getBrowserSupabase().auth.exchangeCodeForSession(code);
          if (exchangeError) {
            clearPendingOauth();
            console.error("[onboarding] code exchange failed", exchangeError);
            dispatch({ type: "goto", step: "account" });
            dispatch({ type: "error", error: err("SESSION_LOST") });
            return;
          }
        }

        if (!pending) {
          // A session may well exist now, but we do not know which plan they
          // chose or what they called their business. Falling back to the plain
          // resume path is the only honest move — it asks the server.
          console.warn("[onboarding] Google return with no stashed handoff");
          return;
        }

        dispatch({ type: "setPlan", planId: pending.planId });
        dispatch({ type: "business", patch: draftToBusiness(pending.values) });

        const typedCityState = normalizeCityState(pending.values.cityState);
        await signupBeginOauth({
          planId: pending.planId,
          tracking: readMetaSignals(),
          adSource: readSignupSource(),
          ...(pending.attribution ?? {}),
          ...(typedCityState ? { cityState: typedCityState } : {}),
        });
        // Only now — the draft is worth keeping only against a signup that
        // actually exists.
        await saveTenantDraft(pending.values);
        clearPendingOauth();

        let meta = await fetchSignupMeta();
        // A returning Google user is not stamped again, so an answer they gave
        // before pressing the button still has to be saved.
        if (!hasCompleteAttribution(meta) && pending.attribution) {
          await signupSaveAttribution(pending.attribution).catch((e) =>
            console.warn("[onboarding] could not save the signup answer", e),
          );
          meta = await fetchSignupMeta();
        }
        resumeHintRef.current = meta;
        setHasResumableSignup(true);
        // The card step greets them by name ("Last step, Hamza"); the Google
        // path never set the account, so it said just "Last step".
        if (meta?.fullName && meta?.email) {
          dispatch({ type: "setAccount", account: { fullName: meta.fullName, email: meta.email } });
        }

        void reportRegistration("oauth");

        const carryOn = async () => {
          /*
           * ASK FOR THE BUSINESS BEFORE THE CARD.
           *
           * A Google signup can now start without the company name and web
           * address — that is the whole point of the button. The server would
           * answer `payment` for a freshly stamped signup, and paying first would
           * leave `signup-provision` with nothing to name the tenant after.
           *
           * `tenant` mode renders the account step as just those two fields plus
           * the terms, which is exactly the screen this flow needs. It is the same
           * mode the post-payment recovery path uses; the difference is only that
           * nothing has been charged yet, and `submitTenantDetails` branches on
           * that.
           *
           * "City and state" is asked on that same screen, so someone who typed
           * the business before pressing the button but not the city still
           * sees it once.
           */
          // This Google account already has a business that is set up: open it.
          // Asking for a business name here threw the answer away (found on
          // ray2, 28 Nov), as one account has one business.
          if (meta?.status === "provisioned" && meta.tenantId) {
            await resolveResume(stateRef.current.planId ?? pending.planId);
            return;
          }
          const cityStateKnown = Boolean(typedCityState || normalizeCityState(meta?.cityState));
          if (!pending.values.companyName.trim() || !pending.values.slug.trim() || !cityStateKnown) {
            setAccountMode("tenant");
            dispatch({ type: "resumeTo", step: "account" });
            return;
          }

          // The server decides the step, exactly as it does for a password resume.
          // For a signup that has just been stamped that is always `payment`.
          // The plan is read now, as the visitor may have changed it.
          await resolveResume(stateRef.current.planId ?? pending.planId);
        };

        // The phone number is required (2026-11-24) and Google skips the form
        // that asks for it. One typed before pressing the button was saved
        // above; without one, the short question screen comes first.
        // Google signups are no longer asked for a phone or where they heard of us.
        await carryOn();
      } catch (e) {
        const error = toOnboardingError(e);
        console.error("[onboarding] Google signup could not be started", error);
        dispatch({ type: "goto", step: "account" });
        dispatch({ type: "error", error });
      } finally {
        setResolving(false);
      }
    },
    [resolveResume],
  );

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    // `apple` returns here exactly like `google`: Supabase hands back the same
    // single-use code whichever provider the operator picked.
    const marker = params.get("signup");
    if (marker !== "google" && marker !== "apple") return;

    const code = params.get("code");
    const oauthError = params.get("error_description") ?? params.get("error");

    // Strip every OAuth parameter before doing anything with them: a refresh
    // must not re-run the exchange (the code is single-use and the second
    // attempt would fail), and a single-use code has no business sitting in the
    // address bar or in the Referer of the next request the page makes.
    params.delete("signup");
    params.delete("code");
    params.delete("error");
    params.delete("error_code");
    params.delete("error_description");
    params.delete("state");
    const query = params.toString();
    window.history.replaceState(
      null,
      "",
      `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`,
    );

    void completeGoogleReturn(code, oauthError);
  }, [completeGoogleReturn]);

  /**
   * The other end of "Email me a link to finish later":
   * `/?signup=finish&t=<token>&code=WELCOME20`, usually opened on a computer
   * with no session.
   *
   * `signup-finish-later` checks the 7-day token and answers with a one-time
   * Supabase sign-in for the account it was minted for, spent here at once.
   * The code is carried exactly as a /r/{code} link carries one (the referral
   * cookie), so the card step mints its intent with it; a code that is not
   * live is dropped there with the usual "subscribing at the full price" line.
   * A portal that is already built gets its portal instead.
   */
  const completeFinishLater = useCallback(
    async (token: string, urlCode: string | null, via: string | null = null) => {
      setIsOpen(true);
      setResolving(true);
      // The screen only shows once it has a plan, so it gets one now; the account's own follows
      // below. Without it the page behind stayed on show until the sign-in was finished.
      dispatch({ type: "setPlan", planId: entryPlanId(plans) });
      dispatch({ type: "goto", step: "account" });
      try {
        const res = await signupFinishLaterRedeem(token);
        const { data: signedIn, error: otpError } = await getBrowserSupabase().auth.verifyOtp({
          token_hash: res.tokenHash,
          type: "magiclink",
        });
        if (otpError) throw otpError;

        const code = normalizeReferralCode(res.code ?? urlCode);
        if (code) {
          writeReferralCodeInDocument(code);
          promoDroppedRef.current = false;
        }
        if (!isMockSignup()) {
          captureSignup(via === "app" ? "browser_handoff_opened" : "finish_later_link_opened", {
            plan: res.planId ?? undefined,
          });
        }

        // The sign-in's own answer carries the account as it is now: no second read.
        const meta = readSignupMeta(signedIn.user) ?? (await fetchSignupMeta());
        resumeHintRef.current = meta;
        setHasResumableSignup(true);
        const planId = isSignupPlanId(meta?.planId)
          ? meta.planId
          : isSignupPlanId(res.planId)
            ? res.planId
            : entryPlanId(plans);
        // Chosen before they left: the fleet answer is already behind them.
        setPlanPicked(true);
        dispatch({ type: "setPlan", planId });
        await resolveResume(planId, meta);
      } catch (e) {
        const error = toOnboardingError(e);
        const portalUrl = error.detail?.portalUrl;
        if (error.code === "ALREADY_PROVISIONED" && typeof portalUrl === "string" && /^https:\/\//.test(portalUrl)) {
          window.location.assign(`${stripTrailingSlash(portalUrl)}/login`);
          return;
        }
        console.warn("[onboarding] finish-later link could not be used", error);
        setResolving(false);
        dispatch({ type: "setPlan", planId: stateRef.current.planId ?? entryPlanId(plans) });
        dispatch({ type: "goto", step: "account" });
        // A blip or the rate limit says so; anything else about the link
        // (expired, used up, a sign-in that would not take) reads as an
        // expired link, with the sign-in way back in right under it.
        dispatch({
          type: "error",
          error: error.code === "RATE_LIMITED" || error.code === "NETWORK" ? error : err("FINISH_LINK_INVALID"),
        });
      }
    },
    [plans, resolveResume, setPlanPicked],
  );

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("signup") !== "finish") return;
    const token = params.get("t");
    const code = params.get("code");
    const via = params.get("via");
    // Out of the address bar before anything else: the token is a key to the
    // account for a week and must not sit in history or the next Referer.
    params.delete("signup");
    params.delete("t");
    params.delete("code");
    params.delete("via");
    const query = params.toString();
    window.history.replaceState(
      null,
      "",
      `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`,
    );
    if (!token) return;
    void completeFinishLater(token, code, via);
    // Mount only: the link is read once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /**
   * `/?r=<token>`: the signup picked up again in another browser (Neema, 6 Dec
   * 2026). Nearly half the people who open the signup do it inside the
   * Facebook or Instagram app, and "Open in Safari" from there brings only the
   * address. `signup-lead` answers with where they belong:
   *
   *   card      their account exists and the signup is open: a one-time
   *             sign-in for that account, spent here, then the card step as
   *             signup-resume decides it (plan, code and draft kept)
   *   business  no account yet: the business page, with the details page
   *             filled from the saved answers
   *   nothing   unknown, older than 7 days, or already finished: the signup
   *             starts at step 1 as normal, with no message
   */
  const completeResume = useCallback(
    async (token: string) => {
      const startFresh = () => {
        hideResumeToken();
        setResolving(false);
        openSignup(entryPlanId(plans), false);
      };
      let resume: LeadResume | null = null;
      try {
        const res = await resumeLead(token);
        resume = res.resume;
        // A spent or stale token held by this browser is dropped, so the fresh
        // signup gets a new one.
        if (!resume && (res.reason === "expired" || res.reason === "finished") && leadToken(false) === token) {
          forgetLead();
        }
      } catch {
        resume = null;
      }
      if (!resume) {
        startFresh();
        return;
      }

      // Later saves go to the same lead; the ad's tags and the coupon come back.
      adoptLeadToken(token);
      rememberUtm(resume.utm);
      const code = normalizeReferralCode(resume.code);
      if (code && !readReferralCodeFromDocument()) {
        writeReferralCodeInDocument(code);
        promoDroppedRef.current = false;
      }
      const track = (stepName: string, plan: string | null) => {
        if (isMockSignup()) return;
        captureSignup("signup_resumed", {
          step_name: stepName,
          in_app_browser: Boolean(inAppBrowser()),
          ...(plan ? { plan } : {}),
        });
      };

      if (resume.step === "business") {
        const planId = isSignupPlanId(resume.lead.planId) ? resume.lead.planId : entryPlanId(plans);
        if (resume.lead.cityState) {
          dispatch({ type: "business", patch: { cityState: resume.lead.cityState } });
        }
        // The account form fills the details page from the lead itself
        // (account-step.tsx, readLead) and opens on the business page.
        setAccountResumePage(1);
        track("business", planId);
        openSignup(planId, true);
        return;
      }

      setIsOpen(true);
      setResolving(true);
      // A plan straight away, so the screen shows now and not after the sign-in (as above).
      dispatch({ type: "setPlan", planId: isSignupPlanId(resume.planId) ? resume.planId : entryPlanId(plans) });
      dispatch({ type: "goto", step: "account" });
      try {
        const { data: signedIn, error: otpError } = await getBrowserSupabase().auth.verifyOtp({
          token_hash: resume.tokenHash,
          type: "magiclink",
        });
        if (otpError) throw otpError;
        const meta = readSignupMeta(signedIn.user) ?? (await fetchSignupMeta());
        resumeHintRef.current = meta;
        setHasResumableSignup(true);
        const planId = isSignupPlanId(meta?.planId)
          ? meta.planId
          : isSignupPlanId(resume.planId)
            ? resume.planId
            : entryPlanId(plans);
        track("card", planId);
        setPlanPicked(true);
        dispatch({ type: "setPlan", planId });
        await resolveResume(planId, meta);
      } catch (e) {
        console.warn("[onboarding] resume token could not sign in", toOnboardingError(e));
        // Back to a clean form, then open it once that has rendered.
        dispatch({ type: "goto", step: "plan" });
        setResolving(false);
        window.setTimeout(startFresh, 0);
      }
    },
    [openSignup, plans, resolveResume, setPlanPicked],
  );

  useEffect(() => {
    const token = resumeTokenRef.current;
    if (!token) return;
    void completeResume(token);
    // Mount only: the address is read once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /*
   * The card step is where people leave the Facebook app, so from the moment it
   * opens the address carries the token and the lead is linked to the account
   * (the user's own session; signup-lead never links by email). Once per page.
   */
  const leadLinkedRef = useRef(false);
  useEffect(() => {
    if (!isOpen || state.step !== "payment" || state.payment.paid || isMockSignup()) return;
    if (leadLinkedRef.current) return;
    leadLinkedRef.current = true;
    void saveLead("business", undefined, { linkAccount: true, create: true });
  }, [isOpen, state.step, state.payment.paid]);

  // Off the address once the signup is closed or past the card step.
  const wasOpenRef = useRef(false);
  useEffect(() => {
    if (isOpen && (state.step === "provisioning" || state.step === "done")) hideResumeToken();
    else if (!isOpen && wasOpenRef.current) hideResumeToken();
    wasOpenRef.current = isOpen;
  }, [isOpen, state.step]);

  /**
   * A refresh puts them back where they were.
   *
   * While the signup screen is open, this tab remembers the plan it is open
   * on (sessionStorage, so it is this tab only and ends with it). On the next
   * load the screen reopens through `open()`, which asks `signup-resume` which
   * step they belong on: the card, the build, or the finished "You're live."
   * screen. Closing the screen forgets it.
   */
  const restoreCheckedRef = useRef(false);
  useEffect(() => {
    let planId: string | null = null;
    try {
      planId = window.sessionStorage.getItem(OPEN_PLAN_KEY);
      // Read before the storage effect below clears it for a closed screen:
      // the Google return needs it as much as a refresh does.
      planPickedRef.current = window.sessionStorage.getItem(PLAN_PICKED_KEY) === "1";
    } catch {
      /* storage blocked: nothing to restore */
    }
    restoreCheckedRef.current = true;
    // The Google and Stripe returns reopen the screen themselves. `?signup=start`
    // does NOT skip this: it is the link people come back through (the ads,
    // Bryan's link, every "Start free trial" off the home page), and someone
    // who left to find their code must land back on the code screen, not on an
    // empty form (Haris, 2026-11-25). The start handler below stands aside
    // when there is a code screen to restore.
    const signupMarker = new URLSearchParams(window.location.search).get("signup");
    if (signupMarker && signupMarker !== "start") return;
    // A `?r=` resume token owns this load (completeResume below).
    if (resumeTokenRef.current) return;

    /*
     * Back on the code screen for the same address, if a code was sent from
     * this browser and is still good (pending-verify.ts). Checked BEFORE the
     * tab's open plan: `open()` would route an account with no session through
     * `signup-resume`, which cannot see an unconfirmed signup, and they would
     * land on the sign-in panel instead of the code. A session (they finished
     * the code in another tab) wins: that is the ordinary resume below.
     */
    const pending = readPendingVerify();
    if (pending && isSignupPlanId(pending.planId)) {
      void (resumeProbeRef.current ?? Promise.resolve()).finally(() => {
        // Someone who opened "Book a demo" is not signing up (lib/book-demo-open.ts).
        if (isBookDemoOpen()) return;
        if (resumeHintRef.current) {
          clearPendingVerify();
          window.setTimeout(() => open(pending.planId), 0);
          return;
        }
        const s = stateRef.current;
        if (s.step !== "plan") return;
        dispatch({ type: "setPlan", planId: pending.planId });
        dispatch({ type: "setAccount", account: { fullName: pending.fullName, email: pending.email } });
        const draft = readLocalTenantDraft();
        if (draft) {
          dispatch({ type: "business", patch: draftToBusiness(draft) });
          pendingTenantRef.current = draft;
        }
        setVerifySentAt(pending.sentAt);
        setHasResumableSignup(true);
        setIsOpen(true);
        dispatch({ type: "goto", step: "account" });
        dispatch({ type: "goto", step: "verify" });
      });
      return;
    }

    // No code screen to restore: `?signup=start` is the start handler's to open.
    if (signupMarker) return;

    if (!isSignupPlanId(planId)) return;
    const restorePlan = planId;
    let picked = true;
    try {
      picked = window.sessionStorage.getItem(PLAN_PICKED_KEY) === "1";
    } catch {
      /* storage blocked: treat it as chosen, the safe direction */
    }
    void (resumeProbeRef.current ?? Promise.resolve()).finally(() => {
      window.setTimeout(() => {
        // Neema, 11 Dec: the reopened signup covered a visitor's demo form. The demo wins.
        if (!isBookDemoOpen()) openSignup(restorePlan, picked);
      }, 0);
    });
    // Mount only: `open` is stable enough for a one-shot restore.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /**
   * "Start free trial" outside the pricing grid (the hero, the header, the demo
   * form's thank-you screen): open the form straight away, instead of scrolling
   * to the cards. A button on this page asks with OPEN_SIGNUP_EVENT; one on
   * another page sends the visitor to `?signup=start`. The developer hub's
   * `?fresh=1` lands here too, once fresh-start.ts has cleared the browser.
   *
   * It opens on the ENTRY plan (the cheapest in the live catalogue), not the
   * highlighted one. It used to pick the highlighted tier, and nothing on the
   * way to the card said so or offered another: every ad visitor who pressed
   * the navbar button was signed up to Growth (2026-11-19). Nobody pressed a
   * plan, so the honest default is the one that costs least, and the payment
   * step now always shows "Change plan".
   */
  useEffect(() => {
    const defaultPlan = (): SignupPlanId => entryPlanId(plans);

    const onRequest = (event: Event) => {
      event.preventDefault();
      openSignup(defaultPlan(), false);
    };
    window.addEventListener(OPEN_SIGNUP_EVENT, onRequest);

    const params = new URLSearchParams(window.location.search);
    if (params.get("signup") === "start" || params.get(FRESH_START_PARAM) === "1") {
      params.delete("signup");
      params.delete(FRESH_START_PARAM);
      const query = params.toString();
      window.history.replaceState(
        null,
        "",
        `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`,
      );
      // A code screen this browser was on (pending-verify.ts) is reopened by the
      // restore effect above; opening a fresh form here would race it and win,
      // putting them back at the top. `?fresh=1` has already cleared it.
      // A `?r=` resume token opens the signup itself (completeResume below).
      if (!readPendingVerify() && !resumeTokenRef.current) {
        window.setTimeout(() => {
          if (!isBookDemoOpen()) openSignup(defaultPlan(), false);
        }, 0);
      }
    }

    return () => window.removeEventListener(OPEN_SIGNUP_EVENT, onRequest);
  }, [openSignup, plans]);

  useEffect(() => {
    if (!restoreCheckedRef.current) return;
    try {
      if (isOpen && state.planId) {
        window.sessionStorage.setItem(OPEN_PLAN_KEY, state.planId);
        if (planPickedRef.current) window.sessionStorage.setItem(PLAN_PICKED_KEY, "1");
        else window.sessionStorage.removeItem(PLAN_PICKED_KEY);
      } else if (!isOpen) {
        window.sessionStorage.removeItem(OPEN_PLAN_KEY);
        window.sessionStorage.removeItem(PLAN_PICKED_KEY);
      }
    } catch {
      /* storage blocked: a refresh simply starts over */
    }
  }, [isOpen, state.planId]);

  const closeNow = useCallback(() => {
    setIsOpen(false);
    setPlanSwitchBlocked(null);
    const step = stateRef.current.step;
    // Localhost rehearsal: closing the finished screen ends the run, so the
    // next one starts from the top (mock-signup.ts).
    if (step === "done" && isMockSignup()) {
      mockResetSignup();
      window.location.reload();
      return;
    }
    // A terminal or abandoned overlay returns to the idle state; a half-finished
    // dialog keeps its step so re-opening in the same page session is instant.
    if (step === "done" || step === "provisioning") {
      stopPoller();
      dispatch({ type: "goto", step: "plan" });
    }
    dispatch({ type: "busy", busy: false });
  }, [stopPoller]);

  const requestClose = useCallback(() => {
    const s = stateRef.current;
    // Writes are in flight. Abandoning here is what creates orphans, so the
    // request is ignored outright rather than confirmed away.
    if (s.step === "provisioning" && s.provisioning.phase === "running") return;
    // The card step used to ask "Leave for now?" first. It no longer does: the
    // one-time "Not ready just yet?" offer is the only box on the way out, and
    // a second box after "No thanks" read as a trap (owner, 2026-11-20).
    closeNow();
  }, [closeNow]);

  const submitAccount = useCallback(
    async (values: AccountFormValues) => {
      const s = stateRef.current;
      if (s.busy) return;
      if (s.step !== "account") {
        console.warn("[onboarding] submitAccount ignored outside the account step");
        return;
      }
      // The fleet answer normally moved the plan the moment it was tapped
      // (`chooseFleetSize`); applied again here so the account is never
      // created on a plan the answer should have replaced.
      const fleet = values.attribution.fleetSize ?? null;
      const fleetPlan = fleet
        ? planForFleetSize(fleet, {
          currentPlanId: s.planId,
          planChosenByVisitor: planPickedRef.current,
          catalogue: plans,
        })
        : null;
      if (fleetPlan) dispatch({ type: "setPlan", planId: fleetPlan });
      if (fleet) fleetSizeRef.current = fleet;
      const planId = fleetPlan ?? s.planId;
      if (!planId) {
        dispatch({ type: "error", error: err("PLAN_UNKNOWN") });
        return;
      }

      const cityState = normalizeCityState(values.cityState);
      const tenant: TenantFormValues = {
        companyName: values.companyName.trim(),
        slug: normalizeSlugClient(values.slug),
        acceptedTerms: values.acceptedTerms,
        cityState,
        ...lookOf(values),
      };

      dispatch({ type: "busy", busy: true });
      dispatch({ type: "error", error: null });
      // Held in state from here so a failed `signup-begin` (a taken email, a
      // rate limit) does not also throw away the business name and address the
      // operator just typed — the step re-renders from this.
      dispatch({ type: "business", patch: draftToBusiness(tenant) });
      if (!isMockSignup()) void warmPortal(tenant.slug);
      // The lead moves to "business" (lib/signup-lead.ts), with the city and the
      // phone they gave (the phone is asked on this screen now — Haris, 2 Jan 2027),
      // so the admin Leads tab shows a number for everyone who finishes signing up.
      if (!isMockSignup()) void saveLead("business", {
        cityState: cityState || undefined,
        phone: values.attribution.phone?.trim() || undefined,
        planId,
      });
      /*
       * THE PASSWORD COMES AFTER THE CODE (Ghulam, 2026-11-23).
       *
       * Nobody has chosen one yet, so the account is created with a random
       * stand-in (signup-stand-in.ts) that only this tab knows. The browser
       * signs in with it once the code has confirmed the address, and the
       * password screen then replaces it. `values.password` is only used if a
       * caller still sends one.
       */
      const password = values.password || makeStandInPassword();
      let handedOff = false;
      try {
        const begun = await signupBegin({
          fullName: values.fullName.trim(),
          email: values.email.trim().toLowerCase(),
          password,
          planId,
          companyWebsite: values.companyWebsite,
          formStartedAt: values.formStartedAt,
          tracking: readMetaSignals(),
          adSource: readSignupSource(),
          ...values.attribution,
          // Saved with the answers (signup_attribution.city_state), so the team
          // has it even if the card is never filled in.
          ...(cityState ? { cityState } : {}),
        });
        // Neema, 7 Dec: this device opens on "Welcome back" for it next time.
        rememberSignupEmail(values.email);

        /*
         * NOTHING IS SIGNED IN YET WHEN A CODE IS COMING.
         *
         * `signup-begin` has just created this account UNCONFIRMED, and GoTrue
         * will not issue a session for an unconfirmed address. Signing in here
         * — which is what this did — fails every time, and the failure handler
         * below replaces the code screen with "An account already exists for
         * this email". The account is real, the code is in their inbox, and the
         * only screen that can spend it is the one they never reach.
         *
         * The password and the business values ride a ref to the verify step,
         * which signs in once the code has confirmed the address.
         */
        if (begun?.requiresVerification) {
          pendingPasswordRef.current = password;
          rememberStandIn(values.email, password);
          pendingTenantRef.current = tenant;
          dispatch({
            type: "setAccount",
            account: { fullName: values.fullName.trim(), email: values.email.trim().toLowerCase() },
          });
          dispatch({ type: "signInPrompt", prompt: null });
          // The local half of the draft needs no session, and it is what makes
          // a reload during the code screen survivable.
          writeLocalTenantDraft(tenant);
          rememberCodeSent(
            { fullName: values.fullName.trim(), email: values.email.trim().toLowerCase() },
            planId,
          );
          setHasResumableSignup(true);
          if (!isMockSignup()) {
            captureSignup("signup_account_submitted", {
              plan: planId,
              ...(fleet ? { fleet_size: fleet } : {}),
              ...(cityState ? { city_state: cityState } : {}),
            });
          }
          dispatch({ type: "goto", step: "verify" });
          return;
        }

        // The password exists only inside this closure: it goes straight to
        // GoTrue and is never written to React state, so it cannot resurface in
        // a devtools snapshot or a serialised error report.
        const { error: signInError } = await getBrowserSupabase().auth.signInWithPassword({
          email: values.email.trim().toLowerCase(),
          password,
        });
        if (signInError) {
          // The account exists (or, for a honeypot hit, deliberately does not).
          // Either way the recovery is the same: ask for the password again.
          dispatch({
            type: "signInPrompt",
            prompt: { email: values.email.trim().toLowerCase(), reason: "SIGN_IN_FAILED" },
          });
          dispatch({ type: "error", error: err("SIGN_IN_FAILED") });
          return;
        }

        // Irreversible from here: an auth.users row exists and nothing in this
        // UI can delete it.
        dispatch({
          type: "setAccount",
          account: { fullName: values.fullName.trim(), email: values.email.trim().toLowerCase() },
        });
        dispatch({ type: "signInPrompt", prompt: null });
        void reportRegistration("email");

        // Persist the tenant details NOW, in the one window where a session
        // exists and nothing has been charged yet. `signup-begin` does not take
        // them and no other endpoint stores them before `signup-provision`, so
        // until then they live only in these two stores. Awaited rather than
        // fired and forgotten: the `user_metadata` copy is what survives a
        // device switch. The trial is asked for meanwhile, not after it.
        if (begun?.threeStep && !values.password) prefetchIntent(planId);
        await saveTenantDraft(tenant);

        // From here there is something to come back to, in this page session or
        // a later one — which is what makes the `?signup=resume` return path and
        // the reopen-after-close path work for a first-time visitor.
        setHasResumableSignup(true);

        /*
         * THE CODE COMES BEFORE THE CARD.
         *
         * `requiresVerification` is the server's answer, not a second flag in
         * the browser — if the two could disagree, one of them would either
         * show a code screen for an email nobody sent, or walk an unverified
         * account into payment.
         *
         * No `startPayment` here: an intent minted now would sit unconfirmed
         * while they read their inbox, and the verify step is the one place
         * that knows when they are through.
         */
        /*
         * feat-001 (spec 01.1): THE 3-STEP SIGNUP. About you → business → card.
         * The code and the password are owed to the portal now (it asks for
         * both after the quick tour), so there is no password screen here.
         * The stand-in has done its job — it signed this tab in — and is
         * dropped: the session carries the signup from here.
         */
        if (begun?.threeStep && !values.password) {
          forgetStandIn();
          dispatch({ type: "goto", step: "payment" });
          handedOff = true;
          void startPaymentInternal(planId);
          return;
        }

        // An older server (no `threeStep`) and no code: the password screen
        // comes straight away, so the stand-in is not what the account keeps.
        if (!values.password) {
          rememberStandIn(values.email, password);
          await markPasswordPending();
          setAccountMode("password");
          return;
        }

        dispatch({ type: "goto", step: "payment" });
        handedOff = true;
        void startPaymentInternal(planId);
      } catch (e) {
        const error = toOnboardingError(e);
        if (error.code === "EMAIL_IN_SIGNUP" || error.code === "EMAIL_EXISTS_SIGN_IN") {
          const email = values.email.trim().toLowerCase();

          /*
           * AN UNVERIFIED SIGNUP NEEDS ITS CODE, NOT ITS PASSWORD.
           *
           * The password panel is a dead end for this account: the address is
           * unconfirmed, so GoTrue refuses a session whatever is typed. Someone
           * hit "Forgot password?", reset it, was told "sign in with your new
           * password to carry on", and was refused again — because the password
           * was never what was wrong. The only thing that can move this signup
           * is the code.
           *
           * There is no flag on the 409 to read, so we ask the one endpoint that
           * knows: a resend SUCCEEDS only for an account that is unconfirmed and
           * mid-signup, and answers OTP_COOLDOWN when a code was sent moments
           * ago and is still good. Either way the code screen is where they
           * belong. Anything else — a confirmed account, a renter, an address
           * that finished signing up — falls through to the password panel,
           * which is correct for all of them.
           */
          try {
            const res = await signupVerifyOtp({ email, action: "resend" });
            if (res.ok || res.code === "OTP_COOLDOWN") {
              // The account was made on an earlier try, with THAT try's
              // stand-in: this tab may still have it. A real password typed on
              // the way in is the other way to sign in once the code is spent.
              const earlier = readStandIn(email) ?? values.password;
              pendingPasswordRef.current = earlier || null;
              pendingTenantRef.current = tenant;
              writeLocalTenantDraft(tenant);
              rememberCodeSent({ fullName: values.fullName.trim(), email }, planId);
              dispatch({
                type: "setAccount",
                account: { fullName: values.fullName.trim(), email },
              });
              dispatch({ type: "signInPrompt", prompt: null });
              dispatch({ type: "error", error: null });
              dispatch({ type: "goto", step: "verify" });
              return;
            }
          } catch {
            // Fall through to the panel below: an unreachable resend says
            // nothing about this account.
          }

          // Step 1 asks this first, so it is rare here (that check could not be
          // made, or the account appeared since). Back to step 1 with the reason
          // under the email, never a silent jump to Sign in (Hamza, 22 Dec).
          dispatch({ type: "error", error });
        } else {
          dispatch({ type: "error", error });
        }
      } finally {
        // startPaymentInternal owns `busy` once we have handed off to it.
        if (!handedOff) dispatch({ type: "busy", busy: false });
      }
    },
    [plans, prefetchIntent, rememberCodeSent, startPaymentInternal],
  );

  /**
   * `tenant` mode's submit. Reached only from the recovery form described on
   * `continueToProvisioning`: the account exists, the card has been charged, and
   * the only thing missing is the three fields this collects.
   */
  /**
   * The emailed code.
   *
   * On success the step does NOT go to payment. It goes to the business
   * fields — `tenant` mode — because the whole point of the order is that the
   * card is the last thing asked. `submitTenantDetails` then routes to payment
   * because nothing has been charged, which is the branch the Google path
   * already uses.
   */
  const verifyEmailCode = useCallback(
    async (code: string): Promise<boolean> => {
      const email = stateRef.current.account?.email;
      if (!email) return false;
      dispatch({ type: "busy", busy: true });
      dispatch({ type: "error", error: null });
      try {
        const res = await signupVerifyOtp({ email, action: "verify", code, tracking: readMetaSignals() });
        if (!res.ok && !res.verified && !res.alreadyVerified) {
          setVerifyError(res.error ?? "That code is not valid.");
          return false;
        }
        setVerifyError(null);
        if (!isMockSignup()) {
          captureStepCompleted(3);
          void saveLead("email_code");
        }
        // The code is spent: a reload from here is the ordinary resume path.
        clearPendingVerify();
        setVerifySentAt(null);

        /*
         * THE SESSION IS MINTED HERE, NOT BEFORE.
         *
         * The address is confirmed as of the line above, which is the first
         * moment GoTrue will issue a session for it. Everything after this —
         * the payment intent, provisioning — runs on that session, so a failure
         * here has to be visible rather than silent.
         */
        // In memory, or (after a reload on this screen) this tab's copy of the
        // stand-in the account was created with.
        const password = pendingPasswordRef.current ?? readStandIn(email);
        pendingPasswordRef.current = null;
        if (password) {
          const { error: signInError } = await getBrowserSupabase().auth.signInWithPassword({
            email,
            password,
          });
          if (signInError) {
            // Verified but not signed in: the password is the only thing
            // missing, so ask for it rather than stranding them on the code
            // screen with nothing left to enter.
            dispatch({ type: "signInPrompt", prompt: { email, reason: "SIGN_IN_FAILED" } });
            dispatch({ type: "resumeTo", step: "account" });
            return true;
          }
          void reportRegistration("email");
        } else if (!(await getBrowserSupabase().auth.getSession()).data.session) {
          /*
           * A CODE SCREEN RESTORED AFTER A RELOAD OR A CLOSED TAB.
           *
           * The password lived in memory only, so the address is confirmed but
           * nothing can sign in for them. Ask for it once on the "pick up where
           * you left off" panel; `signInExisting` then resumes onto the card,
           * and the business they typed comes back from the local draft.
           */
          dispatch({ type: "signInPrompt", prompt: { email, reason: "EMAIL_IN_SIGNUP" } });
          setAccountMode("create");
          dispatch({ type: "resumeTo", step: "account" });
          return true;
        }

        // Now that a session exists, the draft can reach the server copy — the
        // one that survives a device switch.
        const pendingTenant = pendingTenantRef.current ?? readLocalTenantDraft();
        pendingTenantRef.current = null;
        if (pendingTenant) {
          await saveTenantDraft(pendingTenant);
          dispatch({ type: "business", patch: draftToBusiness(pendingTenant) });
        }

        // Signed in with the stand-in: the password screen is next (Ghulam,
        // 2026-11-23: code → password → card). It goes on to the card, or to
        // the business fields first if a reload lost them.
        if (password) {
          await markPasswordPending();
          setAccountMode("password");
          dispatch({ type: "resumeTo", step: "account" });
          return true;
        }

        // They named the business on the page before the code, so asking again
        // is a repeat, and the `tenant` screen's copy assumes a paid plan. Go
        // straight to the card. The screen stays as the fallback for a reload
        // on the code screen, which loses the ref.
        if (pendingTenant) {
          setAccountMode("create");
          dispatch({ type: "goto", step: "payment" });
          void startPaymentRef.current?.();
          return true;
        }

        setAccountMode("tenant");
        dispatch({ type: "resumeTo", step: "account" });
        return true;
      } catch (e) {
        setVerifyError(toOnboardingError(e).message);
        return false;
      } finally {
        dispatch({ type: "busy", busy: false });
      }
    },
    [],
  );

  const clearVerifyError = useCallback(() => setVerifyError(null), []);

  /**
   * The password screen, after the code (Ghulam, 2026-11-23). The account is
   * signed in on its stand-in; this swaps in the password they chose, clears
   * the "still on the stand-in" flag in the same write, then carries on to the
   * card (or to the business fields first, if a reload lost them).
   */
  const submitPassword = useCallback(
    async (password: string) => {
      if (stateRef.current.busy) return;
      dispatch({ type: "busy", busy: true });
      dispatch({ type: "error", error: null });
      let handedOff = false;
      try {
        const { error: updateError } = await getBrowserSupabase().auth.updateUser({
          password,
          data: { [PASSWORD_PENDING_META_KEY]: false },
        });
        if (updateError) {
          const code = (updateError as { code?: string }).code;
          if (code === "weak_password" || updateError.name === "AuthWeakPasswordError") {
            dispatch({ type: "error", error: err("WEAK_PASSWORD") });
          } else if (updateError.name === "AuthSessionMissingError" || updateError.status === 401) {
            handleSessionLoss(err("SESSION_LOST"));
          } else {
            dispatch({ type: "error", error: err("INTERNAL", { message: updateError.message }) });
          }
          return;
        }
        pendingPasswordRef.current = null;
        forgetStandIn();
        if (!isMockSignup()) void saveLead("password");

        if (!tenantValuesFrom(stateRef.current.business)) {
          setAccountMode("tenant");
          return;
        }
        setAccountMode("create");
        dispatch({ type: "goto", step: "payment" });
        handedOff = true;
        void startPaymentRef.current?.();
      } catch (e) {
        dispatch({ type: "error", error: toOnboardingError(e) });
      } finally {
        if (!handedOff) dispatch({ type: "busy", busy: false });
      }
    },
    [handleSessionLoss],
  );

  const resendEmailCode = useCallback(async () => {
    const email = stateRef.current.account?.email;
    if (!email) return;
    try {
      const res = await signupVerifyOtp({ email, action: "resend" });
      // A cooldown is not an error the operator caused; the button already
      // shows the countdown, so saying it twice is noise.
      if (!res.ok && res.code !== "OTP_COOLDOWN") {
        setVerifyError(res.error ?? "We could not send another code.");
      } else if (res.ok) {
        // A fresh code: the remembered screen lasts as long as this one does.
        const s = stateRef.current;
        if (s.account && s.planId) rememberCodeSent(s.account, s.planId);
      }
    } catch (e) {
      setVerifyError(toOnboardingError(e).message);
    }
  }, [rememberCodeSent]);

  const submitTenantDetails = useCallback(
    async (values: TenantFormValues) => {
      const s = stateRef.current;
      if (s.busy) return;
      const cityState = normalizeCityState(values.cityState);
      const tenant: TenantFormValues = {
        companyName: values.companyName.trim(),
        slug: normalizeSlugClient(values.slug),
        acceptedTerms: values.acceptedTerms,
        cityState,
        ...lookOf(values),
      };
      dispatch({ type: "busy", busy: true });
      dispatch({ type: "error", error: null });
      try {
        dispatch({ type: "business", patch: draftToBusiness(tenant) });
        await saveTenantDraft(tenant);
        // "City and state" reaches the team's record here on the Google path
        // (the password path sent it with signup-begin). A failed save never
        // stops the signup.
        if (cityState) {
          await signupSaveCityState(cityState).catch((e) =>
            console.warn("[onboarding] could not save the city and state", e),
          );
        }
        setAccountMode("create");

        /*
         * WHERE THIS GOES NEXT DEPENDS ON WHETHER THE CARD HAS RUN.
         *
         * This step had one caller — the post-payment recovery path, where the
         * money is already in and the only thing missing is a name — so it went
         * straight to provisioning.
         *
         * The Google flow now arrives here too, BEFORE paying. Provisioning
         * then would build a tenant nobody has paid for; `signup-provision`
         * verifies the charge against Stripe and would refuse, stranding them
         * on a boot screen with no way forward.
         */
        if (!s.payment.paid) {
          dispatch({ type: "goto", step: "payment" });
          await startPaymentRef.current?.();
          return;
        }

        dispatch({ type: "goto", step: "provisioning" });
        await runProvision(buildProvisionRequest(tenant));
      } catch (e) {
        dispatch({ type: "error", error: toOnboardingError(e) });
      } finally {
        dispatch({ type: "busy", busy: false });
      }
    },
    [runProvision],
  );

  /**
   * The answer from the question's own screen.
   *
   * A failed save never stops the signup: losing one survey answer is far better
   * than losing the customer on their way to the card.
   */
  const submitAttribution = useCallback(
    async (values: SignupAttribution) => {
      const s = stateRef.current;
      if (s.busy) return;
      dispatch({ type: "busy", busy: true });
      dispatch({ type: "error", error: null });
      try {
        try {
          await signupSaveAttribution(values);
        } catch (e) {
          const error = toOnboardingError(e);
          if (isSessionLoss(error)) {
            handleSessionLoss(error);
            return;
          }
          console.warn("[onboarding] could not save the signup answer", error);
        }
        attributionAnsweredRef.current = true;
        void reportAttributionAnswered();

        const carryOn = afterAttributionRef.current;
        afterAttributionRef.current = null;
        setAccountMode("create");
        if (carryOn) await carryOn();
        else if (s.planId) await resolveResume(s.planId);
      } finally {
        dispatch({ type: "busy", busy: false });
      }
    },
    [handleSessionLoss, resolveResume],
  );

  /**
   * "Continue with Google" — the point of no return for this page load.
   *
   * The redirect throws away every byte of React state, so everything needed on
   * the other side is written down first: the plan, and the three tenant fields.
   * `redirectTo` is the CURRENT path, so the operator lands back on the same
   * route (`/signup-preview` today, the marketing page if self-serve is ever
   * switched on) with the provider mounted and ready to pick the return up.
   *
   * `prompt: "select_account"` because an operator signing up for a business
   * account very often has two Google identities in the browser, and silently
   * reusing the last one used means creating the portal under the wrong address
   * — which nothing in this flow can undo afterwards.
   */
  const startGoogleSignup = useCallback(async (
    values: TenantFormValues,
    provider: OauthProvider = "google",
    attribution: SignupAttribution | null = null,
  ) => {
    const s = stateRef.current;
    const planId = s.planId;
    if (!planId) {
      dispatch({ type: "error", error: err("PLAN_UNKNOWN") });
      return;
    }
    const tenant: TenantFormValues = {
      companyName: values.companyName.trim(),
      slug: normalizeSlugClient(values.slug),
      acceptedTerms: values.acceptedTerms,
      cityState: normalizeCityState(values.cityState),
      ...lookOf(values),
    };
    dispatch({ type: "busy", busy: true });
    dispatch({ type: "error", error: null });
    dispatch({ type: "business", patch: draftToBusiness(tenant) });
    try {
      writePendingOauth(planId, tenant, attribution);
      const redirectTo = `${window.location.origin}${window.location.pathname}?signup=${provider}`;
      const { error: oauthError } = await getBrowserSupabase().auth.signInWithOAuth({
        provider,
        // The account picker is Google's; Apple always asks which Apple ID.
        options: { redirectTo, ...(provider === "google" ? { queryParams: { prompt: "select_account" } } : {}) },
      });
      if (oauthError) {
        // The commonest cause by far is that no Google provider is configured on
        // the Supabase project, which answers 400. Nothing was created, so the
        // stashed handoff would only confuse a later attempt.
        clearPendingOauth();
        console.error(`[onboarding] ${provider} sign-in could not start`, oauthError);
        dispatch({ type: "error", error: err("CONFIG_MISSING") });
        dispatch({ type: "busy", busy: false });
      }
      // On success the browser is already navigating away. `busy` is left set on
      // purpose: clearing it would re-enable the form for the fraction of a
      // second before the page unloads.
    } catch (e) {
      clearPendingOauth();
      dispatch({ type: "error", error: toOnboardingError(e) });
      dispatch({ type: "busy", busy: false });
    }
  }, []);

  const signInExisting = useCallback(
    async (values: { email: string; password: string }) => {
      const s = stateRef.current;
      if (s.busy) return;
      dispatch({ type: "busy", busy: true });
      dispatch({ type: "error", error: null });
      try {
        // No server call, so a wrong password never burns a signup throttle slot.
        const { data: signedIn, error: signInError } = await getBrowserSupabase().auth.signInWithPassword({
          email: values.email.trim().toLowerCase(),
          password: values.password,
        });
        if (signInError) {
          dispatch({ type: "error", error: err("SIGN_IN_FAILED") });
          return;
        }
        // They just signed in with a password they know (one they set, or one
        // "Forgot password?" set), so it is no longer the stand-in: the resume
        // below must not ask for a password again.
        if (isPasswordPending(signedIn?.user)) {
          await getBrowserSupabase()
            .auth.updateUser({ data: { [PASSWORD_PENDING_META_KEY]: false } })
            .catch((e: unknown) => console.warn("[onboarding] could not clear the stand-in flag", e));
          forgetStandIn();
        }
        // The business typed before a reload on the code screen: now that a
        // session exists it can reach the copy that survives a device switch.
        const pendingTenant = pendingTenantRef.current;
        pendingTenantRef.current = null;
        if (pendingTenant) {
          await saveTenantDraft(pendingTenant).catch((e) =>
            console.warn("[onboarding] could not save the business draft", e),
          );
        }
        // We now hold a session; the server decides where they belong.
        resumeHintRef.current = await fetchSignupMeta();
        rememberSignupEmail(values.email);
        dispatch({ type: "signInPrompt", prompt: null });
        const planId = s.planId;
        if (!planId) {
          // Unreachable from the UI — `open()` always sets a plan before the
          // sign-in panel can render — but the alternative to this guard is
          // guessing a plan on someone's behalf.
          dispatch({ type: "error", error: err("PLAN_UNKNOWN") });
          return;
        }
        await resolveResume(planId);
      } catch (e) {
        dispatch({ type: "error", error: toOnboardingError(e) });
      } finally {
        dispatch({ type: "busy", busy: false });
      }
    },
    [resolveResume],
  );

  const useDifferentEmail = useCallback(() => {
    // From the code screen: back to the form (name and email kept, so the
    // address can be corrected), and the remembered code screen is forgotten.
    if (stateRef.current.step === "verify") {
      clearPendingVerify();
      setVerifySentAt(null);
      pendingPasswordRef.current = null;
      forgetStandIn();
      setVerifyError(null);
      setAccountMode("create");
      dispatch({ type: "goto", step: "account" });
    }
    dispatch({ type: "signInPrompt", prompt: null });
    dispatch({ type: "error", error: null });
  }, []);

  /**
   * Deliberate "I already started — let me sign in" entry point.
   *
   * Until now the sign-in panel was only reachable by ACCIDENT: you had to fill
   * in the create-account form, submit it, and have `signup-begin` come back
   * with EMAIL_EXISTS_SIGN_IN. A returning operator whose session had expired
   * was shown a create-account form with their own details pre-filled and no
   * visible way to say "that's me, I have a password" — and submitting it burns
   * a throttle slot to be told something they already knew.
   *
   * `EMAIL_IN_SIGNUP` is the reason code because that is exactly the situation:
   * a signup that exists and is part-finished. It drives copy about picking up
   * where they left off rather than a generic "account exists" message.
   */
  const signInInstead = useCallback((email: string) => {
    // An empty email is fine: the sign-in screen asks for it.
    const normalised = email.trim().toLowerCase();
    dispatch({ type: "error", error: null });
    dispatch({
      type: "signInPrompt",
      prompt: { email: normalised, reason: "EMAIL_IN_SIGNUP" },
    });
  }, []);

  const startPayment = useCallback(async () => {
    await startPaymentInternal(stateRef.current.planId);
  }, [startPaymentInternal]);

  /**
   * "Change plan" on the payment step. Only before paying: once money has
   * moved the plan is fixed (the same rule `open()` follows for edge case 28).
   */
  const changePlan = useCallback(
    (planId: SignupPlanId) => {
      const s = stateRef.current;
      if (s.step !== "payment" || s.payment.paid || s.busy || s.planId === planId) return;
      if (!getSignupPlan(planId, plans)) return;
      if (!isMockSignup()) {
        captureSignup("signup_plan_changed", {
          plan: planId,
          from: s.planId ?? undefined,
          ...(fleetSizeRef.current ? { fleet_size: fleetSizeRef.current } : {}),
        });
      }
      // Their own choice from here on: a later fleet answer must not undo it.
      setPlanPicked(true);
      dispatch({ type: "setPlan", planId });
      void startPaymentInternal(planId);
    },
    [plans, setPlanPicked, startPaymentInternal],
  );

  const chooseFleetSize = useCallback(
    (fleetSize: FleetSize) => {
      fleetSizeRef.current = fleetSize;
      const s = stateRef.current;
      // Before the card only: the plan is fixed once an intent exists for it,
      // and "Change plan" is the way to move then.
      if (s.step !== "account" || s.payment.paid) return;
      const next = planForFleetSize(fleetSize, {
        currentPlanId: s.planId,
        planChosenByVisitor: planPickedRef.current,
        catalogue: plans,
      });
      if (next) dispatch({ type: "setPlan", planId: next });
    },
    [plans],
  );

  // ---- the card step's one-time offer ------------------------------------

  /** The account's own record of the offer, read whenever the card step opens. */
  useEffect(() => {
    if (state.step !== "payment" || exitOfferSeen || isMockSignup()) return;
    let cancelled = false;
    void fetchSignupMeta()
      .then((meta) => {
        if (!cancelled && meta?.exitOfferSeenAt) setExitOfferSeen(true);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [state.step, exitOfferSeen]);

  const offerProps = useCallback(
    () => ({
      plan: stateRef.current.planId ?? undefined,
      // Item 5: where the offer was, so shown / accepted / dismissed can be read per step.
      surface: "signup",
      page: `signup:${stateRef.current.step}`,
      ...(fleetSizeRef.current ? { fleet_size: fleetSizeRef.current } : {}),
    }),
    [],
  );

  const noteExitOfferShown = useCallback(
    (trigger: "exit_intent" | "close" | "back") => {
      setExitOfferSeen(true);
      writeExitOfferSeen();
      if (!isMockSignup()) captureSignup("exit_offer_shown", { ...offerProps(), trigger });
      void signupExitOfferSeen().catch((e) =>
        console.warn("[onboarding] could not record the exit offer on the account", e),
      );
    },
    [offerProps],
  );

  const trackExitOffer = useCallback(
    (event: "exit_offer_accepted" | "exit_offer_dismissed" | "finish_later_requested") => {
      if (!isMockSignup()) captureSignup(event, offerProps());
    },
    [offerProps],
  );

  const sendFinishLaterLink = useCallback(async (): Promise<boolean> => {
    try {
      const current = await currentOfferInBrowser();
      const leaveCode = current.campaign?.code ?? current.leaveOfferCode ?? EXIT_OFFER_CODE;
      await signupFinishLaterSend(leaveCode);
      return true;
    } catch (e) {
      console.warn("[onboarding] could not send the finish-later link", toOnboardingError(e));
      return false;
    }
  }, []);

  /*
   * "Open in Safari / Chrome" from inside Facebook or Instagram (Neema,
   * 2026-11-26). The code on the card step rides along so the other browser
   * opens on the same price; the server drops it when it is not live.
   */
  const makeBrowserHandoffLink = useCallback(async (): Promise<string | null> => {
    const s = stateRef.current;
    try {
      const res = await signupBrowserHandoff(s.payment.promo?.displayCode ?? null, inApp);
      return handoffLink(res.token);
    } catch (e) {
      console.warn("[onboarding] could not make the browser handoff link", toOnboardingError(e));
      return null;
    }
  }, [inApp]);

  const applyPromoCode = useCallback(
    async (raw: string | null): Promise<string | null> => {
      const s = stateRef.current;
      if (s.step !== "payment" || s.payment.paid || !s.planId) return null;
      if (raw === null) {
        clearReferralCodeInDocument();
        promoDroppedRef.current = true;
        await startPaymentInternal(s.planId);
        return null;
      }
      const code = normalizeReferralCode(raw);
      if (!code) return promoRejectionText("not_found");
      if (s.payment.promo?.displayCode === code) return null;

      /*
       * DEV ONLY: a pretend code, to see the applied-code screen without a real
       * campaign. It changes what the screen SAYS and nothing else — the Stripe
       * intent is untouched, so paying still charges the full price. Compiled
       * out of production builds. Remove clears it like any other code.
       */
      if (process.env.NODE_ENV === "development" && DEV_PREVIEW_CODES[code]) {
        const plan = getSignupPlan(s.planId, plans);
        const offer = DEV_PREVIEW_CODES[code];
        const off = offer.discountType === "percent" ? (offer.discountValue / 100) * (plan?.amountCents ?? 0) : offer.discountValue * 100;
        dispatch({
          type: "payment",
          patch: { promo: offer, amountDueCents: Math.max(0, Math.round((plan?.amountCents ?? 0) - off)), promoNotice: null },
        });
        return null;
      }
      // Checked before anything changes, so a typo never throws away a code
      // that is already applied.
      try {
        const check = await lookupPromoCode(code, s.planId);
        if (!check.valid) return promoRejectionText(check.reason);
      } catch (e) {
        return promoRejectionText(toOnboardingError(e).code === "RATE_LIMITED" ? "rate_limited" : "unavailable");
      }
      writeReferralCodeInDocument(code);
      promoDroppedRef.current = false;
      await startPaymentInternal(s.planId);
      return null;
    },
    [startPaymentInternal, plans],
  );

  // See the note on `startPaymentRef`.
  startPaymentRef.current = startPayment;

  const markPaid = useCallback(async () => {
    const s = stateRef.current;
    if (s.step !== "payment") {
      console.warn("[onboarding] markPaid ignored outside the payment step");
      return;
    }
    if (markPaidInFlightRef.current) return;
    markPaidInFlightRef.current = true;
    dispatch({ type: "busy", busy: true });
    dispatch({ type: "error", error: null });
    try {
      // The client saw the PaymentIntent reach `succeeded` or `processing`. Ask
      // the server to confirm it against Stripe — a card that has just cleared
      // can take a beat to flip the subscription to `active`, so give it three
      // looks before moving on.
      let dto: ResumeSignupDTO | null = null;
      let lastError: OnboardingError | null = null;
      for (const wait of [0, 1200, 2500]) {
        if (wait) await sleep(wait);
        try {
          const { signup } = await signupResume();
          dto = signup;
          if (signup?.paid) break;
        } catch (e) {
          lastError = toOnboardingError(e);
        }
      }

      if (lastError && isSessionLoss(lastError)) {
        handleSessionLoss(lastError);
        return;
      }

      if (dto?.business) {
        dispatch({ type: "business", patch: draftFromSnapshot(dto.business) });
      }
      dispatch({ type: "payment", patch: { paid: Boolean(dto?.paid) } });
      // The card went through on Stripe's side. `confirmed` is whether our
      // server had seen the subscription go active by now (see the loop above).
      if (!isMockSignup()) {
        captureStepCompleted(5, { confirmed: Boolean(dto?.paid) });
        void saveLead("card");
      }

      // Advance even when the server could not confirm yet: an async payment
      // method sits in `processing` for minutes, and holding a paying customer
      // on a card form they have already completed is worse than starting the
      // build while Stripe settles. `signup-provision` re-verifies the money
      // before it writes anything, so nothing can be provisioned on an unpaid
      // subscription — the worst case is a PAYMENT_INCOMPLETE the boot screen
      // already knows how to retry.
      //
      // There is nothing left to ask for: the business name, the web address and
      // the terms were all answered on the account step, before the card.
      await continueToProvisioning();
    } finally {
      markPaidInFlightRef.current = false;
      dispatch({ type: "busy", busy: false });
    }
  }, [continueToProvisioning, handleSessionLoss]);

  /**
   * feat-021 · "Skip for now, I'll add it later". The trial subscription is
   * already made (the card step made it); the portal is built with no card and
   * the person is signed in to it. The leave popup never shows after this.
   * The server checks the switch again and refuses if it is off, in which case
   * the build screen shows the error and the card step is one tap away.
   */
  const [cardSkipEnabled, setCardSkipEnabled] = useState(false);
  // "Continue with Apple" / "Continue with Google" appear once that provider
  // is switched on in Supabase (Google also stays on where the Vercel switch says so).
  const [appleEnabled, setAppleEnabled] = useState(false);
  const [googleOn, setGoogleOn] = useState(GOOGLE_ENABLED);
  useEffect(() => {
    let live = true;
    void oauthProvidersInBrowser().then((on) => {
      if (!live) return;
      setAppleEnabled(on.apple);
      if (on.google) setGoogleOn(true);
    });
    return () => {
      live = false;
    };
  }, []);
  const [cardSkipping, setCardSkipping] = useState(false);
  useEffect(() => {
    if (state.step !== "payment" || isMockSignup()) return;
    let live = true;
    void cardSkipEnabledInBrowser().then((on) => {
      if (live) setCardSkipEnabled(on);
    });
    return () => {
      live = false;
    };
  }, [state.step]);

  const skipCard = useCallback(async () => {
    const s = stateRef.current;
    if (s.step !== "payment" || s.busy || markPaidInFlightRef.current) return;
    markPaidInFlightRef.current = true;
    setCardSkipping(true);
    markCardSkipRequested();
    // The leave popup is for someone leaving; this person is going in.
    try {
      writeExitOfferSeen();
    } catch {
      /* storage blocked */
    }
    setExitOfferSeen(true);
    if (!isMockSignup()) {
      const phone = typeof window !== "undefined" && window.matchMedia?.("(max-width: 640px)").matches;
      captureSignup("signup_card_skipped", {
        step: 5,
        step_name: "card",
        ...promoCodeProps(),
        // Go-live checks item 6: where the visitor came from, when known.
        ...(readUtm() ?? {}),
        ...(readFbclid() ? { fbclid: readFbclid() } : {}),
        // The page tag (src=turo-alt) and the Google click id, when known.
        ...readSignupSource(),
        device: phone ? "phone" : "desktop",
      });
      captureStepCompleted(5, { skipped: true });
      void saveLead("card");
    }
    try {
      await continueToProvisioning();
    } finally {
      markPaidInFlightRef.current = false;
    }
  }, [continueToProvisioning]);

  // With no payment page at signup (Neema, 20 Dec, item 6): as soon as the trial
  // is set up, go straight on to building the workspace with no card. Not while
  // the card step is on (Neema, 2 Jan 2027): there the person chooses, a card
  // or "Skip for now".
  const autoSkippedRef = useRef(false);
  useEffect(() => {
    if (CARD_STEP_AT_SIGNUP || state.step !== "payment" || isMockSignup()) return;
    if (!state.payment.clientSecret || state.payment.paid || autoSkippedRef.current) return;
    autoSkippedRef.current = true;
    void skipCard();
  }, [state.step, state.payment.clientSecret, state.payment.paid, skipCard]);

  const updateBusiness = useCallback((patch: Partial<BusinessDraft>) => {
    dispatch({ type: "business", patch });
  }, []);

  /**
   * Live availability for the web-address field.
   *
   * Two backends, because the field moved to a step that runs BEFORE the auth
   * user exists:
   *
   * - **Signed in, with a signup in flight** — `signup-slug-check`. It is the
   *   authoritative endpoint, it rate-limits per user and it returns
   *   server-generated suggestions. Unchanged, and still deployed as it is.
   * - **Not signed in yet** — a direct read of `tenants`. That endpoint refuses
   *   an anonymous caller by design (SIGNUP_NOT_FOUND without a `d247_signup`
   *   blob), and its availability test is the same one-row lookup that
   *   `tenants_public_select` already grants `anon`. See `slugAvailabilityAnon`.
   *
   * A SIGNUP_NOT_FOUND or UNAUTHENTICATED from the endpoint falls through to the
   * anon path rather than surfacing: it means the session is not one that
   * endpoint serves (a Google user before `signup-begin-oauth` has stamped
   * them), which is not something the operator can act on.
   *
   * Shape and the reserved list are answered locally, with no round trip at all.
   */
  const checkSlug = useCallback(async (raw: string): Promise<SlugCheckResult> => {
    const shape = checkSlugShape(raw);
    if (!shape.ok) {
      return {
        slug: shape.slug,
        available: false,
        reason: shape.problem === "reserved" ? "reserved" : "invalid",
        suggestions: [],
      };
    }
    const slug = shape.slug;
    const companyName = stateRef.current.business.companyName.trim();

    const viaEndpoint = async (): Promise<SlugCheckResult | null> => {
      const { data } = await getBrowserSupabase().auth.getSession();
      if (!data.session) return null;
      try {
        const res = await signupSlugCheck({ slug, companyName: companyName || undefined });
        return {
          slug: res.slug ?? slug,
          available: Boolean(res.available),
          reason: res.reason ?? (res.available ? "ok" : "taken"),
          suggestions: Array.isArray(res.suggestions) ? res.suggestions : [],
        };
      } catch (e) {
        const error = toOnboardingError(e);
        // The three slug verdicts also arrive as error codes (that is how the
        // endpoint reports them). Fold them back into a result so the field
        // renders one consistent UI wherever the verdict came from.
        if (error.code === "SLUG_TAKEN") {
          return { slug, available: false, reason: "taken", suggestions: suggestionsFrom(error) };
        }
        if (error.code === "SLUG_RESERVED") {
          return { slug, available: false, reason: "reserved", suggestions: suggestionsFrom(error) };
        }
        if (error.code === "SLUG_INVALID") {
          return { slug, available: false, reason: "invalid", suggestions: [] };
        }
        if (error.code === "SIGNUP_NOT_FOUND" || isSessionLoss(error)) return null;
        throw e;
      }
    };

    try {
      return (await viaEndpoint()) ?? (await slugAvailabilityAnon(slug));
    } catch (e) {
      const error = toOnboardingError(e);
      if (isSessionLoss(error)) {
        handleSessionLoss(error);
      }
      // We could not perform the check. Reporting "taken" would block a
      // legitimate address over a network blip, and reporting "available" would
      // promise something we did not verify — so the field renders an
      // "unchecked" state from `reason: "unknown"` and lets the operator
      // continue. `signup-provision` re-checks the slug authoritatively and
      // answers a recoverable SLUG_TAKEN if we were wrong.
      return { slug, available: true, reason: "unknown", suggestions: [] };
    }
  }, [handleSessionLoss]);

  /**
   * Safe to press as often as the operator likes: `signup-provision` returns the
   * existing tenant when one exists and never re-touches Stripe money.
   *
   * It re-reads the draft rather than closing over one, because the boot
   * screen's inline "pick a different address" panel edits `state.business` and
   * this is the button it hands the operator afterwards.
   */
  const retryProvision = useCallback(async () => {
    const s = stateRef.current;
    if (s.step !== "provisioning") {
      console.warn("[onboarding] retryProvision ignored outside provisioning");
      return;
    }
    if (s.provisioning.phase === "running") return;
    await continueToProvisioning();
  }, [continueToProvisioning]);

  /**
   * The step components' only channel back into the shell.
   *
   * PAYMENT_EXPIRED is intercepted rather than merely displayed. The payment
   * step raises it when Stripe refuses to confirm the PaymentIntent at all —
   * the subscription went `incomplete_expired` (~23 h), or the intent was
   * cancelled, or it is otherwise unconfirmable. Nothing was charged, but the
   * secret in state is dead: painting a banner and leaving it in place would
   * keep `<Elements>` mounted on the dead intent, keep the footer's
   * "Pay $199 and continue" enabled, and re-produce the identical error on
   * every press — with the banner promising a fresh attempt that never came.
   * So the shell does what the copy says and mints a new intent, keeping the
   * explanation on screen across the swap.
   */
  const setError = useCallback(
    (e: OnboardingError | null) => {
      if (e?.code === "PAYMENT_EXPIRED" && stateRef.current.step === "payment") {
        dispatch({ type: "error", error: e });
        // Server-side idempotent: it reuses or replaces the incomplete
        // subscription and never charges twice.
        void startPaymentInternal(stateRef.current.planId, e);
        return;
      }
      dispatch({ type: "error", error: e });
    },
    [startPaymentInternal],
  );

  // -------------------------------------------------------------------------
  // Leave-while-writing guard
  // -------------------------------------------------------------------------

  useEffect(() => {
    // Only while the server is mid-write. A beforeunload on a form the user has
    // not paid for is user-hostile and gets the site penalised.
    if (!(state.step === "provisioning" && state.provisioning.phase === "running")) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [state.step, state.provisioning.phase]);

  // -------------------------------------------------------------------------

  // Resolved against the live catalogue first, then the hardcoded one. The
  // second lookup inside `getSignupPlan` is what keeps someone moving whose plan
  // an admin has hidden since they started — `signup_plans` only serves visible
  // rows to anon, so their id is simply absent from `plans`.
  const plan: SignupPlan | null = useMemo(
    () => (state.planId ? getSignupPlan(state.planId, plans) ?? null : null),
    [state.planId, plans],
  );

  const value = useMemo<OnboardingContextValue>(
    () => ({
      state,
      plan,
      isOpen,
      hasResumableSignup,
      open,
      requestClose,
      submitAccount,
      submitTenantDetails,
      submitAttribution,
      submitPassword,
      startGoogleSignup,
      signInExisting,
      useDifferentEmail,
      verifyEmailCode,
      resendEmailCode,
      verifyError,
      clearVerifyError,
      signInInstead,
      startPayment,
      markPaid,
      applyPromoCode,
      updateBusiness,
      checkSlug,
      retryProvision,
      setError,
    }),
    [
      submitAttribution,
      submitPassword,
      state,
      plan,
      isOpen,
      hasResumableSignup,
      open,
      requestClose,
      submitAccount,
      submitTenantDetails,
      startGoogleSignup,
      signInExisting,
      useDifferentEmail,
      verifyEmailCode,
      resendEmailCode,
      verifyError,
      clearVerifyError,
      verifyEmailCode,
      resendEmailCode,
      verifyError,
      clearVerifyError,
      signInInstead,
      startPayment,
      markPaid,
      applyPromoCode,
      updateBusiness,
      checkSlug,
      retryProvision,
      setError,
    ],
  );

  const shellValue = useMemo<OnboardingShellValue>(
    () => ({
      resolving: resolving || openingPortal,
      planSwitchBlocked,
      plans,
      accountMode,
      googleEnabled: googleOn && !inApp,
      appleEnabled: appleEnabled && !inApp,
      inAppBrowser: inApp,
      makeBrowserHandoffLink,
      verifySentAt,
      changePlan,
      chooseFleetSize,
      exitOfferSeen,
      noteExitOfferShown,
      trackExitOffer,
      sendFinishLaterLink,
      cardSkipEnabled,
      skipCard,
      cardSkipping,
      accountResumePage,
      takeAccountResumePage,
    }),
    [
      resolving,
      openingPortal,
      planSwitchBlocked,
      plans,
      accountMode,
      inApp,
      appleEnabled,
      googleOn,
      verifySentAt,
      changePlan,
      chooseFleetSize,
      exitOfferSeen,
      noteExitOfferShown,
      trackExitOffer,
      sendFinishLaterLink,
      makeBrowserHandoffLink,
      cardSkipEnabled,
      skipCard,
      cardSkipping,
      accountResumePage,
      takeAccountResumePage,
    ],
  );

  // One screen from "Starting your free trial…" to the portal (Hamza, 24 Dec):
  // two of them, one after the other, looked like the page loading again.
  const overlayMounted =
    state.step === "provisioning" || state.step === "done" || (isOpen && !resolving && !openingPortal && isStartingTrial(state));

  return (
    <OnboardingContext.Provider value={value}>
      <OnboardingShellContext.Provider value={shellValue}>
        {children}
        <OnboardingScreen />
        {overlayMounted && <ProvisioningScreen />}
      </OnboardingShellContext.Provider>
    </OnboardingContext.Provider>
  );
}
