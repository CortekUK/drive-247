import type { Metadata } from "next";
import { connection } from "next/server";
import { headers } from "next/headers";
import { ArrowUpRight, Check, Plus, X } from "lucide-react";

import { Footer } from "@/components/layout/footer";
import { Accent, SectionHeading } from "@/components/sections/section-heading";
import { JsonLd } from "@/components/shared/json-ld";
import { LandingTheme } from "@/components/shared/landing-theme";
import { CarryAdParams } from "@/components/turo-alternative/carry-ad-params";
import { TrialButton } from "@/components/turo-alternative/trial-button";
import { TURO_ALT_SIGNUP_HREF } from "@/components/turo-alternative/signup-href";
import { TuroPricing } from "@/components/turo-alternative/turo-pricing";
import { fleetMath, usd } from "@/components/turo-alternative/fleet-math";
import { KeptColumns } from "@/components/turo-alternative/kept-columns";
import { FeatureArt, type FeatureArtName } from "@/components/turo-alternative/feature-art";
import { HowArt, type HowArtName } from "@/components/turo-alternative/how-art";
import { ChromeLogo } from "@/components/turo-alternative/chrome-logo";
import "@/components/turo-alternative/turo-alternative.css";
import { isProductionHost, parseOfferNow } from "@/lib/campaign";
import { fetchCampaignOffer } from "@/lib/campaign-offer-server";
import { fetchCardSkipEnabled } from "@/lib/card-skip";
import { fetchEnterpriseCard } from "@/lib/enterprise-card-server";
import { fetchSignupPlans } from "@/lib/plans-server";
import { SIGNUP_PLANS } from "@/lib/plans";

/**
 * /turo-alternative — Neema's brief, 7 Dec 2026.
 *
 * One page that turns a US Turo host looking for a way out into a Drive247 free trial: the landing
 * page of the "Turo alternative" ad group in the first Google Search campaign, and the organic page
 * for those searches. One goal, starting a trial: no demo link, no strategy call and no other way
 * off the page above the footer.
 *
 * Rules from the brief, kept here so nobody breaks them later:
 * - Turo is named in plain text only: no logo, colours, fonts or screenshots of its app.
 * - Fees are always "up to 30%", with "Turo fees: up to 30% per trip" on the same screen.
 * - Every example figure is labelled "Illustrative". No testimonials, no customer numbers.
 * - Product screens are the Northwind demo account only. No car photos.
 * - US spelling and dates. No badges, emojis or exclamation marks.
 * - "No card needed" is NOT added under the buttons until Neema confirms it (her open question).
 *
 * The copy below is the brief's, word for word.
 */

const TITLE = "Turo Alternative for Hosts: Your Own Booking Site, 0% Commission | Drive247";
const DESCRIPTION =
  "Keep more of every trip. Your own branded booking site, payments to your own Stripe, Turo trips synced to one calendar. Try Drive247 free for 14 days.";

export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: DESCRIPTION,
  alternates: { canonical: "/turo-alternative" },
  robots: { index: true, follow: true },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: "/turo-alternative",
    siteName: "Drive247",
    type: "website",
    images: [{ url: "/og.png", width: 1200, height: 630, alt: "Drive247 — Direct Booking Platform" }],
  },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION, images: ["/og.png"] },
};

/** Under every button. "No card needed" waits for Neema's word (see above). */
const TRIAL_NOTE = "14-day free trial. No setup fee. No contract.";

/** The Turo help page the quality-rule figures come from. Check the figures on launch day. */
const TURO_QUALITY_STANDARDS_URL = "https://help.turo.com/en_us/quality-standards-SJ10p9JEJl";

/** The staircase: how a host moves from Turo to their own site, one step at a time. */
const STAIRS = [
  { title: "Keep Turo running", body: "Turo trips sync to your Drive247 calendar." },
  { title: "Open your own site", body: "Your brand, your prices, paid to your own Stripe." },
  { title: "Invite repeat renters", body: "Send your link. They book direct, with 0% commission." },
  { title: "Grow direct at your pace", body: "Keep Turo for as long as it helps." },
];

/**
 * Turo and Drive247, point by point. Only what is true and in the brief: Turo named in plain text,
 * fees always "up to 30%" with the fine print in the same card, the quality-rule figures with
 * their source. Nothing here claims Turo lacks a tool it has.
 */
const COMPARISON: {
  topic: string;
  turo: { title: string; body: string; source?: string; fine?: string };
  us: { title: string; body: string };
}[] = [
  {
    topic: "Fees",
    turo: {
      title: "Up to 30% of every trip",
      body: "Taken again every time the same renter comes back.",
      fine: "Turo fees: up to 30% per trip.",
    },
    us: { title: "0% commission", body: "One monthly subscription, however many trips you run." },
  },
  {
    topic: "Your renters",
    turo: {
      title: "The renter sits with the platform",
      body: "On a marketplace the renter relationship belongs to the marketplace.",
    },
    us: {
      title: "The renter is yours",
      body: "The booking, the contact details and the repeat business are yours.",
    },
  },
  {
    topic: "Your brand",
    turo: {
      title: "Your car next to every other host's",
      body: "Renters compare you with every other car in the same search.",
    },
    us: { title: "Your own booking site", body: "Your brand, on your own domain, with only your cars." },
  },
  {
    topic: "Payments",
    turo: { title: "Renters pay Turo", body: "The money comes to you through the platform." },
    us: { title: "Paid straight to your Stripe", body: "Payments and deposits go to your own account." },
  },
  {
    topic: "The rules",
    turo: {
      title: "Rules you don\u2019t control",
      body: "From Jan 4, 2027 hosts need a 67.5% five-star rate, rising to 70% by Apr 26. Miss it and Turo says accounts can be removed.",
      source: TURO_QUALITY_STANDARDS_URL,
    },
    us: { title: "Your rules", body: "You set your own prices, deposits and rental terms." },
  },
];

/** What you get: a drawing and one short line each. */
const WHAT_YOU_GET: { art: FeatureArtName; text: string }[] = [
  { art: "site", text: "Your own booking site" },
  { art: "payouts", text: "Paid to your own Stripe" },
  { art: "esign", text: "E-signed agreements" },
  { art: "id", text: "License and selfie check" },
  { art: "insurance", text: "Insurance through Bonzah" },
  { art: "lockbox", text: "Lockbox handover" },
  { art: "calendar", text: "One calendar with Turo" },
  { art: "messages", text: "Chat, SMS and email" },
  { art: "insights", text: "Insights for every car" },
  { art: "trax", text: "Trax, your AI assistant" },
];

/** Turo Sync on the Chrome Web Store (published 2 Oct 2026; the portal links the same listing). */
const TURO_SYNC_CHROME_URL =
  "https://chromewebstore.google.com/detail/drive247-turo-bridge-poc/fookpplgkejjomgledninkhedjpajkci";

const STEPS: { art: HowArtName; title: string; body: string; chrome?: boolean }[] = [
  { art: "trial", title: "Start your free trial.", body: "Name your site and add your cars." },
  {
    art: "sync",
    title: "Add Turo Sync to Chrome.",
    body: "Install the extension for Google Chrome, sign in with your Drive247 login and press Sync. Your Turo trips land in your calendar.",
    chrome: true,
  },
  {
    art: "link",
    title: "Send your next renter your link.",
    body: "They book on your own site. Every new account also gets an onboarding call with our team.",
  },
];

/** The brief's four questions, and six more answered from the brief's own facts. */
const FAQ = [
  { q: "Do I have to stop using Turo?", a: "No. Turo Sync keeps Turo trips in the same calendar, so you can run both." },
  {
    q: "How does Turo Sync work?",
    a: "Turo Sync is an extension for Google Chrome. Sign in with your Drive247 login and press Sync, and your Turo trips appear in your Drive247 calendar next to your direct bookings, so a car is never booked twice.",
  },
  { q: "Do renters pay me directly?", a: "Yes. Payments and deposits go to your own Stripe account. Drive247 takes 0% commission." },
  {
    q: "What does Drive247 cost?",
    a: "A flat monthly plan sized to your fleet, shown above, with 0% commission on your bookings. Card processing is charged by Stripe at its standard rate.",
  },
  { q: "Is there a free trial?", a: "Yes. You get a 14-day free trial, with no setup fee and no contract." },
  { q: "Can I use my own domain?", a: "Yes. Your booking site carries your brand and runs on your own domain." },
  { q: "How are renters checked?", a: "Trax checks each renter's license against a selfie, and the rental agreement is e-signed before pickup." },
  { q: "What about insurance?", a: "You can offer renters on-trip insurance through Bonzah inside Drive247." },
  { q: "Will someone help me set up?", a: "Yes. Every new account gets an onboarding call with our team." },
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

export default async function TuroAlternativePage({
  searchParams,
}: {
  searchParams: Promise<{ offer_now?: string; bf_now?: string }>;
}) {
  // Per request, like the landing page: the New Year offer must go by itself at 11:59pm ET on Dec 31.
  await connection();
  const params = (await searchParams) ?? {};
  const host = (await headers()).get("host");
  const testNow = isProductionHost(host) ? null : parseOfferNow(params.offer_now ?? params.bf_now);

  const [{ offer }, catalogue, enterprise, cardSkip] = await Promise.all([
    fetchCampaignOffer(testNow),
    fetchSignupPlans(),
    fetchEnterpriseCard(),
    fetchCardSkipEnabled(),
  ]);
  // The fee maths' month, priced with the live plans (components/turo-alternative/fleet-math.ts).
  const math = fleetMath(catalogue.length > 0 ? catalogue : SIGNUP_PLANS);

  return (
    <LandingTheme>
      <JsonLd data={faqLd} />

      <main id="main">
        {/* 1. Hero (Ghulam, 8 Dec): the first view is the heading and a short description, from the top,
            then Turo and Drive247 side by side as one full-width table, the Drive247 column in solid
            indigo. The button sits under the description (Ghulam, 8 Dec). On a phone every row is its own card. */}
        <section className="ta-hero" aria-labelledby="ta-title">
          <div className="ta-wrap ta-hero-copy">
            <h1 id="ta-title" className="ta-h1">
              The Turo alternative for hosts who want <Accent>their own business.</Accent>
            </h1>
            <p className="ta-sub">
              Your own booking site. Your own renters. Payments straight to your Stripe, with 0% commission. Keep
              Turo running while you switch.
            </p>
            <TrialButton />
            <p className="ta-note">{TRIAL_NOTE}</p>
          </div>

          <div className="ta-wrap ta-wrap-wide">
            <div className="ta-vs" role="table" aria-label="Turo and Drive247, side by side">
              <div className="ta-vs-head" role="row">
                <span role="columnheader" className="is-topic">
                  <span className="sr-only">What</span>
                </span>
                <span role="columnheader" className="is-turo">
                  On Turo
                </span>
                <span role="columnheader" className="is-us">
                  On Drive247
                </span>
              </div>
              {COMPARISON.map((row) => (
                <div key={row.topic} className="ta-vs-row" role="row">
                  <div role="rowheader" className="ta-vs-topic">
                    {row.topic}
                  </div>
                  <div role="cell" className="ta-vs-cell is-turo">
                    <span className="ta-vs-mark" aria-hidden>
                      <X strokeWidth={2.4} />
                    </span>
                    <div>
                      <p className="ta-vs-label" aria-hidden>
                        On Turo
                      </p>
                      <p className="ta-vs-title">{row.turo.title}</p>
                      <p className="ta-vs-body">
                        {row.turo.body}
                        {row.turo.source && (
                          <>
                            {" "}
                            <a href={row.turo.source} target="_blank" rel="noopener noreferrer">
                              Source
                            </a>
                          </>
                        )}
                      </p>
                      {row.turo.fine && <p className="ta-vs-fine">{row.turo.fine}</p>}
                    </div>
                  </div>
                  <div role="cell" className="ta-vs-cell is-us">
                    <span className="ta-vs-mark" aria-hidden>
                      <Check strokeWidth={2.8} />
                    </span>
                    <div>
                      <p className="ta-vs-label" aria-hidden>
                        On Drive247
                      </p>
                      <p className="ta-vs-title">{row.us.title}</p>
                      <p className="ta-vs-body">{row.us.body}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 2. The fee maths (Ghulam, 8 Dec: the proper profit math). Five cars for one month with every
            cost on both sides: the marketplace fee, card processing and the Drive247 plan, whose price
            comes from the live plans (fleet-math.ts). Labelled illustrative, fine print beside it. */}
        <section className="ta-sec ta-fees" aria-labelledby="ta-fees">
          <div className="ta-wrap ta-wrap-wide">
            <SectionHeading
              id="ta-fees"
              titleClassName="ta-fees-title"
              subClassName="ta-fees-sub"
              title={
                <>
                  <Accent>Up to 30%</Accent> of every trip goes to the marketplace.
                </>
              }
              sub={`${math.cars} cars, each rented ${math.days} days a month at ${usd(math.rate)} a day. Every cost counted on both sides.`}
            />

            {/* One card, one screen (Ghulam, 8 Dec): the year's difference and the monthly math on the
                left, the two columns on the right. Stacks on a phone. */}
            <div className="ta-profit">
              <div className="ta-profit-text">
                <p className="ta-profit-title">Money you keep in a year</p>
                <p className="ta-profit-num">+{usd(math.moreAYear)}</p>
                <p className="ta-profit-cap">more a year with Drive247. That&rsquo;s another car.</p>
                <dl className="ta-month">
                  <div className="is-mk">
                    <dt>On a marketplace, each month</dt>
                    <dd>
                      <span>
                        {usd(math.bookings)} {usd(-math.marketplaceFee)} fee
                      </span>
                      <b>{usd(math.marketplaceKeeps)}</b>
                    </dd>
                  </div>
                  <div className="is-us">
                    <dt>With Drive247, each month</dt>
                    <dd>
                      <span>
                        {usd(math.bookings)} {usd(-math.card)} card {usd(-math.plan)} plan
                      </span>
                      <b>{usd(math.ownKeeps)}</b>
                    </dd>
                  </div>
                </dl>
              </div>
              <KeptColumns
                bookings={math.bookings * 12}
                marketplaceKeeps={math.marketplaceKeeps * 12}
                marketplaceFee={math.marketplaceFee * 12}
                ownKeeps={math.ownKeeps * 12}
                ownCosts={(math.card + math.plan) * 12}
              />
            </div>
            <p className="ta-fine">
              Illustrative: {math.cars} cars, each rented {math.days} days a month at {usd(math.rate)} a day. Turo fees:
              up to 30% per trip. Card processing estimated at 3% (Stripe&rsquo;s standard US card rate is 2.9% + 30¢
              per payment). Drive247 plan at its standard monthly price.
            </p>
          </div>
        </section>

        {/* 3. Keep Turo running */}
        <section className="ta-sec" aria-labelledby="ta-keep">
          <div className="ta-wrap">
            <SectionHeading
              id="ta-keep"
              title={
                <>
                  You don&rsquo;t have to leave Turo <Accent>on day one.</Accent>
                </>
              }
              sub="Run Turo and your own site side by side, and move your renters over one step at a time. Turo Sync keeps both in one calendar, so a car is never booked twice."
            />
            <ol className="ta-stairs">
              {STAIRS.map((stair, i) => (
                <li key={stair.title} className="ta-stair">
                  <div className="ta-stair-text">
                    <h3>{stair.title}</h3>
                    <p>{stair.body}</p>
                  </div>
                  <span className="ta-stair-block" aria-hidden>
                    {i + 1}
                  </span>
                </li>
              ))}
            </ol>
            <p className="ta-fine">Turo Sync is a Chrome extension.</p>
          </div>
        </section>

        {/* 5. What you get */}
        <section className="ta-sec ta-get-sec" aria-labelledby="ta-get">
          <div className="ta-wrap">
            <SectionHeading
              id="ta-get"
              title={
                <>
                  What <Accent>you get</Accent>
                </>
              }
              sub="Everything you need to run trips on your own site, from the first booking to the key handover. One login, one calendar, and the money goes straight to you."
            />
            <ul className="ta-gets">
              {WHAT_YOU_GET.map(({ art, text }) => (
                <li key={text} className="ta-get">
                  <div className="ta-get-art">
                    <FeatureArt name={art} />
                  </div>
                  <p>{text}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* 6. How switching works */}
        <section className="ta-sec ta-how-sec" aria-labelledby="ta-how">
          <div className="ta-wrap">
            <SectionHeading
              id="ta-how"
              title={
                <>
                  How <Accent>switching</Accent> works
                </>
              }
            />
            <ol className="ta-how">
              {STEPS.map((step, i) => (
                <li key={step.title} className="ta-how-card">
                  <div className="ta-how-art">
                    <span className="ta-how-num" aria-hidden>
                      {i + 1}
                    </span>
                    <HowArt name={step.art} />
                  </div>
                  <div className="ta-how-body">
                    <h3>{step.title}</h3>
                    <p>{step.body}</p>
                    {step.chrome && (
                      <a className="ta-chrome" href={TURO_SYNC_CHROME_URL} target="_blank" rel="noopener noreferrer">
                        <ChromeLogo className="ta-chrome-logo" />
                        Get it on the Chrome Web Store
                        <ArrowUpRight aria-hidden className="ta-chrome-go" />
                      </a>
                    )}
                  </div>
                </li>
              ))}
            </ol>
            <TrialButton />
          </div>
        </section>

        {/* 7. Pricing: the landing page's plan cards, from the same live catalogue and offer */}
        <div className="ta-pricing-head bg-muted/50">
          <div className="ta-wrap">
            <SectionHeading
              title={
                <>
                  Simple pricing, <Accent>sized to your fleet</Accent>
                </>
              }
            />
          </div>
        </div>
        <TuroPricing plans={catalogue} offer={offer} enterprise={enterprise} cardSkip={cardSkip} />

        {/* 8. FAQ */}
        <section className="ta-sec ta-faq-sec" aria-labelledby="ta-faq">
          <div className="ta-wrap">
            <SectionHeading id="ta-faq" title="FAQ" />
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

        {/* 9. The closing strip, edge to edge (Ghulam, 8 Dec). The fee figure keeps its fine print beside it. */}
        <section className="ta-strip" aria-labelledby="ta-strip">
          <div className="ta-wrap ta-wrap-wide ta-strip-in">
            <div className="ta-strip-copy">
              <h2 id="ta-strip">
                Turo takes up to 30% of every trip. <span>Drive247 takes 0%.</span>
              </h2>
              <p>Your cars. Your site. Your renters.</p>
              <p className="ta-strip-fine">Turo fees: up to 30% per trip.</p>
            </div>
            <div className="ta-strip-cta">
              <TrialButton />
              <p className="ta-note">{TRIAL_NOTE}</p>
            </div>
          </div>
        </section>
      </main>

      <Footer note="Drive247 is not affiliated with Turo." trialHref={TURO_ALT_SIGNUP_HREF} />
      <CarryAdParams />
    </LandingTheme>
  );
}
