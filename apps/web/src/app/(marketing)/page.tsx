import type { Metadata } from "next";
import { Hero } from "@/components/sections/hero";
import { OperationsDashboard } from "@/components/sections/operations-dashboard";
import { RentalCards } from "@/components/sections/rental-cards";
import { LaunchSection } from "@/components/sections/launch-section";
import { TuroStory } from "@/components/sections/turo-story";
import { CalendarSection } from "@/components/sections/calendar-section";
import { ProductTrack, TrackIntro } from "@/components/sections/product-track";
import { Accent } from "@/components/sections/section-heading";
import { TraxSection } from "@/components/sections/trax-section";
import { PwaSection } from "@/components/sections/pwa-section";
import { LandingTour } from "@/components/tour/landing-tour";
import { PhoneLine } from "@/components/tour/phone-line";
import { MultichatSection } from "@/components/sections/multichat-section";
import { InsightsGallery } from "@/components/sections/insights-gallery";
import { TrackPhoneStage } from "@/components/sections/track-phone-stage";
import { IntegrationsSection } from "@/components/sections/integrations-section";
import { TestimonialsSection } from "@/components/sections/testimonials-section";
import { NumbersIntro, NumbersSection } from "@/components/sections/numbers-section";
import { OperatorMap } from "@/components/sections/operator-map";
import { fetchOperatorMap } from "@/lib/operator-map-server";
import { StoriesSection } from "@/components/sections/stories-section";
import { BookDemoSection } from "@/components/sections/book-demo-section";
import { BlogSection } from "@/components/sections/blog-section";
import { connection } from "next/server";
import { headers } from "next/headers";
import { BlackFridayBanner } from "@/components/sections/black-friday-banner";
import { RememberReferralCode } from "@/components/sections/remember-referral-code";
import { isProductionHost, parseOfferNow } from "@/lib/campaign";
import { fetchCampaignOffer } from "@/lib/campaign-offer-server";

import { YourSite } from "@/components/sections/your-site";
import { DemoIntro } from "@/components/sections/demo-intro";
import { PricingSection } from "@/components/sections/pricing";
import { campaignPercentOff, fetchCardSkipEnabled } from "@/lib/card-skip";
import { ReferralBanner } from "@/components/sections/referral-banner";
import { fetchSignupPlans } from "@/lib/plans-server";
import { fetchEnterpriseCard } from "@/lib/enterprise-card-server";
import { fetchTestimonials } from "@/lib/testimonials-server";
import { lookupPromoOffer } from "@/lib/promo-lookup-server";
import { normalizeReferralCode } from "@/lib/referral-cookie";
import { fetchLandingVersion, parseLandingPreview } from "@/lib/landing-version-server";
import { Header } from "@/components/layout/header";
import { Footer } from "@/components/layout/footer";
import { LandingV2 } from "@/components/landing-v2/landing-v2";
import { LandingTheme } from "@/components/shared/landing-theme";
import { SectionCta } from "@/components/sections/section-cta";

// The home page's own address (Google Ads and SEO list, item 3): www, like every other page.
export const metadata: Metadata = { alternates: { canonical: "/" } };

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ ref?: string; promo?: string; landing?: string; bf_now?: string; offer_now?: string }>;
}) {
  // The pricing tier section (and with it self-serve signup) shows whenever at
  // least one plan is switched on in the admin Signup Plans page. There is no
  // separate master switch: hiding every plan hides the section.
  //
  // `connection()` renders this page per request, explicitly, so a referral
  // arrival (`?ref=`) is read fresh. The plan catalogue keeps its own
  // 10-second cache.
  await connection();

  /*
   * A Drive247 referral code THIS REQUEST arrived with.
   *
   * Only `?ref=`, deliberately — not the cookie. `/r/{code}` sets the cookie
   * and redirects to `/?ref=CODE#pricing`, so both ways in carry the parameter
   * and an arrival is the same shape either way.
   *
   * This used to fall back to the cookie, which reads as the same thing and is
   * not. The cookie lasts 90 days and nothing on this page clears it, so one
   * click on a referral link three months ago greeted that browser with an
   * invite banner on every direct visit since, with no way to dismiss it.
   *
   * The cookie has NOT gone anywhere: it is still set by /r/{code}, still read
   * by the onboarding provider, and still applies the discount at checkout. An
   * invited operator who wanders off and comes back a week later is quoted the
   * standard price here, and still pays the discounted one. What it no longer
   * does is drive this page's chrome.
   */
  const params = (await searchParams) ?? {};
  // `?promo=BF30` (the Black Friday ad) is read exactly like `?ref=`.
  const ref = normalizeReferralCode(params.ref ?? params.promo);

  /*
   * Black Friday (lib/black-friday.ts): while it is on, every visitor sees the
   * bar and BF30's prices, whatever they arrived with, and the signup applies
   * BF30. Decided here per request on the server's clock, so the bar and the
   * prices go by themselves when it ends. `?bf_now=` fakes the clock on
   * staging and locally, never on drive-247.com.
   */
  // feat-002: the running campaign comes from super admin (Promo codes →
  // Campaigns) through promo-code-lookup, not from this file. `?offer_now=`
  // (or the old `?bf_now=`) fakes the clock on staging and locally only.
  const host = (await headers()).get("host");
  const testNow = isProductionHost(host) ? null : parseOfferNow(params.offer_now ?? params.bf_now);
  // The campaign and its offer (lib/campaign-offer-server.ts, shared with /turo-alternative).
  const { campaign, offer: campaignOffer } = await fetchCampaignOffer(testNow);
  const blackFriday = !!campaign;
  const offer = campaign ? campaignOffer : ref ? await lookupPromoOffer(ref) : null;

  const [catalogue, testimonials, enterprise, operators, cardSkip] = await Promise.all([
    fetchSignupPlans(),
    fetchTestimonials(),
    fetchEnterpriseCard(),
    fetchOperatorMap(),
    // Go-live checks item 3: the pricing's trial line follows the "Skip for now" switch.
    fetchCardSkipEnabled(),
  ]);
  // `null` = every plan is switched off, so no pricing section at all.
  const plans = catalogue.length > 0 ? catalogue : null;
  // The hero's "N-day free trial": the shortest trial across the live plans, and only
  // when every plan has one, so the promise holds whichever plan a visitor picks.
  const trialDays =
    plans && plans.every((plan) => (plan.trialDays ?? 0) > 0)
      ? Math.min(...plans.map((plan) => plan.trialDays ?? 0))
      : 0;

  /*
   * v1 or v2 of the landing page — the super-admin switch on the Signup Plans
   * tab (`admin_settings.landing_version`), failing to v1. `?landing=v1|v2`
   * previews either one without flipping the switch for everyone.
   */
  const version =
    parseLandingPreview((await searchParams)?.landing) ?? (await fetchLandingVersion());

  // The ad's ?promo=BF30, kept in the code cookie like a /r/{code} link so it
  // survives the Google return and "email me a link".
  // A referral link opened during a campaign is still remembered: the
  // referrer gets the credit even though the discount is the campaign's.
  const rememberBf = campaign && ref && ref !== campaign.code ? <RememberReferralCode code={ref} /> : null;

  if (version === "v2") {
    return (
      <>
        {blackFriday && <BlackFridayBanner text={campaign!.bannerText} code={campaign!.code} />}
        {rememberBf}
        <LandingV2 plans={plans} offer={offer} />
      </>
    );
  }

  return (
    <LandingTheme>
      {/* Above the header, in the flow: it pushes the hero down and never covers it. */}
      {blackFriday && <BlackFridayBanner text={campaign!.bannerText} code={campaign!.code} />}
      {rememberBf}
      <Header overHero floatingTrial />
      <main id="main" className="min-h-[calc(100vh-4rem)]">
        {offer && !blackFriday && <ReferralBanner offer={offer} />}
        {/* Ghulam's order (2026-11-07). Keep it exactly as listed; change only on his word. */}
        {/* feat-048: while a campaign runs and "Skip for now" is on, the hero says how its discount is earned. */}
        <Hero trialDays={trialDays} percentOff={cardSkip ? campaignPercentOff(campaignOffer) : null} />
        {/* Your own: portal, booking site, domain, renter portal */}
        <OperationsDashboard />
        {/* ID verification, insurance, agreements, payments */}
        <RentalCards />
        {/* Calendar → Multi-chat → Insights: pinned, sliding sideways, the product only */}
        <ProductTrack>
          <TrackIntro />
          {/* Phones: the whole screen in one box, labels below (track-phone-stage.tsx), with the
              heading held above it (the intro before it is hidden on phones). */}
          <TrackPhoneStage
            panel="calendar"
            title="The booking calendar"
            heading={
              <>
                Every car, every booking, every return. <Accent>One&nbsp;calendar.</Accent>
              </>
            }
            sub="Your whole fleet on one timeline. See what goes out, what comes back and which days are still free, and never double-book a car."
            labels={["Click any booking to open it", "Out with a renter now", "Waiting on payment", "In service, hidden from your site"]}
          >
            <CalendarSection />
          </TrackPhoneStage>
          <TrackIntro
            lead={false}
            title={
              <>
                Every renter, every channel. <Accent>One&nbsp;conversation.</Accent>
              </>
            }
            sub="Chat, texts, email and calls with each renter in one thread. Pick the channel for every reply, and see the whole history in one place."
          />
          <TrackPhoneStage
            panel="messages"
            title="Messages"
            heading={
              <>
                Every renter, every channel. <Accent>One&nbsp;conversation.</Accent>
              </>
            }
            sub="Chat, texts, email and calls with each renter in one thread. Pick the channel for every reply, and see the whole history in one place."
            labels={["One message to many renters", "Every call recorded", "Trax sums up every call", "Pick the channel for each reply", "Trax drafts the reply", "Their booking, alongside"]}
          >
            <MultichatSection />
          </TrackPhoneStage>
          <TrackIntro
            lead={false}
            title={
              <>
                Every car, every dollar. <Accent>Know your&nbsp;numbers.</Accent>
              </>
            }
            sub="See which cars make you money, which ones cost you money, and where your next opportunity is."
            cta={<SectionCta align="left" />}
          />
          {/* Insights as the calendar and messages are on phones (boss, 2026-11-13: in the "screen
              view", end to end), without its "Insights" title (track-phone-stage.css). */}
          <TrackPhoneStage
            panel="insights"
            title="Insights"
            heading={
              <>
                Every car, every dollar. <Accent>Know your&nbsp;numbers.</Accent>
              </>
            }
            sub="See which cars make you money, which ones cost you money, and where your next opportunity is."
            labels={["Every payment, counted for you", "Spot the cars sitting idle", "See where renters go"]}
          >
            <InsightsGallery />
          </TrackPhoneStage>
        </ProductTrack>
        <TraxSection />
        {/* Your booking site, one section (Ghulam, 2026-11-10): name, template and colour, then the working demo */}
        {/* A screen that says the demo is next, the page line ending in an arrow that points down at it */}
        <DemoIntro />
        <YourSite signup={plans !== null} />
        {/* Mobile: the portals install like apps */}
        <PwaSection />
        {/* Trax as a desktop and phone widget, which comes with the installed app (coming soon) */}
        {/* TraxWidgetSection removed for now (Ghulam, 2026-11-10); the file stays. */}
        <IntegrationsSection />
        {/* Sales and marketing */}
        {/* MarketingSection removed for now (Ghulam, 2026-11-10); the file stays. */}
        {/* LeadsSection removed for now (Ghulam, 2026-11-10); the file stays. */}
        {/* EndToEndSection removed for now (Ghulam, 2026-11-10); the file stays. */}
        {/* The Turo story: five dark slides (the story, the cut, the difference, the way out, the first step).
            It replaces TuroSection, BeyondTuro and TuroSyncSection on the page (Ghulam, 2026-11-10); their files stay. */}
        <TuroStory />
        {/* Credibility: numbers, operator logos, testimonials, case studies */}
        <NumbersIntro />
        <NumbersSection />
        {operators.length > 0 && <OperatorMap initial={operators} />}
        <TestimonialsSection testimonials={testimonials} />
        <StoriesSection />
        {/* Getting started, one part of the page: the main heading, then the Launch cards (no heading) and Pricing, left-aligned */}
        <LaunchSection />
        {plans && <PricingSection plans={plans} offer={offer} enterprise={enterprise} detailed cardSkip={cardSkip} />}
        {/* Not sure yet? Book a demo */}
        <BookDemoSection />
        {/* The blog, for anyone who wants to read before deciding; the footer follows */}
        <BlogSection />
        {/* The line down the whole page, and Trax in the corner walking through it. Last, so
            the sections that draw their own part of the line have measured first. */}
        <LandingTour />
        {/* The same line on phones, where the desktop line's parts do not draw. */}
        <PhoneLine />
      </main>
      <Footer />
    </LandingTheme>
  );
}
