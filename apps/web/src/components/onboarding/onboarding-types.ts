import type { ReactNode } from "react";
import type { SignupPlan, SignupPlanId } from "@/lib/plans";
import type { PromoOffer } from "@/lib/promo-offer";
import type { SignupAttribution } from "@/lib/signup-attribution";
import { DEFAULT_BRAND_COLOR, DEFAULT_SITE_THEME, type SiteTheme } from "@/lib/signup-look";

// ---------------------------------------------------------------------------
// Steps
// ---------------------------------------------------------------------------
/**
 * The flow is `plan -> account -> payment -> provisioning -> done`.
 *
 * There is deliberately no `business` step any more. It used to sit between
 * payment and provisioning and ask for the company name, location, fleet size,
 * opening hours and branding — AFTER the card had been charged, which is the
 * worst possible place to discover a validation problem. Everything the server
 * actually requires to mint a tenant (a company name and an accepted terms box)
 * now lives on the `account` step, alongside the web address the operator picks
 * for themselves; everything else is collected by the portal's own first-run
 * wizard, where it can be edited afterwards.
 */
export type SignupStep =
  | "plan"
  | "account"
  /**
   * The emailed code, between the account form and everything that costs money.
   * Only ever reached when `signup-begin` answered `requiresVerification` — see
   * the note on that field for why the server decides and not the browser.
   */
  | "verify"
  | "payment"
  | "provisioning"
  | "done";

// ---------------------------------------------------------------------------
// Errors. `code` is the contract; `message` is a server-supplied fallback.
// The UI ALWAYS prefers SIGNUP_ERROR_COPY[code] and only falls back to
// `message` for codes it does not know (forward compatibility).
// ---------------------------------------------------------------------------
export type SignupErrorCode =
  // --- validation (400)
  | "INVALID_BODY"
  | "VALIDATION_FAILED"
  | "WEAK_PASSWORD"
  | "EMAIL_INVALID"
  | "EMAIL_DISPOSABLE"
  | "PLAN_UNKNOWN"
  // A Drive247 promo / referral code that cannot be used (signup-payment-intent-v2).
  // The dialog drops the code and carries on at the full price, saying why.
  | "PROMO_INVALID"
  | "TERMS_NOT_ACCEPTED"
  | "SLUG_INVALID"
  // --- identity / conflict (409)
  | "SLUG_RESERVED"
  | "SLUG_TAKEN"
  // `signup-begin` no longer emits these two: telling an unauthenticated caller
  // whether an arbitrary address belongs to Drive247 staff or to a renter on
  // some tenant's booking site is a disclosure the UI never needed — all three
  // "already taken" cases now come back as EMAIL_EXISTS_SIGN_IN, whose next
  // action ("sign in instead") is identical. Kept in the union, and handled by
  // the account step, because the code list is a server-owned contract and an
  // older deployment may still send them.
  | "EMAIL_IS_STAFF"
  | "EMAIL_IS_CUSTOMER"
  | "EMAIL_IN_SIGNUP"
  | "EMAIL_EXISTS_SIGN_IN"
  | "ALREADY_PROVISIONED"
  | "PROVISION_IN_PROGRESS"
  // --- auth (401/404)
  | "UNAUTHENTICATED"
  | "SIGNUP_NOT_FOUND"
  | "SIGN_IN_FAILED"
  // --- money (402)
  | "PAYMENT_REQUIRED"
  | "PAYMENT_INCOMPLETE"
  | "PAYMENT_EXPIRED"
  | "CARD_DECLINED"
  | "CARD_AUTH_FAILED"
  // --- password recovery (400/500)
  // `signup-password-reset` deliberately collapses "no such account", "wrong
  // code", "expired code", "already used" and "not an account we may reset"
  // into RESET_CODE_INVALID. Distinguishing them would hand an unauthenticated
  // caller an existence oracle, which the request step is careful to close.
  | "RESET_CODE_INVALID"
  | "RESET_PASSWORD_WEAK"
  | "RESET_FAILED"
  // --- "Email me a link to finish later" (signup-finish-later): the link is
  // expired, used up, or not one we sent.
  | "FINISH_LINK_INVALID"
  // --- infrastructure
  | "STRIPE_UNAVAILABLE"
  | "STRIPE_JS_UNAVAILABLE"
  | "CONFIG_MISSING"
  | "RATE_LIMITED"
  | "NETWORK"
  | "SESSION_LOST"
  | "INTERNAL";

export interface OnboardingError {
  code: SignupErrorCode;
  /** Server message. Used only when `code` is unknown to the copy map. */
  message: string;
  /** Code-specific payload, e.g. { field: "slug" } or { suggestions: string[] } or { env: "..." }. */
  detail?: Record<string, unknown>;
}

/**
 * User-facing copy. Every string must be true of the system as built — do not
 * promise emails, refunds or plan changes the code does not perform.
 */
export const SIGNUP_ERROR_COPY: Record<SignupErrorCode, string> = {
  INVALID_BODY: "Something went wrong sending that. Please try again.",
  VALIDATION_FAILED: "Please check the highlighted fields and try again.",
  WEAK_PASSWORD:
    "Choose a password with at least 8 characters, including a letter and a number.",
  EMAIL_INVALID: "That doesn't look like a valid email address.",
  EMAIL_DISPOSABLE:
    "Please use a permanent business email address — this is the login for your portal.",
  PLAN_UNKNOWN: "That plan is no longer available. Please pick a plan again.",
  PROMO_INVALID: "Your promo code can't be used, so you're subscribing at the full price.",
  TERMS_NOT_ACCEPTED: "Please accept the Terms and Privacy Policy to continue.",
  SLUG_INVALID:
    "Your web address must start with a letter and use only lowercase letters, numbers and hyphens.",
  SLUG_RESERVED: "That web address is reserved. Please choose another one.",
  SLUG_TAKEN: "That web address is already taken. Try one of the suggestions below.",
  EMAIL_IS_STAFF:
    "This email already has a Drive247 portal account. Sign in at your portal instead, or use a different email address.",
  EMAIL_IS_CUSTOMER:
    "This email is already registered as a renter on a Drive247 booking site. Please use a different email address for your operator account.",
  EMAIL_IN_SIGNUP:
    // feat-001: since the 3-step signup, most people here never chose a
    // password (that happens in the portal), so say how to get in without one.
    // Also shown from "Sign in with my password" to a finished account, so it
    // must not say the signup is unfinished (Haris's QA, 8 Dec).
    "Enter your email and password. Never set a password? Tap \"Forgot password?\" and we'll email you a code.",
  EMAIL_EXISTS_SIGN_IN:
    "An account already exists for this email. Enter your password to continue, or use a different email address.",
  ALREADY_PROVISIONED: "Your portal is already set up.",
  PROVISION_IN_PROGRESS:
    "We're already building your portal. Give it a moment — this page will update on its own.",
  UNAUTHENTICATED: "Your session expired. Please sign in again to continue.",
  SIGNUP_NOT_FOUND: "We couldn't find a signup in progress for this account.",
  SIGN_IN_FAILED: "Wrong email or password. Please try again, or create an account if you're new.",
  PAYMENT_REQUIRED: "We couldn't confirm your payment. Please complete the payment step.",
  PAYMENT_INCOMPLETE:
    "Your payment hasn't finished going through yet. Please complete it to continue.",
  PAYMENT_EXPIRED:
    "That payment attempt expired before it completed. You have not been charged — let's start a fresh one.",
  CARD_DECLINED:
    "Your card was declined. Try a different card, or check with your bank and try again.",
  CARD_AUTH_FAILED:
    "Your bank didn't approve that verification. Please try again, or use a different card.",
  // Never says whether the address exists — see the union comment.
  RESET_CODE_INVALID: "That code isn't right or has expired. Request a new one.",
  // Must state the SAME rule the client checklist and `signup-begin` enforce
  // (10+, a letter, a number). It previously said 8, which contradicted the
  // checklist rendered directly above it in the same panel.
  RESET_PASSWORD_WEAK:
    "Use at least 8 characters, including a letter and a number.",
  RESET_FAILED:
    "We couldn't set your new password. Request a new code and try again.",
  FINISH_LINK_INVALID:
    "That link has expired. Sign in below to pick up where you left off.",
  STRIPE_UNAVAILABLE:
    "We couldn't reach our payment provider. No charge was made. Please try again in a moment.",
  STRIPE_JS_UNAVAILABLE:
    "The secure payment form couldn't load. Check your connection or any ad blocker, then try again.",
  CONFIG_MISSING:
    "Signup is temporarily unavailable — our team has been alerted. Please email support@drive-247.com and we'll set you up directly.",
  RATE_LIMITED: "Too many attempts. Please wait a few minutes and try again.",
  NETWORK: "We couldn't reach our servers. Check your connection and try again.",
  SESSION_LOST: "Your session expired. Please sign in again to continue.",
  INTERNAL: "Something went wrong on our end. Please try again.",
};

/**
 * Codes the operator can fix themselves without leaving the boot screen. All
 * four are about the web address, so the provisioning screen answers them with
 * an inline "pick a different address" panel rather than sending a customer who
 * has already paid back through a form.
 */
export const RECOVERABLE_PROVISION_CODES: readonly SignupErrorCode[] = [
  "SLUG_TAKEN",
  "SLUG_RESERVED",
  "SLUG_INVALID",
  "VALIDATION_FAILED",
  "TERMS_NOT_ACCEPTED",
] as const;

// ---------------------------------------------------------------------------
// Provisioning milestones. Ordered; length is exactly 8 and drives the boot
// progress bar. These strings are ALSO written by signup-provision — do not
// rename one side only.
// ---------------------------------------------------------------------------
export type ProvisionMilestone =
  | "validated"
  | "payment_verified"
  | "brand_ready"
  | "workspace_created"
  | "account_linked"
  | "billing_ready"
  | "subscription_linked"
  | "site_published";

export const PROVISION_MILESTONES: readonly ProvisionMilestone[] = [
  "validated",
  "payment_verified",
  "brand_ready",
  "workspace_created",
  "account_linked",
  "billing_ready",
  "subscription_linked",
  "site_published",
] as const;

/** Boot-screen line copy. Present tense while running, past tense when done. */
export const MILESTONE_COPY: Record<
  ProvisionMilestone,
  { running: string; done: string }
> = {
  validated: { running: "Checking your details", done: "Details checked" },
  payment_verified: { running: "Confirming your payment", done: "Payment confirmed" },
  brand_ready: { running: "Building your colour palette", done: "Brand palette ready" },
  workspace_created: { running: "Creating your workspace", done: "Workspace created" },
  account_linked: { running: "Setting up your owner account", done: "Owner account ready" },
  billing_ready: { running: "Setting up your billing", done: "Billing ready" },
  subscription_linked: { running: "Activating your subscription", done: "Subscription active" },
  site_published: { running: "Publishing your booking site", done: "Booking site published" },
};

/**
 * The only milestone with a genuinely variable duration (it makes an OpenAI
 * call). After this many ms on this milestone we show an honest "still working"
 * hint rather than inventing sub-progress. All other milestones show a plain
 * spinner because they have NO observable sub-progress.
 */
export const SLOW_MILESTONE: ProvisionMilestone = "brand_ready";
export const SLOW_MILESTONE_HINT_MS = 6000;

// ---------------------------------------------------------------------------
// Tenant identity
//
// What is LEFT of the old business form. `signup-provision` requires exactly
// two things from the operator — a company name and an accepted terms box — and
// honours a `slug` when one is supplied. Those three now sit on the account
// step, before any money moves, so a name that cannot become a legal hostname
// is caught while the form is still free to fix.
//
// Everything the old step also asked for (location, phone, fleet size, vehicle
// type, brand colours, logo, opening hours) is gone from this flow. All of it is
// optional server-side, all of it is editable in the portal afterwards, and
// asking for it here meant a paid customer sitting in front of a nine-field form
// before they could reach the thing they had just bought.
// ---------------------------------------------------------------------------

export interface BusinessDraft {
  /** Trading name. Written to `tenants.company_name` and used for the brand palette. */
  companyName: string;
  /**
   * The subdomain the operator chose: `{slug}.drive-247.com` and
   * `{slug}.portal.drive-247.com`.
   *
   * Typed by the operator now, not derived behind their back. It is sent to
   * `signup-provision` as `ProvisionRequest.slug`, which validates and claims it
   * — so an address the operator saw confirmed as free is the address they get,
   * and a collision is reported against a field they can actually edit.
   */
  slug: string;
  /**
   * True once the operator edits the web address by hand. While it is false the
   * field tracks the company name; the first keystroke in it stops that for
   * good, so auto-derivation can never overwrite a deliberate choice.
   */
  slugTouched: boolean;
  acceptedTerms: boolean;
  /**
   * "City and state", free text ("Houston, TX"). Asked under the business name
   * so the team can look the business up and find another number to call.
   * Saved as a signup answer (`signup_attribution.city_state`), never as the
   * tenant's address: that one is the booking site's real address.
   */
  cityState: string;
  /**
   * The brand colour, one of SIGNUP_BRAND_COLORS (lib/signup-look.ts). Starts
   * on the v2 default, so leaving it alone is a real answer.
   */
  brandColor: string;
  /** The booking site's starting theme. Starts dark, the column's default. */
  siteTheme: SiteTheme;
}

export const EMPTY_BUSINESS_DRAFT: BusinessDraft = {
  companyName: "",
  slug: "",
  slugTouched: false,
  acceptedTerms: false,
  cityState: "",
  brandColor: DEFAULT_BRAND_COLOR,
  siteTheme: DEFAULT_SITE_THEME,
};

// ---------------------------------------------------------------------------
// Slug availability
// ---------------------------------------------------------------------------
export interface SlugCheckResult {
  /** The NORMALISED slug that was evaluated (may differ from what was typed). */
  slug: string;
  available: boolean;
  /**
   * `"unknown"` is a CLIENT-ONLY verdict the server never sends. It means the
   * availability lookup itself failed — offline, a 500, a dead endpoint — and is
   * kept distinct from `"ok"` so the field can say "we couldn't check this"
   * rather than showing a green tick it did not earn. `available` is true
   * alongside it so a network blip does not block a legitimate address;
   * `signup-provision` re-checks authoritatively either way.
   */
  reason: "ok" | "reserved" | "invalid" | "taken" | "unknown";
  suggestions: string[];
}

// ---------------------------------------------------------------------------
// Card type (Neema, 6 Dec 2026)
// ---------------------------------------------------------------------------
/** Stripe's `card.funding` for the card saved at the card step, as the server reports it. */
export type CardFunding = "prepaid" | "debit" | "credit" | "unknown";

// Neema, 7 Dec: nothing about prepaid cards during signup ("it's negative").
// The card's type is still recorded; the portal shows a bar with Change card
// while the card on file is prepaid (apps/portal prepaid-card-banner).

export function isCardFunding(v: unknown): v is CardFunding {
  return v === "prepaid" || v === "debit" || v === "credit" || v === "unknown";
}

// ---------------------------------------------------------------------------
// Provisioning + result
// ---------------------------------------------------------------------------
export interface ProvisionResult {
  tenantId: string;
  slug: string;
  companyName: string;
  portalUrl: string;
  bookingUrl: string;
  /** Non-null only when SIGNUP_PORTAL_MAGICLINK is on server-side AND the link minted. */
  portalSignInUrl: string | null;
  /** false ⇒ the booking site is live but some pages still show Drive247 default copy. */
  contentSeeded: boolean;
}

export interface ProvisioningState {
  /** Milestones the SERVER confirmed. Never predicted, never advanced by a timer. */
  completed: ProvisionMilestone[];
  phase: "idle" | "running" | "succeeded" | "failed";
  failure: OnboardingError | null;
  /** Date.now() when the currently-active milestone was first observed. */
  activeSince: number | null;
}

export const EMPTY_PROVISIONING_STATE: ProvisioningState = {
  completed: [],
  phase: "idle",
  failure: null,
  activeSince: null,
};

// ---------------------------------------------------------------------------
// Canonical dialog state
// ---------------------------------------------------------------------------
export interface OnboardingState {
  step: SignupStep;
  planId: SignupPlanId | null;
  account: { fullName: string; email: string } | null;
  payment: {
    stripeCustomerId: string | null;
    stripeSubscriptionId: string | null;
    clientSecret: string | null;
    publishableKey: string | null;
    mode: "test" | "live" | null;
    paid: boolean;
    /**
     * What the first invoice actually asks for, from Stripe — below the plan
     * price when a Drive247 promo / referral code applies. Null = plan price.
     */
    amountDueCents?: number | null;
    /** The promo / referral code applied to this subscription, if any. */
    promo?: PromoOffer | null;
    /** Why a code the visitor carried was dropped (shown on the card step). */
    promoNotice?: string | null;
    /** "setup" = free trial: save the card, charge nothing today. */
    intentType?: "payment" | "setup";
    /** Free-trial length on this subscription; 0 = paid today. */
    trialDays?: number;
    /** When the trial ends and the card is first charged (ISO). */
    trialEndsAt?: string | null;
    /** The server's money figures for this subscription (feat-001 spec 08.12). */
    bill?: SignupBillView | null;
    /** The saved card's type, once signup-provision has looked (null = not known yet). */
    cardFunding?: CardFunding | null;
  };
  business: BusinessDraft;
  provisioning: ProvisioningState;
  result: ProvisionResult | null;
  /** Step-level banner. Cleared on entering any step. */
  error: OnboardingError | null;
  /** True while a network call owned by the current step is in flight. */
  busy: boolean;
  /** Non-null ⇒ render the "sign in to continue" panel instead of the create-account form. */
  signInPrompt: { email: string; reason: SignupErrorCode } | null;
  /** True when this session was resumed rather than started fresh (drives a banner). */
  resumed: boolean;
}

// ---------------------------------------------------------------------------
// Step component props
// ---------------------------------------------------------------------------

/** Everything the account step collects when it is creating the account. */
export interface AccountFormValues {
  fullName: string;
  email: string;
  password: string;
  companyName: string;
  /** Already normalised by the step — lowercase, `[a-z0-9-]`, no edge hyphens. */
  slug: string;
  acceptedTerms: boolean;
  /** "City and state", normalised. Sent to `signup-begin` with the answers. */
  cityState?: string;
  /** The look picked on the business page (lib/signup-look.ts). */
  brandColor?: string;
  siteTheme?: SiteTheme;
  /** "How did you hear about us?" and the optional phone number. */
  attribution: SignupAttribution;
  /** Honeypot. Always posted; a non-empty value means bot. */
  companyWebsite: string;
  /** Date.now() captured when the step mounted. */
  formStartedAt: number;
}

/**
 * The tenant half on its own.
 *
 * Two callers need it without the credential half: the Google button (the
 * identity comes back from Google, so only these three are ours to collect) and
 * the `tenant` mode below.
 */
export interface TenantFormValues {
  companyName: string;
  slug: string;
  acceptedTerms: boolean;
  /**
   * "City and state". Optional here: a draft saved before the question existed
   * has none, and the build must not stop for it. The forms require it.
   */
  cityState?: string;
  /** The picked brand colour. Optional for the same reason; the build defaults it. */
  brandColor?: string;
  /** The picked booking site theme. Optional for the same reason. */
  siteTheme?: SiteTheme;
  /** The owner's name, asked when Apple or Google sent none (Neema, 20 Dec, item 9). */
  ownerName?: string;
}

/**
 * `create` — the normal first-visit form: name, email, password, business name,
 * web address, terms.
 *
 * `tenant` — the recovery form. It renders ONLY the business name, web address
 * and terms, and is reached in one situation: a signup that is already paid for
 * but whose tenant details cannot be found (the draft lives in the operator's
 * own `user_metadata` and in `localStorage`, so this needs both to be missing —
 * a mid-payment device switch with a failed metadata write). Without it a paying
 * customer would be resumed onto a create-account form for an account they
 * already have.
 *
 * `attribution` — "How did you hear about us?" on its own. Google
 * signups skip the form that carries the question, so they answer here straight
 * after signing in. Anyone else who reaches the card with no answer sees it too.
 *
 * `password` — choose a password, on its own, AFTER the email code (Ghulam,
 * 2026-11-23: about you → business → code → password → card). The account
 * already exists and is signed in by then: `signup-begin` was given a random
 * stand-in the browser keeps until this screen replaces it (see
 * `submitAccount`). Google signups never see it.
 */
/**
 * What signup-payment-intent-v2 says about the money (feat-001 spec 08.12).
 * Mirrors `SignupBill` in supabase/functions/_shared/platform-promo-rules.ts,
 * where every figure is worked out. Whole cents; dates "YYYY-MM-DD" UTC.
 */
export interface SignupBillView {
  todayCents: number;
  firstChargeAt: string;
  firstChargeCents: number;
  /** 0 without a code; null for a code that never ends. */
  discountedBills: number | null;
  discountedBillCents: number;
  fullPriceCents: number;
}

export type AccountStepMode = "create" | "tenant" | "attribution" | "password";

/** The identity providers a signup can start with. */
export type OauthProvider = "google" | "apple";

export interface AccountStepProps {
  plan: SignupPlan;
  mode: AccountStepMode;
  initialValues: { fullName: string; email: string };
  /**
   * The tenant fields are CONTROLLED by the provider, unlike the credential
   * fields which the step owns.
   *
   * They have to outlive this component: they are re-rendered after a failed
   * `signup-begin`, they cross the Google redirect, and they are what the
   * provision is eventually built from. Local state would drop them on any of
   * those.
   */
  tenant: BusinessDraft;
  onTenantChange(patch: Partial<BusinessDraft>): void;
  signInPrompt: { email: string; reason: SignupErrorCode } | null;
  busy: boolean;
  error: OnboardingError | null;
  /**
   * Whether to offer "Continue with Google".
   *
   * Off unless `NEXT_PUBLIC_SIGNUP_GOOGLE_ENABLED` is "true". The button is
   * useless — a Supabase 400 — until a Google provider is configured on the
   * project AND `signup-begin-oauth` is deployed, and a sign-in button that
   * fails is worse than no button at all.
   */
  googleEnabled: boolean;
  /**
   * Whether "Continue with Apple" is offered: on once the Apple provider is
   * switched on in Supabase (lib/apple-sign-in.ts), never inside an in-app browser.
   */
  appleEnabled: boolean;
  onSubmit(values: AccountFormValues): void;
  /** `tenant` mode's submit: the account already exists and is paid for. */
  onSubmitTenant(values: TenantFormValues): void;
  /** `attribution` mode's submit. */
  onSubmitAttribution(values: SignupAttribution): void;
  /**
   * Leaves the page for Google, carrying these values across the
   * redirect. `attribution` is null when the question has not been answered yet.
   */
  onGoogle(
    values: TenantFormValues,
    provider: OauthProvider,
    attribution: SignupAttribution | null,
  ): void;
  /** Live availability for the web address. Debounced by the step. */
  onCheckSlug(slug: string): Promise<SlugCheckResult>;
  onSignIn(values: { email: string; password: string }): void;
  /** Clears signInPrompt and returns to the create-account form. */
  onUseDifferentEmail(): void;
  /**
   * "I already started — sign me in instead." Takes the email currently in the
   * form so the panel opens against the right account.
   */
  onSignInInstead(email: string): void;
}

export interface PaymentStepProps {
  plan: SignupPlan;
  /**
   * True while Stripe shows the full card form (number, expiry, CVC, country),
   * false for the compact saved-Link view. The screen goes two-column for the
   * tall form and stays one narrow column otherwise.
   */
  onWideChange?(wide: boolean): void;
  clientSecret: string | null;
  publishableKey: string | null;
  mode: "test" | "live" | null;
  busy: boolean;
  error: OnboardingError | null;
  /** Re-runs signup-payment-intent (expired PI, missing client secret, hard retry). */
  onRetryIntent(): void;
  /** PaymentIntent reached `succeeded` or `processing`. */
  onPaid(): void;
  /** Surfaces a Stripe-side failure to the shell. */
  onError(err: OnboardingError): void;
  /** What the first invoice asks for when a promo / referral code changed it. */
  amountDueCents?: number | null;
  /** The promo / referral code applied to this subscription, if any. */
  promo?: PromoOffer | null;
  /** Why a code the visitor carried was dropped. */
  promoNotice?: string | null;
  /** "setup" = free trial: the client secret saves the card instead of paying. */
  intentType?: "payment" | "setup";
  /** Free-trial length; 0 = paid today. */
  trialDays?: number;
  /** When the trial ends and the card is first charged (ISO). */
  trialEndsAt?: string | null;
  /** The server's money figures; the step shows these, not its own math. */
  bill?: SignupBillView | null;
  /** "Have a promo code?": apply a code, or remove the applied one with null. Resolves to a message, or null. */
  onApplyPromo?(code: string | null): Promise<string | null>;
  /** The owner's name, so the screen can address them. Display only. */
  ownerName?: string;
  /** The business being built, named in the screen's line. Display only. */
  companyName?: string;
  /** The chosen portal address, where Apple Wallet links to manage the plan. */
  portalSlug?: string;
  /**
   * The live plan catalogue, for "Change plan". The step offers the switch
   * whenever there is more than one plan and `onChangePlan` is given.
   */
  plans?: readonly SignupPlan[];
  /** Switch the plan being bought (a new intent is minted for it). */
  onChangePlan?(planId: SignupPlanId): void;
  /**
   * Whether the "Change plan" list is open, when the screen owns that state.
   * The screen needs it: with the list open, the top-right X (and Escape, and
   * a phone's back button) closes the list instead of offering the discount.
   * Left out, the step keeps the state itself.
   */
  planPickerOpen?: boolean;
  /** The step asks to open or close the "Change plan" list. */
  onPlanPickerOpenChange?(open: boolean): void;
  /**
   * Shown at the foot of the step, under the main button and "Skip for now":
   * the optional "Prefer Apple Pay? Open in Safari" line inside the Facebook /
   * Instagram app. Never above the card fields (Neema, 11 Dec 2026): in the app
   * the step must be finished where it is.
   */
  footSlot?: ReactNode;
  /**
   * Inside the Facebook / Instagram app (Ghulam, 11 Dec 2026): the Apple Pay / Google Pay buttons
   * that open Safari or Chrome. When given, the step is two screens: a choice (Pay with card, the
   * wallets, Skip) and then the card form alone.
   */
  walletSlot?: ReactNode;
  /**
   * With walletSlot: whether the card form is open (the second screen). Held by the signup screen,
   * whose top bar shows Back and whose footer shows the Stripe line on that screen (12 Dec review).
   */
  cardOpen?: boolean;
  onCardOpenChange?(open: boolean): void;
  /**
   * feat-021: "Skip for now, I'll add it later", under the main button. Given
   * only while the super-admin switch is on and the step is a free trial.
   */
  onSkip?(): void;
  /** feat-021: the skip is under way (the build screen is about to open). */
  skipping?: boolean;
}

// ---------------------------------------------------------------------------
// Context value
// ---------------------------------------------------------------------------
export interface OnboardingContextValue {
  /** The emailed code. Resolves true once the address is confirmed. */
  verifyEmailCode(code: string): Promise<boolean>;
  /** Send another, subject to the server's cooldown. */
  resendEmailCode(): Promise<void>;
  /** Kept out of the shared error channel: it belongs to one field. */
  verifyError: string | null;
  clearVerifyError(): void;
  state: OnboardingState;
  plan: SignupPlan | null;
  isOpen: boolean;
  /** True when app_metadata showed an unfinished signup on mount. */
  hasResumableSignup: boolean;

  open(planId: SignupPlanId): void;
  requestClose(): void;

  submitAccount(values: AccountFormValues): Promise<void>;
  /** `tenant`-mode submit: store the details and start provisioning straight away. */
  submitTenantDetails(values: TenantFormValues): Promise<void>;
  /** `attribution`-mode submit: save the answer and carry on to the next screen. */
  submitAttribution(values: SignupAttribution): Promise<void>;
  /** `password`-mode submit: replace the stand-in with their password, then the card. */
  submitPassword(password: string): Promise<void>;
  /** Stash the tenant details, then hand the browser to Google. Never returns. */
  startGoogleSignup(
    values: TenantFormValues,
    provider?: OauthProvider,
    attribution?: SignupAttribution | null,
  ): Promise<void>;
  signInExisting(values: { email: string; password: string }): Promise<void>;
  useDifferentEmail(): void;
  /** Switch to the sign-in panel for an email the user has already typed. */
  signInInstead(email: string): void;

  startPayment(): Promise<void>;
  markPaid(): Promise<void>;
  /**
   * The payment step's "Have a promo code?" field. A code is checked first and
   * only then applied (a new intent is minted with it); `null` removes the code
   * that is applied. Resolves to a message to show under the field, or null
   * when the code was applied / removed.
   */
  applyPromoCode(code: string | null): Promise<string | null>;

  updateBusiness(patch: Partial<BusinessDraft>): void;
  checkSlug(slug: string): Promise<SlugCheckResult>;

  retryProvision(): Promise<void>;

  setError(err: OnboardingError | null): void;
}
