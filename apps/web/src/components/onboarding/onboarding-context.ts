"use client";

import { createContext, useContext } from "react";
import type { OnboardingContextValue } from "./onboarding-types";

/*
 * The signup's context, in a module of its own (Turo alternative page, 8 Dec 2026).
 *
 * It used to live in onboarding-provider.tsx, so a plan card that only READS it (to know whether a
 * signup is on the page) imported the whole signup flow with it, down to the payment step, whose
 * `@stripe/stripe-js` import loads Stripe.js the moment it is evaluated. A page that shows the plan
 * cards without a signup (/turo-alternative, which sends every button to the landing page's signup)
 * then shipped the signup's code and Stripe.js for nothing. The provider still owns the value; it
 * imports this context and re-exports both names, so nothing else changes.
 */

/** Exported only for the provider and the dev build-screen replay (dev/build-screen-replay.tsx). */
export const OnboardingContext = createContext<OnboardingContextValue | null>(null);

/**
 * The same context, but `null` outside a provider instead of a throw.
 *
 * For the one legitimate caller of a signup component that is NOT driving the
 * live signup: `<PlanCard>` rendered with its own `onSelect`, where mounting the
 * provider would be wrong — it owns the dialog, the provisioning overlay and a
 * passive session probe, none of which belong on a surface that deliberately
 * creates nothing.
 *
 * `useOnboarding` (onboarding-provider.tsx) stays the default and stays loud, so a card that
 * genuinely meant to open the dialog still fails at the first render rather than turning into a
 * button that silently does nothing.
 */
export function useOptionalOnboarding(): OnboardingContextValue | null {
  return useContext(OnboardingContext);
}
