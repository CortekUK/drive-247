import { headers } from "next/headers";

import { loadFleetSeed } from "@nw/components/fleet/fleet-seed";
import { formatMoney } from "@nw/components/fleet/format";
import { DEV_FALLBACK_TENANT_SLUG, TENANT_HEADER } from "@nw/lib/constants";
import { Editable, cmsHide, cmsSection } from "@nw/lib/cms/editable";
import { pageMetadata } from "@nw/lib/cms/metadata";
import { isEditMode, loadSection } from "@nw/lib/cms/server";
import { CenteredHeader } from "@nw/site-v2/kit";
import { FleetCarsSection, FleetPricingSection } from "@nw/site-v2/sections/fleet-pricing-section";
import { HomeCta } from "@nw/site-v2/sections/home-cta";
import { ScrollReveal } from "@nw/site-v2/sections/scroll-reveal";
import { TestimonialsSection } from "@nw/site-v2/sections/testimonials-section";

/**
 * Northwind booking site v2 — /fleet. Its one job is choosing a car: a
 * centred headline with the facts a renter weighs first (how many cars, the
 * lowest price), one strip explaining daily, weekly and monthly prices, then
 * the cars. Reviews (once there are any) and the closing scene after.
 */

export function generateMetadata() {
  return pageMetadata("fleet", "Fleet and Pricing");
}

export default async function NorthwindV2FleetPage() {
  const requestHeaders = await headers();
  const tenantSlug = requestHeaders.get(TENANT_HEADER) ?? DEV_FALLBACK_TENANT_SLUG;
  const [seed, hero, editing] = await Promise.all([
    loadFleetSeed(tenantSlug),
    loadSection("fleet", "hero", {
      title: "Our cars and prices",
      subtitle: "Every car we rent, with its price. Choose one to pick your dates and see the total for your trip.",
      hide_facts: false,
    }),
    isEditMode(),
  ]);

  const cars = seed?.vehicles ?? [];
  const rates = cars.map((v) => v.dailyRent).filter((r): r is number => r != null && r > 0);
  const facts = [
    cars.length > 0 ? `${cars.length} ${cars.length === 1 ? "car" : "cars"}` : null,
    rates.length > 0 ? `from ${formatMoney(Math.min(...rates), seed?.currencyCode ?? null)} a day` : null,
  ].filter(Boolean);

  return (
    <>
      <ScrollReveal />
      <CenteredHeader
        cms={cmsSection("fleet.hero", "Hero")}
        title={<Editable path="fleet.hero.title">{hero.title}</Editable>}
        description={<Editable path="fleet.hero.subtitle">{hero.subtitle}</Editable>}
        meta={
          facts.length > 0 && (!hero.hide_facts || editing) ? (
            // The car count and lowest price come from the fleet; only whether they show is the operator's.
            <span {...(editing ? cmsHide("fleet.hero.hide_facts", !!hero.hide_facts, "line", "bottom") : {})}>
              {facts.join(" · ")}
            </span>
          ) : undefined
        }
        wave
      />
      <FleetPricingSection seed={seed} />
      <FleetCarsSection seed={seed} />
      <TestimonialsSection page="fleet" />
      <HomeCta page="fleet" />
    </>
  );
}
