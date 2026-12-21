"use client";

/**
 * Bryan's free setup call as one quiet line on the home (Neema, 20 Dec, item 7),
 * in the same style as the Connect Stripe line above it. Shown to the owner
 * only while the call is on offer: gone once booked, done or hidden. The button
 * opens the same calendar as the sidebar card, through OPEN_ONBOARDING_CALL_EVENT.
 */
import { useAuth } from "@/stores/auth-store";
import { OPEN_ONBOARDING_CALL_EVENT, useFirstSteps } from "@/hooks/use-first-steps";

export function OnboardingCallBanner() {
  const { appUser } = useAuth();
  const first = useFirstSteps();

  const isOwner = appUser?.role === "head_admin" || appUser?.role === "admin";
  if (!first.ready || first.call !== "offer" || (!isOwner && !first.fake)) return null;

  // Directly under the Stripe line when that shows; otherwise it is the first
  // line on the page and takes the Stripe line's spacing.
  const underStripe = !first.stripeConnected;

  return (
    <div
      role="status"
      className={`mb-6 flex shrink-0 items-start gap-3 rounded-xl md:mb-[39px] ${
        underStripe ? "-mt-3 md:-mt-[27px]" : "md:mt-3.5"
      } bg-foreground/[0.04] px-5 py-3.5 text-[14px] text-[var(--pv-ink-2)] dark:bg-foreground/[0.07] sm:items-center`}
    >
      <img
        src="/team/bryan.jpg"
        alt=""
        className="mt-px size-[22px] shrink-0 rounded-full object-cover sm:mt-0"
      />
      <p className="min-w-0 flex-1 leading-snug">
        Want a free 30-minute setup call with Bryan? He&apos;ll help you add your cars and connect payments.
      </p>
      <button
        type="button"
        onClick={() => window.dispatchEvent(new Event(OPEN_ONBOARDING_CALL_EVENT))}
        className="shrink-0 font-medium text-[var(--pv-accent-ink)] underline-offset-4 hover:underline"
      >
        Book a call
      </button>
    </div>
  );
}
