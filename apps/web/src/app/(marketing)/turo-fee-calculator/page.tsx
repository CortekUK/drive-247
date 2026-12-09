import { FEE_CALCULATOR_PUBLISHED } from "@/content/seo-pages";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Plus } from "lucide-react";

import { Footer } from "@/components/layout/footer";
import { Accent, SectionHeading } from "@/components/sections/section-heading";
import { JsonLd } from "@/components/shared/json-ld";
import { LandingTheme } from "@/components/shared/landing-theme";
import "@/components/turo-alternative/turo-alternative.css";
import { FeeCalculator } from "@/components/fee-calculator/fee-calculator";
import { FeeCalcSource } from "@/components/fee-calculator/fee-calc-source";
import { FeeCalcTrialButton } from "@/components/fee-calculator/fee-calc-trial-button";
import {
  CARD_RATE,
  TURO_PLANS,
  TURO_SOURCES,
  dollars,
  parseInputs,
  percent,
} from "@/components/fee-calculator/fee-math";
import "@/components/fee-calculator/fee-calculator.css";
import { SITE_URL } from "@/lib/constants";
import { fetchSignupPlans } from "@/lib/plans-server";

/**
 * /turo-fee-calculator: item 25 of the SEO list ("shareable, and the kind of page other sites link
 * to"). A free calculator for Turo hosts: cars, daily price, booked days and earnings plan in; trip
 * revenue, Turo's cut and what the host keeps out, per month and per year. The inputs live in the
 * address (?cars=5&price=65&days=18&plan=80), so a result can be shared as a link.
 *
 * The plan figures come from Turo's own help pages (components/fee-calculator/fee-math.ts,
 * TURO_SOURCES), checked 8 Dec 2026. Check them again before the page is indexed.
 *
 * The /turo-alternative rules apply here too:
 * - Turo is named in plain text only: no logo, colours, fonts or screenshots.
 * - Fees summarized as "up to 30%". Every example figure is labelled "Illustrative". No testimonials.
 * - US spelling. No badges, emojis or exclamation marks.
 * - No Drive247 price is written into the copy: the comparison reads the live plans.
 */

/** Draft until Neema reviews the page; then flip to false so `robots` says index. */
const DRAFT = !FEE_CALCULATOR_PUBLISHED; // flip FEE_CALCULATOR_PUBLISHED in content/seo-pages/index.ts

const PATH = "/turo-fee-calculator";
const PAGE_URL = `${SITE_URL}${PATH}`;

const TITLE = "Turo Fee Calculator: What Hosts Keep per Trip | Drive247";
const DESCRIPTION =
  "Work out what Turo takes from your trips. Enter your cars, daily price and booked days, pick your earnings plan, then share the result with one link.";

export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: DESCRIPTION,
  alternates: { canonical: PATH },
  robots: { index: !DRAFT, follow: true },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: PATH,
    siteName: "Drive247",
    type: "website",
    images: [{ url: "/og.png", width: 1200, height: 630, alt: "Drive247 — Direct Booking Platform" }],
  },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION, images: ["/og.png"] },
};

/** Under every button, as on /turo-alternative. */
const TRIAL_NOTE = "14-day free trial. No setup fee. No contract.";

const FAQ = [
  {
    q: "How much does Turo take from hosts?",
    a: "It depends on the earnings plan. On the three US plans offered since January 7, 2026, hosts keep 70%, 80% or 90% of the trip price, so Turo takes up to 30% per trip.",
  },
  {
    q: "What do Turo's fees pay for?",
    a: "Turo says the fees on your earnings receipt include the cost to run the Turo platform and the cost of your earnings plan. The plan reimburses eligible physical damage to your car above your damage responsibility, during the trip.",
  },
  {
    q: "Which Turo plan keeps the most?",
    a: "More earnings keeps 90% of the trip price, but your damage responsibility is $2,750 per claim. Balanced keeps 80% with $1,500, and More peace of mind keeps 70% with $250.",
  },
  {
    q: "Does the calculator include delivery, Extras and reimbursements?",
    a: "No. It works on the trip price only. Turo says US hosts earn their plan's share of delivery and Extras, and 100% of approved reimbursements such as fuel, tolls and tickets, and of approved cleaning fees.",
  },
  {
    q: "Why might my payout differ from the calculator?",
    a: "Discounts, delivery, Extras and reimbursements all change a real payout. In Austin, Dallas, Detroit, Las Vegas, Maui, Philadelphia, Phoenix, San Diego and Seattle, Turo also moves the host share up or down depending on how far ahead the guest books.",
  },
  {
    q: "How do I share my numbers?",
    a: "Press Copy link. The link carries your cars, daily price, booked days and plan, so it opens the calculator with the same numbers.",
  },
  {
    q: "What is Drive247?",
    a: "Drive247 gives car rental hosts their own booking site with 0% commission, for a monthly subscription. You can keep Turo running: Turo Sync puts your Turo trips in the same calendar. There is a 14-day free trial.",
  },
  { q: "Is Drive247 part of Turo?", a: "No. Drive247 is not affiliated with Turo." },
];

const faqLd = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: FAQ.map((item) => ({
    "@type": "Question",
    name: item.q,
    acceptedAnswer: { "@type": "Answer", text: item.a },
  })),
};

const appLd = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: "Turo Fee Calculator",
  url: PAGE_URL,
  description: DESCRIPTION,
  applicationCategory: "FinanceApplication",
  operatingSystem: "Any",
  browserRequirements: "Requires JavaScript.",
  isAccessibleForFree: true,
  offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
  publisher: { "@type": "Organization", name: "Drive247", url: SITE_URL },
};

const breadcrumbLd = {
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  itemListElement: [
    { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
    { "@type": "ListItem", position: 2, name: "Turo fee calculator", item: PAGE_URL },
  ],
};

function SourceLink({ href, children = "Source" }: { href: string; children?: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  );
}

export default async function TuroFeeCalculatorPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  // A shared link renders its own numbers on the server, so there is no flash of the defaults.
  const initial = parseInputs((await searchParams) ?? {});
  // The live Drive247 plans (price and fleet cap only) for the own-site comparison. Empty when a
  // super admin has switched pricing off; the calculator then leaves the subscription out.
  const catalogue = await fetchSignupPlans();
  const subscriptions = catalogue.map((plan) => ({ amountCents: plan.amountCents, maxVehicles: plan.maxVehicles }));

  return (
    <LandingTheme>
      <JsonLd data={appLd} />
      <JsonLd data={faqLd} />
      <JsonLd data={breadcrumbLd} />

      <main id="main">
        {/* 1. Intro and the calculator */}
        <section className="ta-hero" aria-labelledby="fc-title">
          <div className="ta-wrap ta-hero-copy">
            <h1 id="fc-title" className="ta-h1">
              Turo fee calculator: <Accent>see what you keep.</Accent>
            </h1>
            <p className="ta-sub">
              Enter your cars, your average daily price and how many days each car is booked a month. Pick your Turo
              earnings plan to see Turo&rsquo;s cut and what you keep, per month and per year. Then copy the link to
              share your numbers.
            </p>
          </div>

          <div className="ta-wrap ta-wrap-wide fc-calc-wrap">
            <FeeCalculator initial={initial} subscriptions={subscriptions} />
            <p className="ta-fine">
              Illustrative. Trip price only, before discounts, delivery, Extras and reimbursements. Turo fees: up to
              30% per trip. Plan figures from Turo&rsquo;s help pages for US hosts, checked December 2026. Own-site
              figures estimate card processing at {percent(CARD_RATE)} (Stripe&rsquo;s standard US card rate is 2.9% +
              30¢ per payment) and use the Drive247 plan for your fleet size at its standard monthly price.
            </p>
          </div>
        </section>

        {/* 2. How Turo's fees work, every figure with its source */}
        <section className="ta-sec" aria-labelledby="fc-how">
          <div className="ta-wrap">
            <SectionHeading
              id="fc-how"
              title={
                <>
                  How Turo&rsquo;s <Accent>fees</Accent> work
                </>
              }
              sub="Turo keeps a share of every trip price, set by the earnings plan you choose. Since January 7, 2026, US hosts choose from three plans. Turo fees: up to 30% per trip."
            />
            <ul className="fc-plans">
              {TURO_PLANS.map((plan) => (
                <li key={plan.id} className="fc-plan">
                  <h3>{plan.name}</h3>
                  <dl>
                    <div>
                      <dt>You keep</dt>
                      <dd>{percent(plan.hostShare)} of the trip price</dd>
                    </div>
                    <div>
                      <dt>Turo&rsquo;s share</dt>
                      <dd>{percent(1 - plan.hostShare)}</dd>
                    </div>
                    <div>
                      <dt>Damage responsibility</dt>
                      <dd>{dollars(plan.damageResponsibility * 100)} per claim</dd>
                    </div>
                  </dl>
                </li>
              ))}
            </ul>
            <p className="ta-fine fc-sources">
              <SourceLink href={TURO_SOURCES.plansInBrief}>Source: Turo, earnings plans for US hosts</SourceLink>
            </p>

            <ul className="fc-points">
              <li>
                <b>What the fee covers.</b> Turo says the fees on your earnings receipt include the cost to run the
                Turo platform and the cost of your earnings plan. <SourceLink href={TURO_SOURCES.hostShare} />
              </li>
              <li>
                <b>The trade-off.</b> A bigger share for you comes with a bigger damage responsibility. The plan
                reimburses eligible physical damage above that amount, during the trip only, not while you deliver the
                car. <SourceLink href={TURO_SOURCES.plansInDetail} />
              </li>
              <li>
                <b>Outside the trip price.</b> US hosts earn their plan&rsquo;s share of delivery and Extras, and
                100% of approved reimbursements (fuel, charging, tolls, tickets) and of approved cleaning fees.{" "}
                <SourceLink href={TURO_SOURCES.hostShare} />
              </li>
              <li>
                <b>Nine cities work differently.</b> In Austin, Dallas, Detroit, Las Vegas, Maui, Philadelphia,
                Phoenix, San Diego and Seattle, the host share moves with how far ahead the guest books: from 65% to
                100%, depending on the plan. This calculator&rsquo;s numbers do not cover those nine cities.{" "}
                <SourceLink href={TURO_SOURCES.hostShare} />
              </li>
              <li>
                <b>Older plans.</b> Trips booked before January 7, 2026 used Turo&rsquo;s five older protection
                plans. <SourceLink href={TURO_SOURCES.olderPlans} />
              </li>
            </ul>
          </div>
        </section>

        {/* 3. Keeping 100%: what the own-site panel in the calculator works out */}
        <section className="ta-sec" aria-labelledby="fc-own">
          <div className="ta-wrap">
            <SectionHeading
              id="fc-own"
              title={
                <>
                  What changes when you keep <Accent>100% of the trip price</Accent>
                </>
              }
              sub="On your own booking site there is no share to give up. You pay card processing and your monthly subscription, and the rest is yours. The indigo panel in the calculator works out the yearly difference for your numbers."
            />
            <ul className="fc-points">
              <li>
                <b>0% commission.</b> Drive247 takes nothing from your bookings. Payments go to your own Stripe
                account.
              </li>
              <li>
                <b>One monthly subscription.</b> Sized to your fleet, the same however many trips you run.
              </li>
              <li>
                <b>Keep Turo running.</b> Turo Sync puts your Turo trips in the same calendar as your direct bookings,
                so you can move repeat renters over at your own pace.
              </li>
            </ul>
            <p className="ta-fine">
              Illustrative. Running your own site also means arranging your own insurance and damage cover, which
              Turo&rsquo;s plans include. Turo fees: up to 30% per trip.
            </p>
            <FeeCalcTrialButton />
            <p className="ta-note">{TRIAL_NOTE}</p>
          </div>
        </section>

        {/* 4. FAQ */}
        <section className="ta-sec ta-faq-sec" aria-labelledby="fc-faq">
          <div className="ta-wrap">
            <SectionHeading id="fc-faq" title="FAQ" />
            <div className="ta-faq">
              {FAQ.map((item, i) => (
                <details key={item.q} className="ta-faq-item" open={i === 0}>
                  <summary>
                    {item.q}
                    <span className="ta-faq-icon" aria-hidden>
                      <Plus strokeWidth={2.2} />
                    </span>
                  </summary>
                  <p>{item.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* 5. The closing strip, edge to edge, with its fee fine print on the same strip */}
        <section className="ta-strip" aria-labelledby="fc-strip">
          <div className="ta-wrap ta-wrap-wide ta-strip-in">
            <div className="ta-strip-copy">
              <h2 id="fc-strip">
                Turo takes up to 30% of every trip. <span>Drive247 takes 0%.</span>
              </h2>
              <p>Your own booking site, your renters, payments to your own Stripe.</p>
              <p className="ta-strip-fine">Turo fees: up to 30% per trip.</p>
            </div>
            <div className="ta-strip-cta">
              <FeeCalcTrialButton />
              <p className="ta-note">{TRIAL_NOTE}</p>
            </div>
          </div>
        </section>
      </main>

      <Footer note="Drive247 is not affiliated with Turo." />
      <FeeCalcSource />
    </LandingTheme>
  );
}
