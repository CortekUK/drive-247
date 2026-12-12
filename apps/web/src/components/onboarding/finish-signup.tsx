"use client";

import { useEffect, useRef } from "react";
import { Loader2 } from "lucide-react";

import type { SignupPlan } from "@/lib/plans";

import { OnboardingProvider, useOnboarding } from "./onboarding-provider";
import { SignupWash } from "./signup-ui";
import { prewarmStripeJs } from "./stripe-prewarm";

/** Opened with nothing to finish (a bookmark, a spent address): how long before the home page. */
const NOTHING_TO_OPEN_MS = 4_000;

/** The signup on its own page: see app/signup/finish/page.tsx. */
export function FinishSignup({ plans }: { plans: readonly SignupPlan[] }) {
  return (
    <OnboardingProvider plans={plans}>
      <Waiting />
    </OnboardingProvider>
  );
}

/** What shows until the signup opens over it, and the way home once it is closed. */
function Waiting() {
  const { isOpen, state } = useOnboarding();
  const opened = useRef(false);
  const building = state.step === "provisioning" || state.step === "done";

  // Stripe's script downloads while the sign-in runs, not after it.
  useEffect(() => prewarmStripeJs(), []);

  useEffect(() => {
    if (isOpen || building) {
      opened.current = true;
      return;
    }
    // There is no page behind this signup, so closing it goes to the home page.
    const timer = window.setTimeout(() => window.location.replace("/"), opened.current ? 0 : NOTHING_TO_OPEN_MS);
    return () => window.clearTimeout(timer);
  }, [isOpen, building]);

  return (
    <main id="main" className="fixed inset-0 bg-white">
      <SignupWash />
      <div className="relative flex h-full items-center justify-center gap-3" role="status">
        <Loader2 className="size-5 animate-spin text-indigo-600" aria-hidden />
        <p className="text-sm text-muted-foreground">Opening your last step…</p>
      </div>
    </main>
  );
}
