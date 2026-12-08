"use client";

import { PricingBreakdown } from "@/components/pricing/pricing-breakdown";
import type { EnterpriseCard } from "@/lib/enterprise-card-server";
import { SIGNUP_PLANS, type SignupPlan } from "@/lib/plans";
import type { PromoOffer } from "@/lib/promo-offer";
import { TURO_ALT_SIGNUP_HREF, withAdParams } from "./signup-href";

/**
 * The landing page's plan cards (the same PricingBreakdown, from the same live catalogue and the same
 * running offer), so the prices can never differ between the two pages.
 *
 * A plan's button goes to the same signup as every other button on this page (Neema's brief: one
 * link for every "Start your free trial"). The cards are used directly rather than through
 * <PricingSection>, which imports the whole signup flow (and with it Stripe.js) for the dialog this
 * page never opens: that keeps the page light on a phone.
 */
export function TuroPricing({
  plans,
  offer,
  enterprise,
  cardSkip,
}: {
  plans: readonly SignupPlan[];
  offer: PromoOffer | null;
  enterprise: EnterpriseCard | null;
  cardSkip: boolean;
}) {
  // As PricingSection does: never an empty grid, even if the catalogue came back empty.
  const catalogue = plans.length > 0 ? plans : SIGNUP_PLANS;
  return (
    <section id="pricing" aria-label="Pricing" className="bg-muted/50 pb-12 pt-2 sm:pb-16">
      <div className="mx-auto max-w-[1360px] px-4 sm:px-6">
        <div className="pb-body">
          <PricingBreakdown
            plans={catalogue}
            enterprise={enterprise}
            offer={offer}
            onSelect={() => window.location.assign(withAdParams(TURO_ALT_SIGNUP_HREF, window.location.search))}
            showTrial
            cardSkip={cardSkip}
          />
        </div>
      </div>
    </section>
  );
}
