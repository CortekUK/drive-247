"use client";

/**
 * Step 2 of the self-serve signup dialog — take the first subscription payment
 * INLINE, without ever leaving the dialog.
 *
 * How that is possible: `signup-payment-intent` creates the subscription with
 * `payment_behavior: "default_incomplete"` and
 * `payment_method_types: ["card"]`, then hands us the first invoice's
 * PaymentIntent client secret. Card-only is load-bearing — it means a 3-D
 * Secure challenge renders in Stripe's own iframe instead of a full-page
 * redirect, so `redirect: "if_required"` genuinely never redirects. The
 * `return_url` we pass is a legally-required fallback that is not expected to
 * fire.
 *
 * The second thing shaping this file: **a successful confirm charges a real
 * card and there is no client-side refund.** So every failure mode below is
 * handled explicitly and the step never guesses. In particular it never renders
 * an empty Elements box: if the publishable key or the client secret is
 * missing, that is a configuration failure and it says so, with a way out.
 */

import * as React from "react";
import { Elements, ExpressCheckoutElement, PaymentElement, useElements, useStripe } from "@stripe/react-stripe-js";
import type { Stripe, StripeElementsOptions } from "@stripe/stripe-js";
import { loadStripe } from "@stripe/stripe-js";
import { Check, ChevronDown, ChevronRight, CreditCard, Loader2, ShieldCheck, Tag, TriangleAlert } from "lucide-react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { captureSignup, type SignupEvent } from "@/lib/analytics";
import { useTheme } from "next-themes";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cardStepOfferLine } from "@/lib/card-skip";
import { FINISH_PATH } from "@/lib/open-in-browser";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import type {
  OnboardingError,
  PaymentStepProps,
} from "@/components/onboarding/onboarding-types";
import { SIGNUP_ERROR_COPY } from "@/components/onboarding/onboarding-types";
import { isMockSignup, mockCardOutcome, mockMarkPaid } from "@/components/onboarding/mock-signup";
import {
  buildApplePayTerms,
  formatFirstPayment,
  resolveTrialEnd,
  type ApplePayTerms,
} from "@/components/onboarding/apple-pay-terms";
import { formatPlanPriceUsd, type SignupPlan, type SignupPlanId } from "@/lib/plans";
import { discountedCents, formatUsdCents, type PromoOffer } from "@/lib/promo-offer";
import { readReferralCodeFromDocument } from "@/lib/referral-cookie";
import { ColumnButton, ScreenHead, SIGNUP_LABEL } from "@/components/onboarding/signup-ui";

/** "13 Oct 2026" — the day a trial ends and the card is first charged. */
function formatDay(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

/** The same day `n` months on, or that month's last day when it is shorter. */
function addMonths(from: Date, n: number): Date {
  const d = new Date(from.getFullYear(), from.getMonth() + n, 1);
  const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(from.getDate(), lastDay));
  return d;
}

type BillingStop = { when: string; what: string; cents: number; wasCents?: number };

/**
 * What the card is charged, and when, from today until the price settles.
 *
 * Stripe bills a monthly subscription on the same day each month, clamped to
 * the month's last day (31 Jan -> 28 Feb), which is what `addMonths` does. A
 * code changes the first invoice (`amountDueCents`, Stripe's own figure) and,
 * when it repeats, the invoices after it until it runs out.
 */
function billingTimeline(
  plan: SignupPlan,
  promo: PromoOffer | null | undefined,
  amountDueCents: number | null | undefined,
): BillingStop[] {
  const today = new Date();
  const day = (n: number) => formatDay(addMonths(today, n).toISOString()) ?? "";
  const full = plan.amountCents;
  const discounted = promo && typeof amountDueCents === "number" ? amountDueCents : null;

  if (discounted === null || !promo) {
    return [
      { when: "Today", what: "Your first month", cents: full },
      { when: day(1), what: "Then every month on this date", cents: full },
    ];
  }

  const first: BillingStop = {
    when: "Today",
    what:
      promo.kind === "referral" && promo.referrerName
        ? `First month, with ${promo.referrerName}'s referral`
        : `First month, with ${promo.displayCode}`,
    cents: discounted,
    wasCents: full,
  };
  if (promo.duration === "forever") {
    return [first, { when: day(1), what: "Every month after, discount included", cents: discounted, wasCents: full }];
  }
  const months = promo.duration === "repeating" ? Math.max(1, promo.durationMonths ?? 1) : 1;
  if (months === 1) {
    return [first, { when: day(1), what: "Back to the full price, every month", cents: full }];
  }
  return [
    first,
    ...laterDiscountedStops(months, day, discounted, full, "month"),
    { when: day(months), what: "Discount ends, full price every month", cents: full },
  ];
}

const ORDINALS = ["First", "Second", "Third", "Fourth"];

/**
 * The discounted bills after the first, one row each with its own date: a
 * grouped "Payments 2 to 3" row under 12 Jan read as if 12 Feb was skipped
 * (28 Nov). A long code (more than 4 discounted bills) keeps one grouped row,
 * naming both its first and last dates, so the list stays short.
 */
function laterDiscountedStops(
  months: number,
  day: (n: number) => string,
  cents: number,
  wasCents: number,
  noun: "payment" | "month",
): BillingStop[] {
  if (months <= 1) return [];
  if (months <= ORDINALS.length) {
    return Array.from({ length: months - 1 }, (_, i) => ({
      when: day(i + 1),
      what: `${ORDINALS[i + 1]} ${noun}, discount still on`,
      cents,
      wasCents,
    }));
  }
  const plural = noun === "payment" ? "Payments" : "Months";
  return [{
    when: `${day(1)} to ${day(months - 1)}`,
    what: `${plural} 2 to ${months}, discount still on`,
    cents,
    wasCents,
  }];
}

/**
 * Review 1 (Ghulam's video, V12–V13): with a free trial, the same short
 * timeline, starting from the trial. Today $0; the first payment on the day the
 * trial ends; the discounted months (Black Friday included); then the full price.
 * Every bill keeps the trial-end day, clamped to a short month's last day, the
 * way Stripe bills.
 */
function trialTimeline(
  plan: SignupPlan,
  promo: PromoOffer | null | undefined,
  discountedCents: number | null,
  trialEnd: Date,
  trialDays: number,
): BillingStop[] {
  const day = (n: number) => formatDay(addMonths(trialEnd, n).toISOString()) ?? "";
  const full = plan.amountCents;
  const today: BillingStop = { when: "Today", what: `${trialDays}-day free trial starts`, cents: 0 };
  if (!promo || discountedCents === null) {
    return [today, { when: day(0), what: "First payment, then every month on this date", cents: full }];
  }
  const label = promo.kind === "referral" && promo.referrerName ? `${promo.referrerName}'s referral` : promo.displayCode;
  if (promo.duration === "forever") {
    return [today, { when: day(0), what: `First payment, ${label} on every bill`, cents: discountedCents, wasCents: full }];
  }
  const months = promo.duration === "repeating" ? Math.max(1, promo.durationMonths ?? 1) : 1;
  const stops: BillingStop[] = [today, { when: day(0), what: `First payment, with ${label}`, cents: discountedCents, wasCents: full }];
  stops.push(...laterDiscountedStops(months, day, discountedCents, full, "payment"));
  stops.push({ when: day(months), what: "Discount ends, full price every month", cents: full });
  return stops;
}

/** feat-019: " for 3 months, then $229" (empty for a forever code). */
function offerMonthsText(promo: PromoOffer, fullCents?: number): string {
  if (promo.duration === "forever") return "";
  const months = promo.duration === "repeating" ? Math.max(1, promo.durationMonths ?? 1) : 1;
  const then = typeof fullCents === "number" ? `, then ${formatCents(fullCents)}` : "";
  return ` for ${months === 1 ? "the first month" : `${months} months`}${then}`;
}

/** "$79", "$79.20" from cents. */
function formatCents(cents: number): string {
  const dollars = cents / 100;
  return `$${Number.isInteger(dollars) ? dollars : dollars.toFixed(2)}`;
}

/**
 * `loadStripe` memoised per publishable key.
 *
 * Calling it during render creates a NEW Stripe instance every time, which
 * remounts the Elements iframe and throws away whatever the user had typed into
 * the card field. Module scope (not a ref) because the dialog can be closed and
 * reopened, and re-downloading Stripe.js on every reopen is a visible stall.
 */
const stripeJsCache = new Map<string, Promise<Stripe | null>>();

/**
 * Loaded into Stripe's iframe so the card form uses the site font (Inter).
 * Module-level on purpose: `fonts` is set once when <Elements> mounts, and a new
 * array identity on a theme toggle would trip react-stripe-js's
 * "unsupported prop change" warning.
 */
const STRIPE_ELEMENT_FONTS = [
  { cssSrc: "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&display=swap" },
];

/**
 * How long to wait for Stripe.js before declaring it unavailable.
 *
 * THIS IS THE DIFFERENCE BETWEEN A FAILURE MESSAGE AND AN ETERNAL SKELETON.
 * `loadStripe` injects a <script> and settles on its `onload` / `onerror`. A
 * content blocker, corporate proxy or captive portal frequently STALLS that
 * request instead of failing it — no error event ever fires, so the promise
 * never settles, `stripeJs` stays "loading", and the card area renders its
 * placeholder forever with nothing on screen explaining why.
 *
 * 12s is comfortably past a slow-but-working 3G fetch of the ~200KB script
 * (which the dialog-open prewarm has usually already cached anyway), while
 * being short enough that a blocked user gets an actionable message instead of
 * assuming the site is broken.
 */
const STRIPE_JS_TIMEOUT_MS = 12_000;

/**
 * `attempt` is part of the cache key, not a decoration.
 *
 * A failed load must be genuinely re-attemptable, and the publishable key is
 * identical across attempts — so keying on the key alone meant every retry
 * handed back the SAME promise, including the one that had hung forever behind
 * a content blocker. Bumping the attempt yields a fresh key, hence a fresh
 * `loadStripe`, and leaves the dead promise behind rather than awaiting it
 * again.
 */
function getStripeJs(publishableKey: string, attempt: number): Promise<Stripe | null> {
  const cacheKey = `${attempt}::${publishableKey}`;
  const cached = stripeJsCache.get(cacheKey);
  if (cached) return cached;
  // loadStripe can throw synchronously on a malformed key; normalise that into
  // the same rejected-promise path as a network failure.
  let promise: Promise<Stripe | null>;
  try {
    promise = loadStripe(publishableKey);
  } catch (e) {
    promise = Promise.reject(e);
  }
  stripeJsCache.set(cacheKey, promise);
  return promise;
}

type StripeJsState = "idle" | "loading" | "ready" | "failed";

/**
 * Narrow or wide, from the card form's height. The saved-Link view is about
 * 190px tall; the full card form (number, expiry, CVC, country, terms) is well
 * over 300px. Two thresholds so a few pixels of jitter never flip it back and
 * forth.
 */
const WIDE_ON_PX = 280;
const WIDE_OFF_PX = 240;

function useWideFlag(onWideChange?: (wide: boolean) => void) {
  const [on, setOn] = React.useState(false);
  const measure = React.useCallback((px: number) => {
    setOn((was) => (was ? px >= WIDE_OFF_PX : px >= WIDE_ON_PX));
  }, []);
  React.useEffect(() => {
    onWideChange?.(on);
  }, [on, onWideChange]);
  // Leaving the step puts the screen back to its narrow width.
  React.useEffect(() => () => onWideChange?.(false), [onWideChange]);
  return { on, measure };
}

/** The day the trial ends and the card is first charged, as "1 December". */
function firstPaymentLabel(trialEndsAt: string | null, trialDays: number): string | null {
  const when = resolveTrialEnd(trialEndsAt, trialDays);
  return when ? formatFirstPayment(when) : null;
}

/**
 * PostHog for the card step (Neema, 11 Dec): `card_step_viewed` once when the step opens, then one
 * outcome: `card_step_card_added`, `card_step_skipped`, or `card_step_left` (reason `page_closed`
 * when the tab closes or navigates away, `left_step` when the step is left another way: closed,
 * Back). Every event carries how long the visitor was on the step and phone or desktop; the
 * outcomes also carry `skip_offered` (the switch loads after the step opens, so `viewed` cannot
 * know it yet). The existing `signup_step_viewed` / `signup_card_skipped` / `signup_trial_started`
 * stay as they are.
 *
 * The visit lives outside the component: React mounts a step twice in development, and an
 * unmount followed at once by a mount is the same visit, not "left" then "viewed" again.
 */
let cardVisit: { startedAt: number; outcome: "added" | "skipped" | "left" | null } | null = null;
let cardVisitLeaveTimer: ReturnType<typeof setTimeout> | null = null;

function useCardStepTracking({
  planId,
  canSkip,
  onPaid,
  onSkip,
}: {
  planId: string;
  canSkip: boolean;
  onPaid(): void;
  onSkip?: () => void;
}) {
  const planRef = React.useRef(planId);
  const canSkipRef = React.useRef(canSkip);
  React.useEffect(() => {
    planRef.current = planId;
    canSkipRef.current = canSkip;
  }, [planId, canSkip]);

  const props = React.useCallback((outcome: boolean) => {
    const visit = cardVisit;
    return {
      step: 5,
      step_name: "card",
      plan: planRef.current,
      device:
        typeof window !== "undefined" && window.matchMedia?.("(max-width: 640px)").matches ? "phone" : "desktop",
      skip_position: "top",
      ...(outcome ? { skip_offered: canSkipRef.current } : {}),
      seconds_on_step: visit ? Math.round((Date.now() - visit.startedAt) / 1000) : 0,
    };
  }, []);

  const finish = React.useCallback(
    (outcome: "added" | "skipped" | "left", event: SignupEvent, extra?: Record<string, unknown>, beacon = false) => {
      if (!cardVisit || cardVisit.outcome) return;
      const properties = { ...props(true), ...extra };
      cardVisit.outcome = outcome;
      captureSignup(event, properties, beacon ? { transport: "sendBeacon" } : undefined);
    },
    [props],
  );

  React.useEffect(() => {
    if (cardVisitLeaveTimer) {
      // Unmounted and mounted again straight away: still the same visit.
      clearTimeout(cardVisitLeaveTimer);
      cardVisitLeaveTimer = null;
    } else {
      cardVisit = { startedAt: Date.now(), outcome: null };
      captureSignup("card_step_viewed", props(false));
    }
    const onPageHide = () => finish("left", "card_step_left", { reason: "page_closed" }, true);
    window.addEventListener("pagehide", onPageHide);
    return () => {
      window.removeEventListener("pagehide", onPageHide);
      cardVisitLeaveTimer = setTimeout(() => {
        cardVisitLeaveTimer = null;
        finish("left", "card_step_left", { reason: "left_step" });
        cardVisit = null;
      }, 0);
    };
  }, [finish, props]);

  const handlePaid = React.useCallback(() => {
    finish("added", "card_step_card_added");
    onPaid();
  }, [finish, onPaid]);

  const handleSkip = React.useCallback(() => {
    finish("skipped", "card_step_skipped");
    onSkip?.();
  }, [finish, onSkip]);

  return { handlePaid, handleSkip };
}

export function PaymentStep({
  plan,
  clientSecret,
  publishableKey,
  mode,
  busy,
  error,
  onRetryIntent,
  onPaid,
  onError,
  amountDueCents = null,
  promo = null,
  promoNotice = null,
  intentType = "payment",
  trialDays = 0,
  trialEndsAt = null,
  bill = null,
  onApplyPromo,
  ownerName = "",
  companyName = "",
  portalSlug = "",
  onWideChange,
  plans = [],
  onChangePlan,
  footSlot = null,
  walletSlot = null,
  cardOpen: cardOpenProp,
  onCardOpenChange,
  onSkip,
  skipping = false,
  planPickerOpen,
  onPlanPickerOpenChange,
}: PaymentStepProps) {
  const [localPickerOpen, setLocalPickerOpen] = React.useState(false);
  // Ghulam, 11 Dec 2026, inside the Facebook / Instagram app: a choice first (Pay with card, Apple
  // Pay, Google Pay, Skip), then the card form alone. Elsewhere the step is one screen as before.
  const choice = walletSlot != null;
  const [localCardOpen, setLocalCardOpen] = React.useState(false);
  const cardOpen = cardOpenProp ?? localCardOpen;
  const setCardOpen = (open: boolean) => (onCardOpenChange ? onCardOpenChange(open) : setLocalCardOpen(open));
  const showChoice = choice && !cardOpen;
  // Plans you can switch to: the live catalogue, with the current plan in it.
  const switchable = plans.length > 1 && onChangePlan ? plans : [];
  const wide = useWideFlag(onWideChange);
  const isTrial = intentType === "setup";
  const firstPayment = isTrial ? firstPaymentLabel(trialEndsAt, trialDays) : null;

  // Memoised so a re-render never hands Stripe's element a new options object.
  const applePayTerms = React.useMemo(
    () => buildApplePayTerms({ plan, promo, isTrial, trialDays, trialEndsAt, slug: portalSlug }),
    [plan, promo, isTrial, trialDays, trialEndsAt, portalSlug],
  );

  // Review 1 (V12–V13): a trial gets its own timeline, starting today at $0.
  const trialEndDate = isTrial ? resolveTrialEnd(trialEndsAt, trialDays) : null;
  // feat-021: "Skip for now" only on a free trial, only while the switch is on.
  const canSkip = isTrial && typeof onSkip === "function";
  const { handlePaid, handleSkip } = useCardStepTracking({ planId: plan.id, canSkip, onPaid, onSkip });
  const trialDiscountCents = promo
    ? (bill?.discountedBillCents ?? discountedCents(plan.amountCents, promo))
    : null;
  const timeline = isTrial && trialEndDate
    ? trialTimeline(plan, promo, trialDiscountCents, trialEndDate, trialDays)
    : billingTimeline(plan, promo, amountDueCents);
  // feat-002: the server put the running campaign's code on this subscription
  // and sent the campaign's own words with it (super admin → Campaigns).
  const campaign = promo?.campaign ?? null;
  const blackFriday = !!campaign;
  // feat-048: the running offer in one sentence, "Add your card to get 20% off
  // your first 3 months." Only on a free trial, where the card is a choice.
  const offerLine = isTrial ? cardStepOfferLine(promo) : null;
  const { resolvedTheme } = useTheme();
  const [stripeJs, setStripeJs] = React.useState<StripeJsState>("idle");

  /**
   * Bumped by the failure panel's "Try again". It is a dependency of the memo
   * below purely so a retry produces a genuinely NEW promise: the publishable
   * key does not change between attempts, so without this the memo would hand
   * back the same hung or rejected promise and "Try again" would do nothing
   * visible.
   */
  const [loadAttempt, setLoadAttempt] = React.useState(0);

  const stripePromise = React.useMemo(
    () => (publishableKey ? getStripeJs(publishableKey, loadAttempt) : null),
    [publishableKey, loadAttempt],
  );

  const retryStripeJs = React.useCallback(() => {
    setLoadAttempt((n) => n + 1);
  }, []);

  /**
   * Resolve the Stripe.js promise ourselves before mounting `<Elements>`.
   *
   * Two distinct failures are handled here, and only one of them is obvious:
   *
   * 1. `loadStripe` RESOLVES TO NULL when the script is blocked outright —
   *    `<Elements stripe={null}>` renders a silent, permanently empty box
   *    rather than failing, so we have to detect it before mounting.
   * 2. `loadStripe` NEVER SETTLES when the request is stalled rather than
   *    refused, which is what most content blockers and filtering proxies
   *    actually do — no `onerror` fires, so there is nothing to catch. Without
   *    the timeout the component sits in "loading" indefinitely and the user
   *    stares at a skeleton with no error, no retry and no explanation.
   *
   * Both land on "failed", which renders the panel that names ad blockers as
   * the likely cause and offers a retry.
   */
  React.useEffect(() => {
    if (!stripePromise) {
      setStripeJs("idle");
      return;
    }
    let settled = false;
    setStripeJs("loading");

    // No cache eviction here: the dead entry is keyed by the CURRENT attempt,
    // and `retryStripeJs` moves to a new attempt — so a retry mints a fresh key
    // and never reaches this promise again.
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      setStripeJs("failed");
    }, STRIPE_JS_TIMEOUT_MS);

    stripePromise
      .then((stripe) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        setStripeJs(stripe ? "ready" : "failed");
      })
      .catch(() => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        setStripeJs("failed");
      });

    return () => {
      // `settled` doubles as the unmount guard: nothing above may call setState
      // after this effect is torn down.
      settled = true;
      clearTimeout(timer);
    };
  }, [stripePromise]);

  /**
   * Appearance must track the site theme, including a mid-flow toggle.
   * Memoised on `resolvedTheme` ALONE: a fresh object identity on every render
   * makes react-stripe-js re-issue `elements.update()` continuously, which
   * visibly flickers the card field.
   */
  const appearance = React.useMemo<StripeElementsOptions["appearance"]>(() => {
    const dark = resolvedTheme === "dark";
    // Phones: 16px text in the card fields. iOS zooms the whole page into any
    // field set smaller than 16px the moment it is tapped (card number, expiry,
    // security code), and leaves it zoomed. Desktop keeps 15px.
    const phone =
      typeof window !== "undefined" && window.matchMedia("(max-width: 639.98px)").matches;
    // The Payment Element renders in Stripe's iframe, where `fontFamily:
    // "inherit"` has no page to inherit from: the labels fell back to the
    // browser serif (Sep 17 2026 screenshot). Name the site's font and load it
    // into the iframe through `fonts` below, and use the site's indigo (the
    // plan cards' `bg-indigo-600` / dark `bg-indigo-500`) for focus and accents.
    const brand = dark ? "#6366f1" : "#4f46e5";
    return {
      theme: dark ? "night" : "stripe",
      variables: {
        colorPrimary: brand,
        colorText: dark ? "#fafafa" : "#18181b",
        colorTextSecondary: dark ? "#a1a1aa" : "#52525b",
        colorTextPlaceholder: dark ? "#71717a" : "#a1a1aa",
        colorDanger: dark ? "#f87171" : "#dc2626",
        colorBackground: dark ? "#13131d" : "#ffffff",
        fontFamily: "Inter, ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif",
        fontSizeBase: phone ? "16px" : "15px",
        fontWeightNormal: "400",
        fontWeightMedium: "500",
        borderRadius: "0px",
        spacingUnit: "4px",
      },
      // The signup's fields are bare underlines (the portal's onboarding
      // questions), so the card fields are too: no box, a rule that turns
      // indigo and thickens on focus, the label small and muted above it.
      rules: {
        ".Label": {
          fontWeight: "500",
          fontSize: "13px",
          marginBottom: "4px",
          color: dark ? "#a1a1aa" : "#71717a",
        },
        ".Input": {
          border: "none",
          borderBottom: `1px solid ${dark ? "rgba(255,255,255,0.15)" : "rgba(24,24,27,0.15)"}`,
          borderRadius: "0px",
          backgroundColor: "transparent",
          boxShadow: "none",
          padding: "12px 0px",
          fontSize: phone ? "17px" : "18px",
        },
        ".Input:focus": {
          border: "none",
          borderBottom: `1px solid ${brand}`,
          boxShadow: `inset 0 -1px 0 0 ${brand}`,
        },
        ".Input--invalid": {
          border: "none",
          borderBottom: `1px solid ${dark ? "#f87171" : "#dc2626"}`,
          boxShadow: "none",
        },
        // Review 1 (Ghulam): Card, Apple Pay and Google Pay as three calm,
        // minimal tabs: rounded, hairline border, a soft indigo tint when chosen.
        ".Tab": {
          border: `1px solid ${dark ? "rgba(255,255,255,0.10)" : "rgba(24,24,27,0.08)"}`,
          borderRadius: "12px",
          backgroundColor: dark ? "rgba(255,255,255,0.03)" : "#fafafa",
          boxShadow: "none",
          padding: "10px 12px",
        },
        ".Tab:hover": { backgroundColor: dark ? "rgba(255,255,255,0.06)" : "#f4f4f5" },
        ".Tab--selected": {
          border: `1px solid ${brand}`,
          backgroundColor: dark ? "rgba(99,102,241,0.12)" : "rgba(79,70,229,0.05)",
          color: brand,
          boxShadow: "none",
        },
        ".TabLabel": { fontWeight: "500", fontSize: "13px" },
        ".TabIcon": { color: dark ? "#a1a1aa" : "#71717a" },
        ".TabIcon--selected": { color: brand },
      },
    };
  }, [resolvedTheme]);

  const elementsOptions = React.useMemo<StripeElementsOptions | null>(
    () =>
      // Localhost rehearsal: the real card form, in Stripe's deferred mode, with
      // no intent behind it. Folds away in every build. See mock-signup.ts.
      //
      // FREE TRIAL: deferred mode too, with the currency stated. A SetupIntent
      // carries no currency, so a form built from its client secret let Apple
      // Pay and Google Pay fall back to the Stripe ACCOUNT's default, and the
      // signup bills through the UAE account: the wallet sheet read
      // "Starter plan AED 129.00 per month". Built in deferred mode with
      // currency "usd" the sheet reads $129.00, and PaymentForm then confirms
      // the same SetupIntent by its client secret (elements.submit() first).
      // Card only, like the subscription (`payment_method_types: ["card"]`).
      clientSecret && (isMockSignup() || intentType === "setup")
        ? {
            mode: "setup",
            currency: "usd",
            paymentMethodTypes: ["card"],
            appearance,
            fonts: STRIPE_ELEMENT_FONTS,
          }
        : clientSecret
        ? {
            clientSecret,
            appearance,
            fonts: STRIPE_ELEMENT_FONTS,
          }
        : null,
    [clientSecret, appearance, intentType],
  );

  // A CONFIG_MISSING from the server means an env var is absent in Supabase —
  // no amount of retrying fixes it, so we offer the human path instead.
  const isConfigError = error?.code === "CONFIG_MISSING";

  /**
   * Grace window before we are willing to call an empty step "broken".
   *
   * The provider fires `signup-payment-intent` on entering this step, and there
   * is at least one render where nothing has arrived yet and `busy` has not
   * been flipped. Declaring a configuration failure in that frame would flash a
   * red panel at every single user. Waiting a few seconds costs nothing — the
   * skeleton is showing meanwhile — and the panel then only appears when the
   * step really is stuck with nothing to render.
   */
  const [graceElapsed, setGraceElapsed] = React.useState(false);
  React.useEffect(() => {
    if (clientSecret) {
      setGraceElapsed(false);
      return;
    }
    const timer = window.setTimeout(() => setGraceElapsed(true), 4000);
    return () => window.clearTimeout(timer);
  }, [clientSecret]);

  // Nothing in flight, no secret, no key and no error to explain it: something
  // is misconfigured upstream. Treat it as a config failure rather than leaving
  // a spinner that never resolves.
  const isUnexplainedGap =
    graceElapsed &&
    !busy &&
    !isConfigError &&
    (!clientSecret || !publishableKey) &&
    !error;

  // Card step redesign (Haris brief, 4 Dec 2026): one centred column, about a
  // third of the old length. The chosen plan on one line, Apple Pay / Google
  // Pay first, the card fields, the button and its reassurance, and the
  // schedule folded away at the bottom.
  const firstChargeCents = isTrial
    ? (trialDiscountCents ?? plan.amountCents)
    : (typeof amountDueCents === "number" ? amountDueCents : plan.amountCents);
  const firstPaymentShort = trialEndDate
    ? trialEndDate.toLocaleDateString("en-US", { month: "short", day: "numeric" })
    : null;
  const planOpen = planPickerOpen ?? localPickerOpen;
  const setPlanOpen = (open: boolean) => {
    if (onPlanPickerOpenChange) onPlanPickerOpenChange(open);
    else setLocalPickerOpen(open);
  };

  return (
    <div className="mx-auto w-full max-w-[440px]">
      {/* Stripe adds a floating "stripe ›" developer badge (its "easel" frame) with test keys;
          it covered the form (Haris brief, 4 Dec). Hidden; the card fields are other frames. */}
      <style>{`iframe[src*="elements-inner-easel"]{visibility:hidden!important;pointer-events:none!important}`}</style>
      <div className="signup-rise signup-rise-3">
        <ScreenHead
          title={ownerName.trim() ? `Last step, ${ownerName.trim().split(/\s+/)[0]}` : "Last step"}
          audience={!choice}
        />
        {isTrial && !(choice && cardOpen) && (
          <p className="mt-2 flex flex-wrap items-center justify-center gap-2 text-[15px] font-medium text-indigo-600 dark:text-indigo-400" data-testid="trial-subline">
            {/* In the app, one short line (12 Dec review); the date and amount are on the card screen. */}
            {choice ? <>{trialDays}{" "}days free. Cancel anytime.</> : <>{trialDays}{" "}days free. $0 today.</>}
            {mode === "test" && (
              <Badge variant="outline" className="text-[10px] tracking-wide text-muted-foreground">
                TEST MODE
              </Badge>
            )}
          </p>
        )}
        {!isTrial && mode === "test" && (
          <Badge variant="outline" className="mt-2 text-[10px] tracking-wide">TEST MODE</Badge>
        )}
        {/* Neema, 2 Jan 2027: the card step says the offer in words, above "Skip for now", so the
            choice is made knowing it. The plan line below shows the same thing as a price. */}
        {offerLine && !(choice && cardOpen) && (
          <p className="mt-1.5 text-center text-[15px] font-semibold text-balance text-foreground" data-testid="card-step-offer">
            {offerLine}
          </p>
        )}
      </div>

      {/* Neema, 11 Dec: about half of signups stopped here, and on a phone "Skip for now" sat below
          the screen. It is now right under the heading, above the card fields, as a full-width
          outline button: visible without scrolling, and still the second choice next to the
          filled "Start my free trial" button, which stays the main path. On phones the step's
          gaps are tighter (max-sm) so that main button also stays on the first screen. */}
      {canSkip && !choice && (
        <div className="signup-rise signup-rise-3 mt-5 max-sm:mt-3">
          <button
            type="button"
            onClick={handleSkip}
            disabled={busy || skipping}
            className="flex h-11 w-full items-center justify-center rounded-full border border-indigo-600/40 max-sm:h-10 bg-transparent px-6 text-[15px] font-medium text-indigo-700 transition-colors duration-200 ease-out hover:border-indigo-600 hover:bg-indigo-600/[0.05] focus-visible:ring-[3px] focus-visible:ring-indigo-500/30 focus-visible:outline-none active:translate-y-px disabled:pointer-events-none disabled:opacity-60 motion-reduce:transition-none dark:border-indigo-400/50 dark:text-indigo-300 dark:hover:bg-indigo-400/10"
            data-testid="skip-card"
          >
            {skipping ? "Opening your portal…" : "Skip for now, add a card later"}
          </button>
        </div>
      )}

      <div className="signup-rise signup-rise-4 mt-6 max-sm:mt-3">
        {/* In the app: the plan as plain lines, no box, no big price (12 Dec review). */}
        {showChoice && (
          <PlanSummary
            name={plan.name}
            fleetBand={plan.fleetBand}
            priceCents={promo && trialDiscountCents !== null ? trialDiscountCents : plan.amountCents}
            wasCents={promo && trialDiscountCents !== null ? plan.amountCents : null}
            months={promo && trialDiscountCents !== null ? offerMonthsText(promo, plan.amountCents).replace(/^\s*for\s*/, "for ").replace(/,.*$/, "") : null}
            promoCode={promo && trialDiscountCents !== null ? promo.displayCode.toUpperCase() : null}
            onChange={switchable.length > 0 ? () => setPlanOpen(true) : undefined}
            busy={busy}
          />
        )}
        {/* One plan line in place of the three plans (brief item 2). */}
        {/* Three rows on one grid so each pair lines up (11 Dec review): name and price, fleet band
            and offer length, then the code and Change. The code never wraps. */}
        <div
          hidden={choice}
          className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-4 rounded-2xl border border-foreground/10 bg-white/70 px-4 py-3.5 dark:border-white/10 dark:bg-white/[0.03] max-sm:py-3"
          data-testid="plan-line"
        >
          <p className="text-[17px] font-semibold">{plan.name}</p>
          <p className="text-right text-[17px] font-semibold whitespace-nowrap tabular-nums">
            {promo && trialDiscountCents !== null && (
              <span className="mr-1.5 text-sm font-normal text-muted-foreground line-through">
                <span className="sr-only">Was </span>{formatCents(plan.amountCents)}
              </span>
            )}
            {formatCents(promo && trialDiscountCents !== null ? trialDiscountCents : plan.amountCents)}
            <span className="text-sm font-normal text-muted-foreground">/mo</span>
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">{plan.fleetBand}</p>
          <p className="mt-0.5 text-right text-xs whitespace-nowrap text-muted-foreground">
            {promo && trialDiscountCents !== null
              ? offerMonthsText(promo, plan.amountCents).replace(/^\s*for\s*/, "for ").replace(/,.*$/, "")
              : null}
          </p>
          {((promo && trialDiscountCents !== null) || switchable.length > 0) && (
            <div className="col-span-2 mt-2.5 flex items-center justify-between gap-3">
              {promo && trialDiscountCents !== null ? (
                <span className="rounded-full bg-indigo-600/10 px-2 py-0.5 text-[10px] font-semibold tracking-wide whitespace-nowrap text-indigo-700 dark:bg-indigo-400/15 dark:text-indigo-300" data-testid="promo-tag">
                  {promo.displayCode.toUpperCase()} APPLIED
                </span>
              ) : (
                <span />
              )}
              {switchable.length > 0 && (
                <button
                  type="button"
                  onClick={() => setPlanOpen(true)}
                  disabled={busy}
                  className="text-sm font-medium text-indigo-600 hover:underline disabled:opacity-50 dark:text-indigo-400"
                  data-testid="change-plan"
                >
                  Change
                </button>
              )}
            </div>
          )}
        </div>

        {!promo && promoNotice && !(choice && cardOpen) && (
          <p className="mt-2 text-xs leading-relaxed text-amber-700 dark:text-amber-400" role="status">
            {promoNotice}
          </p>
        )}

        {showChoice && (
          <div className="mt-7 space-y-3 max-sm:mt-6" data-testid="pay-choice">
            <PayWithCardButton
              disabled={busy || skipping}
              onClick={() => {
                captureSignup("card_step_pay_with_card", { plan: plan.id });
                setCardOpen(true);
              }}
            />
            {walletSlot}
            {canSkip && (
              <button
                type="button"
                onClick={handleSkip}
                disabled={busy || skipping}
                className="!mt-5 flex h-11 w-full items-center justify-center rounded-full border border-indigo-600/40 bg-transparent px-6 text-[15px] font-medium text-indigo-700 transition-colors duration-200 ease-out hover:border-indigo-600 hover:bg-indigo-600/[0.05] focus-visible:ring-[3px] focus-visible:ring-indigo-500/30 focus-visible:outline-none active:translate-y-px disabled:pointer-events-none disabled:opacity-60 motion-reduce:transition-none dark:border-indigo-400/50 dark:text-indigo-300 dark:hover:bg-indigo-400/10"
                data-testid="skip-card"
              >
                {skipping ? "Opening your portal…" : "Skip for now, add a card later"}
              </button>
            )}
          </div>
        )}

        {/* On the in-app choice the card form is not mounted at all: Stripe's frame never reports
            ready while hidden, and its load deadline then showed "We couldn't load the card form". */}
        <div hidden={showChoice} className={cn("mt-5 max-sm:mt-3", choice && cardOpen && "mt-0 max-sm:mt-0")}>
          {showChoice ? null : isConfigError || isUnexplainedGap ? (
            <ConfigurationErrorPanel />
          ) : stripeJs === "failed" ? (
            <StripeJsFailurePanel busy={busy} onRetryIntent={onRetryIntent} onRetryStripeJs={retryStripeJs} />
          ) : !clientSecret || !publishableKey || stripeJs !== "ready" ? (
            <PaymentSkeleton hasError={Boolean(error)} onRetryIntent={onRetryIntent} busy={busy} />
          ) : (
            // Keyed on the client secret: a new intent (plan change, expiry)
            // gets a brand-new Elements tree.
            <Elements key={clientSecret} stripe={stripePromise} options={elementsOptions ?? { clientSecret }}>
              <PaymentForm
                busy={busy}
                onPaid={handlePaid}
                onError={onError}
                intentType={intentType}
                clientSecret={clientSecret}
                onFormHeight={wide.measure}
                applePayTerms={applePayTerms}
                hideTerms={choice}
              />
            </Elements>
          )}
        </div>

        {!(isConfigError || isUnexplainedGap) && !showChoice && (
          <div className={cn("mt-6 max-sm:mt-3", choice && "mt-8 max-sm:mt-8")}>
            <ColumnButton form="signup-payment-form" busy={busy} disabled={!clientSecret}>
              {busy ? (
                !clientSecret ? "Getting ready…" : isTrial ? "Saving your card…" : "Processing payment…"
              ) : !clientSecret ? (
                // The intent says whether this is a trial; until it arrives the
                // type defaults to "payment", which flashed "Pay $129" on a
                // free-trial signup (Haris's QA, 8 Dec).
                "Getting ready…"
              ) : (
                <>
                  {isTrial ? `Start my ${trialDays}-day free trial` : `Pay $${plan.priceUsd} and build my portal`}
                  <ChevronRight className="size-4" />
                </>
              )}
            </ColumnButton>

            {isTrial && !choice && (
              <p className="mt-3 text-center text-xs leading-relaxed text-muted-foreground" data-testid="trial-reassurance">
                <TrialReassurance firstPaymentShort={firstPaymentShort} cents={firstChargeCents} />
              </p>
            )}
            {/* In the app the card screen says once, quietly, what the card is for: the date and
                amount of the first charge (the trial terms a card network expects shown where the
                card is taken). The Stripe line is the screen's footer there. */}
            {isTrial && choice && (
              <p className="mt-3 text-center text-xs text-muted-foreground" data-testid="trial-reassurance">
                {firstPaymentShort
                  ? `$0 today. ${formatCents(firstChargeCents)} on ${firstPaymentShort} unless you cancel.`
                  : "$0 today. Cancel anytime in the trial."}
              </p>
            )}

            {!choice && <StripeLine className="mt-3" />}
          </div>
        )}

        {/* Inside the Facebook / Instagram app: Apple Pay in Safari, offered last and as an
            extra, never as the way forward (Neema, 11 Dec 2026). Also when the step could not
            load, where "Email me a link to finish later" is the one way on. */}
        {footSlot ? <div className="mt-4">{footSlot}</div> : null}

        {onApplyPromo && !choice && (
          <div className="mt-6">
            <DiscountCodeFields busy={busy} applied={promo ?? null} onApply={onApplyPromo} />
          </div>
        )}

        {/* The schedule and the fine print, folded away (brief item 6). */}
        {(clientSecret || error) && !choice && (
          <details
            className="group mt-6 border-t border-foreground/10 pt-4 dark:border-white/10"
            onToggle={(e) => {
              if ((e.currentTarget as HTMLDetailsElement).open) captureSignup("signup_schedule_opened", { plan: plan.id });
            }}
            data-testid="payment-schedule"
          >
            <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-medium [&::-webkit-details-marker]:hidden">
              See payment schedule
              <ChevronDown className="size-4 transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden />
            </summary>
            <ol className="mt-4">
              {timeline.map((stop, i) => {
                const last = i === timeline.length - 1;
                return (
                  <li key={stop.when + stop.what} className={cn("relative pl-6", !last && "pb-3.5")}>
                    {!last && <span aria-hidden className="absolute top-3.5 bottom-0 left-[4.5px] w-px bg-zinc-200 dark:bg-white/10" />}
                    <span
                      aria-hidden
                      className={cn(
                        "absolute top-[5px] left-0 size-2.5 rounded-full",
                        i === 0 ? "bg-indigo-600 dark:bg-indigo-400" : "border-2 border-zinc-300 bg-white dark:border-white/25 dark:bg-transparent",
                      )}
                    />
                    <div className="flex items-baseline justify-between gap-4">
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-foreground">{stop.when}</p>
                        <p className="mt-0.5 text-xs text-muted-foreground">{stop.what}</p>
                      </div>
                      <p className="shrink-0 text-right text-sm font-semibold tabular-nums">
                        {stop.wasCents !== undefined && stop.wasCents !== stop.cents && (
                          <span className="mr-1.5 text-xs font-normal text-muted-foreground line-through">
                            <span className="sr-only">Was </span>{formatCents(stop.wasCents)}
                          </span>
                        )}
                        {formatCents(stop.cents)}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ol>
          </details>
        )}
        {promo && campaign?.finePrint && !choice && (
          <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground" data-testid="promo-fine-print">
            {promo.displayCode.toUpperCase()}: {campaign.finePrint}
          </p>
        )}
      </div>

      {/* Change plan: the three plans as they look today, in a bottom sheet. */}
      <DialogPrimitive.Root open={planOpen} onOpenChange={setPlanOpen}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-[300] bg-black/40" />
          <DialogPrimitive.Content className="fixed inset-x-0 bottom-0 z-[301] mx-auto w-full max-w-[480px] rounded-t-3xl bg-white p-5 pb-[max(20px,env(safe-area-inset-bottom))] shadow-xl outline-none dark:bg-[#15151f]">
            <DialogPrimitive.Title className="text-lg font-semibold">Choose your plan</DialogPrimitive.Title>
            <DialogPrimitive.Description className="mt-1 text-xs text-muted-foreground">
              Every plan has everything. Pick the one that fits your fleet.
            </DialogPrimitive.Description>
            <div className="-mx-4 mt-3">
              <PlanPicker
                plans={switchable}
                currentId={plan.id}
                busy={busy}
                campaignOffer={blackFriday ? promo : null}
                onPick={(id) => {
                  if (id !== plan.id) onChangePlan?.(id);
                  setPlanOpen(false);
                }}
              />
            </div>
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    </div>
  );
}

/** "No charge today. First payment on Dec 25: $103.20. Cancel any time…" */
function TrialReassurance({ firstPaymentShort, cents }: { firstPaymentShort: string | null; cents: number }) {
  return (
    <>
      <span className="font-semibold text-foreground">No charge today.</span>{" "}
      {firstPaymentShort ? `First payment on ${firstPaymentShort}: ${formatCents(cents)}. ` : ""}
      Cancel any time before then. We&apos;ll remind you 3 days before.
    </>
  );
}

/** "Payments secured by stripe", with Stripe's wordmark (Ghulam, 11 Dec 2026: the logo, not a padlock). */
function StripeLine({ className }: { className?: string }) {
  return (
    <p className={cn("flex items-center justify-center gap-1.5 text-xs text-muted-foreground", className)} data-testid="secured-by-stripe">
      Payments secured by
      {/* eslint-disable-next-line @next/next/no-img-element -- a 2 KB SVG, nothing for next/image to do */}
      <img src="/landing-v3/partners/stripe-wordmark.svg" alt="Stripe" width={36} height={15} className="h-[15px] w-auto" />
    </p>
  );
}

/** What Stripe prints under the card fields; on the in-app card screen it sits in the footer. */
const CARD_TERMS = "By providing your card information, you allow Drive247 to charge your card for future payments in accordance with their terms.";

/**
 * The in-app card screen's footer, at the bottom of the window (12 Dec review): the card terms,
 * small, then "Payments secured by stripe". Only on the card screen, never on the choice.
 */
export function InAppCardFooter() {
  return (
    <div className="flex max-w-[440px] flex-col items-center gap-1.5 text-center" data-testid="in-app-card-footer">
      <p className="text-[10.5px] leading-snug text-muted-foreground/80">{CARD_TERMS}</p>
      <StripeLine />
    </div>
  );
}

/**
 * The plan on the in-app choice (12 Dec review): plain centred lines, no box, the price no bigger
 * than the text around it, and the code named as a promo code.
 *   Starter · 1–5 vehicles · Change
 *   $103.20/mo for 3 months  $129
 *   [tag] Promo code NEWYEAR20 applied
 */
function PlanSummary({
  name,
  fleetBand,
  priceCents,
  wasCents,
  months,
  promoCode,
  onChange,
  busy,
}: {
  name: string;
  fleetBand: string;
  priceCents: number;
  wasCents: number | null;
  months: string | null;
  promoCode: string | null;
  onChange?: () => void;
  busy?: boolean;
}) {
  return (
    <div className="mt-4 flex flex-col items-center gap-1 text-center" data-testid="plan-line">
      <p className="text-[15px]">
        <span className="font-semibold">{name}</span>
        <span className="text-muted-foreground"> · {fleetBand}</span>
        {onChange && (
          <>
            <span className="text-muted-foreground"> · </span>
            <button
              type="button"
              onClick={onChange}
              disabled={busy}
              className="font-medium text-indigo-600 hover:underline disabled:opacity-50 dark:text-indigo-400"
              data-testid="change-plan"
            >
              Change
            </button>
          </>
        )}
      </p>
      <p className="text-sm text-muted-foreground tabular-nums">
        <span className="font-medium text-foreground">{formatCents(priceCents)}/mo</span>
        {months ? ` ${months}` : ""}
        {wasCents !== null && (
          <span className="ml-1.5 line-through">
            <span className="sr-only">was </span>
            {formatCents(wasCents)}
          </span>
        )}
      </p>
      {promoCode && (
        <p className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-indigo-600/[0.08] px-2.5 py-1 text-xs text-indigo-700 dark:bg-indigo-400/15 dark:text-indigo-300" data-testid="promo-tag">
          <Tag className="size-3.5" aria-hidden />
          Promo code <span className="font-semibold tracking-wide">{promoCode}</span> applied
        </p>
      )}
    </div>
  );
}

/** The main choice on the in-app card step (Ghulam, 11 Dec 2026): opens the card form. */
function PayWithCardButton({ onClick, disabled }: { onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex h-14 w-full items-center justify-center gap-2.5 rounded-xl bg-indigo-600 px-6 text-[17px] font-semibold text-white shadow-[0_8px_20px_-8px_rgba(79,70,229,0.6)] transition-[transform,background-color] duration-150 ease-out hover:bg-indigo-700 focus-visible:ring-[3px] focus-visible:ring-indigo-500/40 focus-visible:outline-none active:translate-y-px disabled:opacity-60 motion-reduce:transition-none"
      data-testid="pay-with-card"
    >
      <CreditCard className="size-5" aria-hidden />
      Pay with card
    </button>
  );
}

// ---------------------------------------------------------------------------
// The card form. Must live inside <Elements> — useStripe/useElements read it
// from context.
// ---------------------------------------------------------------------------

/**
 * How long a `confirmPayment` call has to be in flight before we assume the
 * user is looking at a 3-D Secure challenge.
 *
 * Stripe.js exposes no callback for "the challenge iframe opened", and a plain
 * confirm on a card that needs no authentication resolves well inside this
 * window. So: past this point the promise is almost certainly blocked on the
 * user's bank, and saying "waiting for your bank" is more honest than a generic
 * spinner that looks stuck. It changes wording only — nothing branches on it.
 */
const BANK_CHALLENGE_HINT_MS = 2500;

function PaymentForm({
  busy,
  onPaid,
  onError,
  intentType = "payment",
  clientSecret,
  onFormHeight,
  applePayTerms,
  hideTerms = false,
}: {
  /** Ghulam, 11 Dec 2026: on the in-app card screen Stripe's "By providing your card information…"
   *  line is not shown under the fields; it is behind the (i) beside "Pay with card". */
  hideTerms?: boolean;
  /** The SetupIntent's secret: the trial form is deferred, so confirmSetup is told which intent. */
  clientSecret?: string | null;
  /** What the Apple Pay sheet shows in place of "Amount Pending". */
  applePayTerms?: ApplePayTerms;
  busy: boolean;
  onPaid(): void;
  onError(err: OnboardingError): void;
  /** Reports the card form's rendered height as Stripe swaps Link ↔ card fields. */
  onFormHeight?(px: number): void;
  /** "setup" = free trial: save the card with confirmSetup, charge nothing. */
  intentType?: "payment" | "setup";
}) {
  const stripe = useStripe();
  const elements = useElements();
  const paymentElementOptions = React.useMemo(
    () => ({
      layout: "tabs" as const,
      /*
       * No Link. A visitor whose email Stripe recognises was shown Link's saved
       * card ("Visa Debit ... Confirm", "Change payment method") with Link's
       * own black Confirm button, a second primary action beside "Start my
       * free trial" that does not finish the signup. With Link off the form is
       * always Card, Apple Pay and Google Pay, and the purple button below is
       * the only way through. Client-side only: the subscription is created
       * card-only (`payment_method_types: ["card"]`), and Link reached the form
       * as card autofill, which this option controls.
       */
      // Card step redesign (Haris brief, 4 Dec): the wallets moved out of this
      // element into the Express Checkout button above it, so this is the card
      // fields alone (no Card / Apple Pay tabs).
      wallets: { link: "never" as const, applePay: "never" as const, googlePay: "never" as const },
      paymentMethodOrder: ["card"],
      ...(hideTerms ? { terms: { card: "never" as const } } : {}),
    }),
    [hideTerms],
  );
  // Apple Pay on Safari, Google Pay on Chrome and Android, drawn by Stripe.
  const expressOptions = React.useMemo(() => {
    // On /signup/finish they tapped a wallet to get here, so it shows even when this browser has no
    // card saved in it yet ("always"); Stripe still leaves out a wallet the browser cannot run.
    const wallet =
      typeof window !== "undefined" && window.location.pathname === FINISH_PATH ? ("always" as const) : ("auto" as const);
    return {
      buttonHeight: 50,
      buttonType: { applePay: "plain" as const, googlePay: "plain" as const },
      paymentMethods: { applePay: wallet, googlePay: wallet, link: "never" as const, paypal: "never" as const, amazonPay: "never" as const, klarna: "never" as const },
      // Never `overflow: "never"` here: Stripe refuses it beside maxRows 1 and then draws no wallet
      // button at all, for anyone (found 12 Dec 2026).
      layout: { maxColumns: 1, maxRows: 1, overflow: "auto" as const },
      ...(applePayTerms ? { applePay: applePayTerms } : {}),
    };
  }, [applePayTerms]);
  const [walletShown, setWalletShown] = React.useState<boolean | null>(null);
  // Neema, 11 Dec 2026: no "open in your browser" note above the card fields inside the
  // Facebook / Instagram app any more. The step is finished in the app; Apple Pay in Safari is
  // offered once, at the foot of the step (OpenInBrowserPanel).

  // Stripe gives no event for "Pay without Link"; the iframe just grows. Its
  // height is the honest signal for which view is showing.
  const elementBoxRef = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    const box = elementBoxRef.current;
    if (!box || !onFormHeight) return;
    const ro = new ResizeObserver(([entry]) => onFormHeight(entry.contentRect.height));
    ro.observe(box);
    return () => ro.disconnect();
  }, [onFormHeight]);

  const [submitting, setSubmitting] = React.useState(false);
  const [awaitingBank, setAwaitingBank] = React.useState(false);
  const [elementReady, setElementReady] = React.useState(false);
  const [message, setMessage] = React.useState<string | null>(null);
  /** Set by `onLoadError`, or by the readiness deadline below. */
  const [elementError, setElementError] = React.useState<string | null>(null);

  /**
   * Deadline for `<PaymentElement>` becoming interactive.
   *
   * `STRIPE_JS_TIMEOUT_MS` guards only `loadStripe`; by the time this component
   * renders, Stripe.js has ALREADY loaded successfully. Everything after that —
   * `stripe.elements()`, the element's own iframe, and its authenticated lookup
   * of the PaymentIntent — had no deadline at all, which is the gap that let a
   * bad publishable key present as a permanent skeleton rather than an error.
   *
   * Stripe does emit `onLoadError` for most of those failures, but not all of
   * them (a throw inside `stripe.elements()` surfaces as an unhandled rejection
   * and never reaches this component), so the timer is the backstop that
   * guarantees the user always ends up with something actionable.
   */
  React.useEffect(() => {
    if (elementReady || elementError) return;
    const timer = window.setTimeout(() => {
      setElementError(SIGNUP_ERROR_COPY.STRIPE_UNAVAILABLE);
    }, 15_000);
    return () => window.clearTimeout(timer);
  }, [elementReady, elementError]);
  const [notice, setNotice] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!submitting) {
      setAwaitingBank(false);
      return;
    }
    const timer = window.setTimeout(
      () => setAwaitingBank(true),
      BANK_CHALLENGE_HINT_MS,
    );
    return () => window.clearTimeout(timer);
  }, [submitting]);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    await confirmNow();
  };

  // One confirm for the typed card and for Apple Pay / Google Pay: the wallet
  // fills the same Elements, so it saves to the trial exactly like a card and
  // StartTrial fires once, from the same onPaid.
  const confirmNow = async () => {
    // Three independent guards, because this is the one submit in the flow
    // that moves money: local in-flight flag, the shell's busy flag, and
    // Stripe.js actually being ready.
    if (submitting || busy || !stripe || !elements) return;

    setSubmitting(true);
    setMessage(null);
    setNotice(null);

    try {
      if (isMockSignup()) {
        // Localhost rehearsal: check the card fields like the real confirm
        // would, then stop. Nothing reaches Stripe beyond the form itself.
        const { error: fieldError } = await elements.submit();
        if (fieldError) {
          setMessage(fieldError.message ?? SIGNUP_ERROR_COPY.CARD_DECLINED);
          return;
        }
        await new Promise((r) => setTimeout(r, 1200));
        // ?scenario=card-declined / card-auth-failed: the same inline message
        // a real decline or failed bank check shows (see /dev/signup-states).
        const outcome = mockCardOutcome();
        if (outcome) {
          setMessage(SIGNUP_ERROR_COPY[outcome]);
          return;
        }
        mockMarkPaid();
        onPaid();
        return;
      }

      if (intentType === "setup") {
        // Free trial. The client secret is the subscription's SetupIntent, so
        // this saves the card (with 3-D Secure if the bank asks) and charges
        // nothing. signup-provision re-checks with Stripe that the card really
        // is on file before building the portal.
        // The trial form is in deferred mode (see elementsOptions): Stripe
        // wants the fields checked first, then the intent named.
        const { error: submitError } = await elements.submit();
        if (submitError) {
          setMessage(submitError.message ?? SIGNUP_ERROR_COPY.CARD_DECLINED);
          return;
        }
        const { error: setupError, setupIntent } = await stripe.confirmSetup({
          elements,
          ...(clientSecret ? { clientSecret } : {}),
          redirect: "if_required",
          confirmParams: { return_url: `${window.location.origin}/?signup=resume` },
        });
        if (setupError) {
          handleStripeError(setupError, { setMessage, onError });
          return;
        }
        switch (setupIntent?.status) {
          case "succeeded":
          case "processing":
            onPaid();
            return;
          case "requires_payment_method":
            setMessage(SIGNUP_ERROR_COPY.CARD_DECLINED);
            return;
          case "requires_action":
          case "requires_confirmation":
            setMessage(SIGNUP_ERROR_COPY.CARD_AUTH_FAILED);
            return;
          case "canceled":
            onError({ code: "PAYMENT_EXPIRED", message: SIGNUP_ERROR_COPY.PAYMENT_EXPIRED });
            return;
          default:
            setMessage(SIGNUP_ERROR_COPY.INTERNAL);
            return;
        }
      }

      const { error: stripeError, paymentIntent } = await stripe.confirmPayment({
        elements,
        redirect: "if_required",
        confirmParams: {
          // Never expected to be used: card-only payments complete in the
          // iframe. Stripe requires it to be present regardless.
          return_url: `${window.location.origin}/?signup=resume`,
        },
      });

      if (stripeError) {
        handleStripeError(stripeError, { setMessage, onError });
        return;
      }

      switch (paymentIntent?.status) {
        case "succeeded":
          onPaid();
          return;

        case "processing":
          // Asynchronous payment method. Stripe has accepted it and it will
          // settle; both `signup-resume` and `signup-provision` re-verify the
          // subscription against Stripe before anything is written, so it is
          // safe to move on.
          setNotice(
            "Your payment is going through. You can carry on setting up.",
          );
          onPaid();
          return;

        case "requires_payment_method":
          setMessage(SIGNUP_ERROR_COPY.CARD_DECLINED);
          return;

        case "requires_action":
        case "requires_confirmation":
          // With `redirect: "if_required"` Stripe resolves these itself, so
          // landing here means authentication was started and abandoned.
          setMessage(SIGNUP_ERROR_COPY.CARD_AUTH_FAILED);
          return;

        case "canceled":
          onError({
            code: "PAYMENT_EXPIRED",
            message: SIGNUP_ERROR_COPY.PAYMENT_EXPIRED,
          });
          return;

        default:
          setMessage(SIGNUP_ERROR_COPY.INTERNAL);
          return;
      }
    } catch {
      // confirmPayment rejecting (rather than resolving with an error) is a
      // transport failure. No charge was taken.
      setMessage(SIGNUP_ERROR_COPY.STRIPE_UNAVAILABLE);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form id="signup-payment-form" onSubmit={handleSubmit} noValidate>
      {/*
        `layout: "tabs"` matches the rest of the platform's Stripe surfaces.
        The element renders its own labels and inline field validation, and it
        is keyboard-accessible inside its iframe — we must not wrap it in our
        own <Label>, which would point at nothing.
      */}
      {/* Apple Pay / Google Pay first. Hidden, with its divider, when the
          device has no wallet (Stripe reports none on ready). */}
      <div hidden={walletShown === false} data-testid="express-checkout">
        <ExpressCheckoutElement
          options={expressOptions}
          onReady={({ availablePaymentMethods }) => {
            const any = !!availablePaymentMethods && Object.values(availablePaymentMethods).some(Boolean);
            setWalletShown(any);
          }}
          onClick={(event) => {
            captureSignup("signup_wallet_clicked", { wallet: event.expressPaymentType });
            event.resolve();
          }}
          onConfirm={() => void confirmNow()}
        />
        {walletShown && (
          <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground" aria-hidden>
            <span className="h-px flex-1 bg-foreground/10 dark:bg-white/10" />
            or pay by card
            <span className="h-px flex-1 bg-foreground/10 dark:bg-white/10" />
          </div>
        )}
      </div>
      <div ref={elementBoxRef}>
      <PaymentElement
        options={paymentElementOptions}
        onReady={() => setElementReady(true)}
        /**
         * The one event that names why the card form did not appear.
         *
         * It was previously not wired at all, and that is how a corrupted
         * `STRIPE_UAE_LIVE_PUBLISHABLE_KEY` cost a day: Stripe.js loaded fine,
         * <Elements> mounted fine, and then the element could not authenticate
         * to resolve the PaymentIntent. `onReady` simply never fired, the two
         * placeholder bars below rendered forever, and the only trace was an
         * error in the browser console that nobody was looking at.
         */
        onLoadError={({ error: loadError }) => {
          console.error("[signup] PaymentElement failed to load:", loadError);
          setElementError(
            loadError?.message ?? SIGNUP_ERROR_COPY.STRIPE_UNAVAILABLE,
          );
        }}
        onChange={() => {
          // Any edit invalidates the previous decline message.
          if (message) setMessage(null);
        }}
      />
      </div>

      {/*
        A card form that never becomes ready must not read as "still loading"
        indefinitely. Whichever arrives first — an explicit load error or the
        readiness deadline — replaces the placeholder with something the user
        can act on.
      */}
      {!elementReady && elementError && (
        <Alert variant="destructive" className="mt-3">
          <TriangleAlert />
          <AlertTitle>We couldn&apos;t load the card form</AlertTitle>
          <AlertDescription>{elementError}</AlertDescription>
        </Alert>
      )}

      {!elementReady && !elementError && (
        <div className="mt-3 space-y-2" aria-hidden="true">
          <div className="h-10 animate-pulse rounded-md bg-muted" />
          <div className="h-10 animate-pulse rounded-md bg-muted" />
        </div>
      )}

      {/*
        One polite live region for every asynchronous state this step can be in,
        so a screen-reader user is told what is happening without having to go
        looking for it.
      */}
      <div aria-live="polite" className="mt-3 space-y-2">
        {submitting && (
          // Review 1 (V14): the loading state is on the button only; this line
          // stays for screen readers but is not shown a second time.
          <p className="sr-only">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            {awaitingBank
              ? "Waiting for your bank…"
              : intentType === "setup"
                ? "Saving your card…"
                : "Confirming your payment…"}
          </p>
        )}
        {notice && !message && (
          <p className="text-sm text-muted-foreground">{notice}</p>
        )}
        {message && <p className="text-sm text-red-600 dark:text-red-400">{message}</p>}
      </div>
    </form>
  );
}

/**
 * Maps a Stripe.js error onto either an inline message (the user can fix it
 * right here) or an `OnboardingError` for the shell (the step itself cannot
 * recover — the PaymentIntent needs recreating).
 *
 * Nothing is reported through BOTH channels: the shell renders its own banner
 * from `state.error`, so surfacing a decline that way as well would print the
 * same sentence twice.
 */
function handleStripeError(
  stripeError: { type?: string; code?: string; message?: string },
  {
    setMessage,
    onError,
  }: {
    setMessage(msg: string): void;
    onError(err: OnboardingError): void;
  },
): void {
  const code = stripeError.code ?? "";

  // The PaymentIntent is gone or in a state that cannot be confirmed — usually
  // an `incomplete_expired` subscription (~23 h). Nothing was charged; the
  // shell mints a fresh one.
  if (
    code === "payment_intent_unexpected_state" ||
    code === "setup_intent_unexpected_state" ||
    code === "resource_missing" ||
    code === "payment_intent_incompatible_payment_method"
  ) {
    onError({
      code: "PAYMENT_EXPIRED",
      message: stripeError.message ?? SIGNUP_ERROR_COPY.PAYMENT_EXPIRED,
    });
    return;
  }

  if (code === "payment_intent_authentication_failure" || code === "setup_intent_authentication_failure") {
    setMessage(SIGNUP_ERROR_COPY.CARD_AUTH_FAILED);
    return;
  }

  if (stripeError.type === "card_error") {
    // Stripe's own message names the actual reason ("Your card has
    // insufficient funds.") and is far more actionable than our generic copy.
    setMessage(stripeError.message ?? SIGNUP_ERROR_COPY.CARD_DECLINED);
    return;
  }

  if (stripeError.type === "validation_error") {
    setMessage(stripeError.message ?? "Please check your card details.");
    return;
  }

  if (
    stripeError.type === "api_connection_error" ||
    stripeError.type === "api_error" ||
    stripeError.type === "rate_limit_error"
  ) {
    setMessage(SIGNUP_ERROR_COPY.STRIPE_UNAVAILABLE);
    return;
  }

  setMessage(stripeError.message ?? SIGNUP_ERROR_COPY.INTERNAL);
}

// ---------------------------------------------------------------------------
// Non-Elements states
// ---------------------------------------------------------------------------

/**
 * EVERY branch of this step renders `<form id="signup-payment-form">`, including
 * the ones that have no card field in them.
 *
 * The dialog footer holds the step's primary button and reaches this form by id
 * (`<Button type="submit" form="signup-payment-form">`). It disables that button
 * only while `state.payment.clientSecret` is null — which it cannot improve on,
 * because whether Stripe.js finished loading is known only here. So in the
 * window where a client secret HAS arrived but Elements is not mounted (Stripe.js
 * still downloading, or blocked outright), the footer shows an enabled
 * "Pay $199 and continue" button. If the fallback branches rendered a bare
 * `<div>`, that button would point at nothing and clicking it would do nothing
 * at all — a dead primary CTA on the one screen that takes money.
 *
 * Giving each fallback the same form id with a submit handler that performs that
 * branch's own recovery means the footer button is always live and always does
 * the most sensible thing available.
 */
function FallbackForm({
  onSubmit,
  children,
}: {
  onSubmit?(): void;
  children: React.ReactNode;
}) {
  return (
    <form
      id="signup-payment-form"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit?.();
      }}
    >
      {children}
    </form>
  );
}

function PaymentSkeleton({
  hasError,
  busy,
  onRetryIntent,
}: {
  hasError: boolean;
  busy: boolean;
  onRetryIntent(): void;
}) {
  // When the shell is carrying an error it has already rendered the banner —
  // all this needs to add is the way to try again.
  if (hasError && !busy) {
    return (
      <FallbackForm onSubmit={onRetryIntent}>
        <p className="text-sm text-muted-foreground">
          We couldn&apos;t load the payment form.
        </p>
        <Button
          type="button"
          variant="outline"
          onClick={onRetryIntent}
          className="mt-3"
        >
          <CreditCard className="h-4 w-4" />
          Try again
        </Button>
      </FallbackForm>
    );
  }

  return (
    // No submit handler: the intent (or Stripe.js) is still on its way, and the
    // right response to an early press is to swallow it, not to restart a
    // request that is already in flight.
    <FallbackForm>
      <div
        className="space-y-2"
        role="status"
        aria-label="Loading the secure payment form"
      >
        <div className="h-10 animate-pulse rounded-md bg-muted" />
        <div className="h-10 animate-pulse rounded-md bg-muted" />
        <div className="h-10 animate-pulse rounded-md bg-muted" />
      </div>
    </FallbackForm>
  );
}

/** §5 row 14 — Stripe.js itself never loaded. */
function StripeJsFailurePanel({
  busy,
  onRetryIntent,
  onRetryStripeJs,
}: {
  busy: boolean;
  onRetryIntent(): void;
  onRetryStripeJs(): void;
}) {
  // Clearing the cache alone was not enough to retry. `stripePromise` is
  // memoised on the publishable key, and the key is identical between attempts,
  // so the memo never re-ran and the component kept awaiting the promise it
  // already had. `onRetryStripeJs` bumps an attempt counter that the memo also
  // depends on, which is what actually forces a fresh `loadStripe`.
  const retry = () => {
    if (busy) return;
    stripeJsCache.clear();
    onRetryStripeJs();
    onRetryIntent();
  };

  return (
    <FallbackForm onSubmit={retry}>
      <Alert variant="destructive">
        <TriangleAlert />
        <AlertTitle>We couldn&apos;t load the payment form</AlertTitle>
        <AlertDescription>
          {SIGNUP_ERROR_COPY.STRIPE_JS_UNAVAILABLE}
        </AlertDescription>
      </Alert>
      <Button
        type="button"
        variant="outline"
        disabled={busy}
        onClick={retry}
        className="mt-3"
      >
        {busy ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <CreditCard className="h-4 w-4" />
        )}
        Try again
      </Button>
    </FallbackForm>
  );
}

/** §5 row 36 — a Stripe key is missing server-side. Retrying cannot fix it. */
function ConfigurationErrorPanel() {
  return (
    // Deliberately inert. The dialog hides its primary button for a
    // CONFIG_MISSING error, but this panel also covers `isUnexplainedGap`, where
    // there is no error code for the dialog to react to — so the form still has
    // to exist, and submitting it must not pretend a retry will help.
    <FallbackForm>
      <Alert variant="destructive">
        <TriangleAlert />
        <AlertTitle>Signup is temporarily unavailable</AlertTitle>
        <AlertDescription>{SIGNUP_ERROR_COPY.CONFIG_MISSING}</AlertDescription>
      </Alert>
      <Button
        asChild
        className="mt-4 bg-indigo-600 text-white shadow-lg shadow-indigo-600/25 transition-all hover:bg-indigo-700 hover:shadow-xl hover:shadow-indigo-600/30 dark:bg-indigo-500 dark:hover:bg-indigo-600"
      >
        <a href="mailto:support@drive-247.com">Email support</a>
      </Button>
    </FallbackForm>
  );
}

/**
 * One field for a promo OR a referral code, behind a small "Have a code?" link.
 *
 * `promo-code-lookup` decides the kind from the code itself, so the box does
 * not need to ask. It is one box named for both kinds, so somebody holding a
 * friend's referral code can see it belongs here. Since 2026-11-19 it starts
 * closed (the owner: the big empty box drew the eye away from the card on the
 * last step), and opens on a tap. It starts OPEN, filled, whenever a code is
 * already in play: one applied to the subscription, or one carried in by a
 * referral link / ?ref= (the d247_ref cookie).
 *
 * The subscription carries a single discount, so applying a code REPLACES the
 * one on it, and the line under the box says which one went.
 */
export function DiscountCodeFields({
  busy,
  applied,
  onApply,
}: {
  busy: boolean;
  /** The code already on this subscription, if any. */
  applied: PromoOffer | null;
  onApply(code: string | null): Promise<string | null>;
}) {
  const [value, setValue] = React.useState("");
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [replaced, setReplaced] = React.useState<string | null>(null);
  /** The referral code a link carried in (the d247_ref cookie), if any. */
  const [carriedReferral, setCarriedReferral] = React.useState<string | null>(null);
  const [open, setOpen] = React.useState(Boolean(applied));
  const inputRef = React.useRef<HTMLInputElement>(null);
  /** Focus the box only when it was opened by a tap, never on arrival. */
  const focusOnOpenRef = React.useRef(false);

  /*
   * A referral arriving by link is already APPLIED by the provider before this
   * step renders. Showing the box empty (or hidden) under that reads as "we
   * lost it", so the carried code is put back in an open box.
   */
  React.useEffect(() => {
    const carried = readReferralCodeFromDocument();
    if (carried) {
      setValue((v) => v || carried);
      setCarriedReferral(carried.trim().toUpperCase());
      setOpen(true);
    }
  }, []);

  // The applied code lives in the box, so the box is where it is removed.
  const appliedCode = applied?.displayCode ?? null;
  React.useEffect(() => {
    if (appliedCode) {
      setValue(appliedCode);
      setOpen(true);
    }
  }, [appliedCode]);

  React.useEffect(() => {
    if (open && focusOnOpenRef.current) {
      focusOnOpenRef.current = false;
      inputRef.current?.focus();
    }
  }, [open]);
  const showingApplied = !!appliedCode && value.trim().toUpperCase() === appliedCode.toUpperCase();
  /*
   * Ghulam, 29 Nov 2026: "when somebody comes in through a referral link the
   * referral code is already there and it is read only." A referral that came
   * by link cannot be removed or replaced, here or on the server (which code
   * wins, referral_locked). A referral code someone typed is not locked.
   */
  const locked =
    applied?.kind === "referral" && !!carriedReferral && appliedCode?.toUpperCase() === carriedReferral;

  const remove = async () => {
    if (pending || busy) return;
    setPending(true);
    setError(null);
    setReplaced(null);
    try {
      await onApply(null);
      setValue("");
    } finally {
      setPending(false);
    }
  };

  const submit = async () => {
    const code = value.trim();
    if (!code || pending || busy || locked) return;

    const previous = applied?.displayCode ?? null;
    const isReplacement = !!previous && previous.toUpperCase() !== code.toUpperCase();

    setPending(true);
    setError(null);
    setReplaced(null);
    try {
      const failure = await onApply(code);
      if (failure) {
        setError(failure);
        return;
      }
      if (isReplacement) setReplaced(previous);
    } finally {
      setPending(false);
    }
  };

  if (!open) {
    return (
      <p className="mt-2 text-xs">
        <button
          type="button"
          aria-expanded={false}
          disabled={busy}
          onClick={() => {
            focusOnOpenRef.current = true;
            setOpen(true);
          }}
          className="relative font-medium text-indigo-600 underline-offset-4 hover:underline disabled:opacity-50 max-sm:after:absolute max-sm:after:-inset-x-2 max-sm:after:-inset-y-3 max-sm:after:content-[''] dark:text-indigo-400"
        >
          Have a code?
        </button>
      </p>
    );
  }

  return (
    <form
      className="mt-3"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <label htmlFor="signup-discount-code" className="mb-1 block text-xs font-medium text-muted-foreground">
        Promo or referral code
      </label>
      <div className="flex gap-2">
        <Input
          ref={inputRef}
          id="signup-discount-code"
          value={value}
          readOnly={locked}
          aria-readonly={locked || undefined}
          onChange={(e) => {
            if (locked) return;
            setValue(e.target.value.toUpperCase());
            setError(null);
            setReplaced(null);
          }}
          placeholder="Enter a code"
          aria-invalid={!!error || undefined}
          aria-describedby={error ? "signup-discount-code-error" : undefined}
          autoComplete="off"
          spellCheck={false}
          maxLength={64}
          className="h-10 rounded-none border-0 border-b border-foreground/15 bg-transparent px-0 font-mono text-sm uppercase shadow-none placeholder:font-sans placeholder:normal-case focus-visible:border-indigo-600 focus-visible:ring-0 max-sm:h-11 max-sm:text-base dark:border-white/15 dark:bg-transparent"
        />
        {locked ? null : showingApplied ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-9 shrink-0 rounded-full px-4 max-sm:h-11"
            disabled={pending || busy}
            onClick={() => void remove()}
          >
            {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : "Remove"}
          </Button>
        ) : (
          <Button
            type="submit"
            variant="outline"
            size="sm"
            className="h-9 shrink-0 rounded-full px-4 max-sm:h-11"
            disabled={!value.trim() || pending || busy}
          >
            {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : "Apply"}
          </Button>
        )}
      </div>
      {error && (
        <p id="signup-discount-code-error" className="mt-1.5 text-xs text-destructive" role="alert">
          {error}
        </p>
      )}
      {locked && applied && (
        <p className="mt-1.5 text-xs text-muted-foreground" role="note">
          {applied.referrerName ? `${applied.referrerName} invited you` : "You came through a referral link"}:{" "}
          {applied.discountText} {applied.durationText}. This code can&apos;t be changed.
        </p>
      )}
      {replaced && (
        <p className="mt-1.5 text-xs text-amber-700 dark:text-amber-400" role="status">
          {replaced} was replaced. Only one code can be on a subscription.
        </p>
      )}
    </form>
  );
}

/**
 * The plans on the payment step, always on show: every plan in the live
 * catalogue, with the one being bought ticked. Picking another mints a new intent for it
 * (the provider's `changePlan`; the server cancels the old incomplete
 * subscription, so two can never be live). Names, bands and prices come from
 * the catalogue the pricing cards were rendered from, never from copy here.
 */
export function PlanPicker({
  plans,
  currentId,
  busy,
  campaignOffer = null,
  onPick,
}: {
  plans: readonly SignupPlan[];
  currentId: SignupPlanId;
  busy: boolean;
  /** Black Friday: the 30% price for the first 3 months, the plan price struck through. */
  /** feat-002: the running campaign's offer; its price is shown on every plan. */
  campaignOffer?: PromoOffer | null;
  onPick(id: SignupPlanId): void;
}) {
  return (
    <div
      id="signup-plan-picker"
      role="radiogroup"
      aria-labelledby="signup-plan-label"
      className="grid gap-1"
    >
      {plans.map((p) => {
        const selected = p.id === currentId;
        return (
          <button
            key={p.id}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={busy}
            onClick={() => onPick(p.id)}
            className={cn(
              // The questions' answer rows: the chosen one on a light wash.
              "flex items-center justify-between gap-3 rounded-full py-2 pr-4 pl-4 text-left transition-colors duration-200 ease-out disabled:opacity-60 motion-reduce:transition-none",
              selected
                ? "bg-indigo-600/[0.08] ring-1 ring-indigo-600/25 dark:bg-indigo-400/[0.12] dark:ring-indigo-400/30"
                : "hover:bg-foreground/[0.03]",
            )}
          >
            <span className="min-w-0">
              <span className="block text-sm font-medium">{p.name}</span>
              <span className="block text-xs text-muted-foreground">{p.fleetBand}</span>
            </span>
            <span className="flex shrink-0 items-center gap-2 text-sm font-semibold tabular-nums">
              {campaignOffer && (
                <span className="text-xs font-normal text-muted-foreground line-through">
                  <span className="sr-only">Was </span>
                  {formatPlanPriceUsd(p)}
                </span>
              )}
              {campaignOffer ? formatUsdCents(discountedCents(p.amountCents, campaignOffer)) : formatPlanPriceUsd(p)}
              <span className="-ml-1.5 text-xs font-normal text-muted-foreground">/month</span>
              <span
                aria-hidden
                className={cn(
                  "flex size-[18px] items-center justify-center rounded-full border",
                  selected
                    ? "border-indigo-600 bg-indigo-600 text-white dark:border-indigo-400 dark:bg-indigo-400 dark:text-[#0e0e14]"
                    : "border-zinc-300 text-transparent dark:border-white/20",
                )}
              >
                <Check className="size-3" strokeWidth={3} />
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
