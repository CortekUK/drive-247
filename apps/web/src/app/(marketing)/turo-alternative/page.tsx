import type { Metadata } from "next";
import Image from "next/image";
import { connection } from "next/server";
import { headers } from "next/headers";

import { Footer } from "@/components/layout/footer";
import { JsonLd } from "@/components/shared/json-ld";
import { LandingTheme } from "@/components/shared/landing-theme";
import { turoAltHref } from "@/components/turo-alternative/signup-href";
import { Ta5CalcProvider } from "@/components/turo-alternative/ta5-calc-state";
import { Ta5Calculator } from "@/components/turo-alternative/ta5-calculator";
import { Ta5Effects } from "@/components/turo-alternative/ta5-effects";
import { Ta5Pricing } from "@/components/turo-alternative/ta5-pricing";
import "@/components/turo-alternative/turo-alternative-v5.css";
import { campaignCardSmallPrint, isProductionHost, parseOfferNow } from "@/lib/campaign";
import { fetchCampaignOffer } from "@/lib/campaign-offer-server";
import { campaignPercentOff, fetchCardSkipEnabled, noCardOfferLine } from "@/lib/card-skip";
import { fetchEnterpriseCard } from "@/lib/enterprise-card-server";
import { fetchSignupPlans } from "@/lib/plans-server";
import { SIGNUP_PLANS } from "@/lib/plans";

/**
 * /turo-alternative, v5: Neema's page, handed over as one HTML file on 11 Dec 2026 and built here
 * word for word. The handover's notes, and how each is kept:
 *
 *  1. Manrope is the site's own (LandingTheme), not the CDN copy.
 *  2. The announcement bar is the running campaign's (super admin, Promo codes → Campaigns), so it
 *     goes by itself when the offer ends; the footer is the site's Footer. The header stays the
 *     handover's: the logo and two buttons over the hero.
 *  3. The logo is the site's white logo (/logo-dark.png).
 *  4. The Google tag is site-wide (app/layout.tsx).
 *  5. Every signup link carries data-cta and `src=turo-alt-<position>`; Ta5Effects adds the ad's
 *     utm_*, gclid, gbraid, wbraid and fbclid.
 *  6. Turo Sync links to the current Chrome Web Store listing.
 *  7. Turo is plain text only: no logo, colours or screenshots.
 *  8. Nothing asks hosts to move Turo guests off Turo.
 *  9. Product visuals: real screens of the Northwind demo account (Ghulam, 11 Dec: "real mockups
 *     from Northwind"), the portal's booking calendar and the live booking site, in
 *     public/turo-alternative/.
 * 10. The hero background is the main site's build; the hero comparison plays once on load; all
 *     motion stops under prefers-reduced-motion (turo-alternative-v5.css, Ta5Effects).
 * 11. The calculator sends "turo_alt_calculator_used" to PostHog once per visit.
 * 12. Share image: public/og/turo-alternative.png (1200x630, Neema's image, 11 Dec 2026).
 *
 * Prices, plan names and the offer are the live ones (the same the landing page shows), never
 * typed here. "No card needed" shows only while card skip is on (lib/card-skip.ts); while a
 * campaign runs it reads "No card needed to start. Add one during your trial to get 20% off."
 */

const TITLE = "Turo Alternative for Hosts: Your Own Booking Site, 0% Commission | Drive247";
const DESCRIPTION =
  "The Turo alternative for car rental hosts. Your own booking site, your own renters, payments straight to your Stripe with 0% commission. Keep Turo running while you switch. 14-day free trial.";
const SHARE_TITLE = "Same cars. Same trips. Keep what you earn.";
const SHARE_DESCRIPTION =
  "Your own booking site, your own renters, payments straight to your Stripe with 0% commission.";
const SHARE_IMAGE = { url: "/og/turo-alternative.png", width: 1200, height: 630, alt: "Drive247: Same cars. Same trips. Keep what you earn." };

export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: DESCRIPTION,
  alternates: { canonical: "/turo-alternative" },
  robots: { index: true, follow: true },
  openGraph: {
    type: "website",
    url: "/turo-alternative",
    siteName: "Drive247",
    title: SHARE_TITLE,
    description: SHARE_DESCRIPTION,
    images: [SHARE_IMAGE],
  },
  twitter: { card: "summary_large_image", title: SHARE_TITLE, description: SHARE_DESCRIPTION, images: [SHARE_IMAGE.url] },
};

/** The Turo help page the quality-rule figures come from. */
const TURO_QUALITY_STANDARDS_URL = "https://help.turo.com/en_us/quality-standards-SJ10p9JEJl";
/** Turo Sync on the Chrome Web Store (handover note 6: rename the listing to "Drive247 Turo Sync"). */
const TURO_SYNC_CHROME_URL = "https://chromewebstore.google.com/detail/fookpplgkejjomgledninkhedjpajkci";

const COMPARISON: {
  topic: string;
  turo: { title: string; body: string; fine?: string; source?: string };
  us: { title: string; body: string; fine?: string };
}[] = [
  {
    topic: "Fees",
    turo: { title: "Up to 30% of every trip", body: "Taken again every time the same renter comes back.", fine: "Turo fees: up to 30% per trip." },
    us: { title: "0% commission", body: "One monthly plan, however many trips you run.", fine: "Card processing by Stripe at its standard rate." },
  },
  {
    topic: "Renters",
    turo: { title: "The renter belongs to the platform", body: "On a marketplace, the renter relationship sits with the platform." },
    us: { title: "The renter is yours", body: "The booking, the contact details and the repeat business stay with you." },
  },
  {
    topic: "Brand",
    turo: { title: "Your car next to everyone else’s", body: "Renters compare you with every other car in the same search." },
    us: { title: "Your own booking site", body: "Your brand, on your own domain, with only your cars." },
  },
  {
    topic: "Payments",
    turo: { title: "Renters pay Turo", body: "The money reaches you through the platform." },
    us: { title: "Paid straight to your Stripe", body: "Payments and deposits go to your own account." },
  },
  {
    topic: "Rules",
    turo: {
      title: "Rules you don’t set",
      body: "From Jan 4, 2027 hosts need a 67.5% five-star rate, rising to 70% by Apr 26, 2027. Miss it and Turo says accounts can be removed.",
      source: TURO_QUALITY_STANDARDS_URL,
    },
    us: { title: "Your own terms", body: "You set your prices, deposits and rental terms." },
  },
];

/** What every plan includes, in three groups (the plan cards' own lines, pricing-breakdown.tsx). */
const INCLUDED: { group: string; items: { text: string; note?: string }[] }[] = [
  {
    group: "Your site",
    items: [
      { text: "Booking site on your own domain" },
      { text: "Payments to your own Stripe, 0% commission" },
      { text: "Renter portal and records" },
    ],
  },
  {
    group: "Your trips",
    items: [{ text: "Rentals, fleet and calendar" }, { text: "ID checks and e-sign" }, { text: "Texts to renters", note: "Add-on" }],
  },
  {
    group: "Your business",
    items: [{ text: "Insights, finances and Trax" }, { text: "Unlimited staff logins" }, { text: "Unlimited bookings" }],
  },
];

/** The previous page's questions (Neema's brief, 7 Dec), which the handover keeps true. */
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
  mainEntity: FAQ.map((item) => ({ "@type": "Question", name: item.q, acceptedAnswer: { "@type": "Answer", text: item.a } })),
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

  const [{ campaign, offer }, live, enterprise, cardSkip] = await Promise.all([
    fetchCampaignOffer(testNow),
    fetchSignupPlans(),
    fetchEnterpriseCard(),
    fetchCardSkipEnabled(),
  ]);
  const plans = live.length > 0 ? live : SIGNUP_PLANS;
  // feat-048: while a campaign runs, "No card needed" carries on with how its discount is earned:
  // "No card needed to start. Add one during your trial to get 20% off." (lib/card-skip.ts).
  const offerLine = noCardOfferLine(cardSkip, campaignPercentOff(offer));
  const noCard = offerLine ? ` ${offerLine}` : cardSkip ? " No card needed." : "";
  // "New Year offer: 20% off your first 3 months." + "Ends 31 Dec": the last sentence stays on one
  // line with the arrow, so a phone never leaves "Dec →" alone (as the landing page's bar does).
  const bannerWords = campaign?.bannerText.trim().replace(/[.\s]+$/, "") ?? "";
  const bannerCut = bannerWords.lastIndexOf(". ");
  const bannerLead = bannerCut === -1 ? "" : bannerWords.slice(0, bannerCut + 1);
  const bannerTail = bannerCut === -1 ? bannerWords : bannerWords.slice(bannerCut + 2);

  return (
    <LandingTheme>
      <JsonLd data={faqLd} />
      <div className="ta5">
        <a className="skip" href="#content">
          Skip to content
        </a>

        {campaign && bannerTail && (
          <div className="announce">
            <a data-cta="announce" href={turoAltHref("announce")}>
              {bannerLead && `${bannerLead} `}
              <span style={{ whiteSpace: "nowrap" }}>{bannerTail} →</span>
            </a>
          </div>
        )}

        <Ta5CalcProvider>
          <main id="main">
            <div className="top">
              <div className="chev" aria-hidden="true" />
              <header className="hdr">
                <div className="wrap">
                  <a href="/" aria-label="Drive247 home">
                    <Image src="/logo-dark.png" alt="Drive247" width={855} height={195} priority />
                  </a>
                  <nav aria-label="Main">
                    <a className="btn line" href="/strategy-call">
                      Book a demo
                    </a>
                    <a className="btn white" data-cta="header" href={turoAltHref("header")}>
                      Start free trial
                    </a>
                  </nav>
                </div>
              </header>

              <div className="hero" id="content" tabIndex={-1}>
                <div className="wrap">
                  <h1>
                    Same cars. Same trips. <span>Keep what you earn.</span>
                  </h1>
                  <p className="sub">
                    <span className="s">The Turo alternative for hosts.</span> Your own booking site, paid straight to your
                    Stripe, with 0% commission.
                  </p>
                  <div className="ctas">
                    <a className="btn white" data-cta="hero" href={turoAltHref("hero")}>
                      Start your free trial
                    </a>
                    <a className="btn line" href="#calculator">
                      Work out what you&rsquo;d keep
                    </a>
                  </div>
                  <p className="terms">14-day free trial.{noCard} Keep Turo running while you switch.</p>

                  <figure
                    className="trip"
                    id="trip"
                    aria-label="Illustration: what you keep from the same trip on Turo and on your own Drive247 site"
                  >
                    <div className="trip-head">
                      <p>
                        <b>One trip, two ways</b>Illustrative: 4 days at $300 a day
                      </p>
                      <p className="total">
                        The renter pays<b className="num">$1,200</b>
                      </p>
                    </div>
                    <div className="row">
                      <div className="who">
                        On Turo<small>Marketplace fee</small>
                      </div>
                      <div className="barwrap">
                        <div className="bar">
                          <i className="keep" data-w="70" />
                          <i className="cut" data-w="30" />
                        </div>
                        <div className="note">
                          <span>You keep 70%</span>
                          <span className="neg num">up to −$360</span>
                        </div>
                      </div>
                      <div className="kept">
                        <b className="num" data-from="1200" data-to="840">
                          $840
                        </b>
                        <small>you keep</small>
                      </div>
                    </div>
                    <div className="row us">
                      <div className="who">
                        On your own site<small>Drive247, 0% commission</small>
                      </div>
                      <div className="barwrap">
                        <div className="bar">
                          <i className="keep" data-w="97" />
                          <i className="cut" data-w="3" />
                        </div>
                        <div className="note">
                          <span>You keep 97%</span>
                          <span className="neg num">−$36 card processing</span>
                        </div>
                      </div>
                      <div className="kept">
                        <b className="num" data-from="1200" data-to="1164">
                          $1,164
                        </b>
                        <small>you keep</small>
                      </div>
                    </div>
                    <div className="trip-foot">
                      <strong>
                        <em className="num">$324 more</em> from the same trip.
                      </strong>
                      <p className="small">
                        Turo fees: up to 30% per trip. Card processing by Stripe, estimated at 3%. Your Drive247 plan is a
                        flat monthly price, counted in the calculator below.
                      </p>
                    </div>
                  </figure>
                </div>
              </div>
            </div>

            {/* One calendar */}
            <section className="cal-sec">
              <div className="wrap">
                <div className="split2 head">
                  <h2 className="two">
                    <span className="s">Keep Turo.</span> <span className="s">Add bookings of your own.</span>
                  </h2>
                  <p className="lead">
                    Turo Sync brings your Turo trips into your Drive247 calendar, next to the bookings from your own site.
                    Every car has one schedule, so nothing gets booked twice, and you can keep Turo for as long as it helps.
                  </p>
                </div>
                <div className="frame shot">
                  <Image
                    src="/turo-alternative/northwind-cal.webp"
                    alt="The booking calendar in the Drive247 portal, one row per car, from the Northwind demo account"
                    width={1800}
                    height={713}
                    sizes="(max-width: 1208px) 100vw, 1160px"
                  />
                </div>
                <p className="small cap">The Northwind demo account in the Drive247 portal.</p>
                <p className="rulenote">
                  <b>Turo guests stay on Turo.</b> Turo&rsquo;s terms don&rsquo;t allow hosts to take renters they met on Turo
                  off the platform. Keep those trips on Turo, and use your own site for renters who find you directly.
                </p>
              </div>
            </section>

            {/* Your own site */}
            <section className="site-sec">
              <div className="wrap split">
                <div>
                  <div className="frame browser shot">
                    <div className="bar2">
                      <div className="dots">
                        <i />
                        <i />
                        <i />
                      </div>
                      <div className="url">northwind.drive-247.com</div>
                    </div>
                    <Image
                      src="/turo-alternative/northwind-site.webp"
                      alt="Northwind's own booking site, built on Drive247"
                      width={1440}
                      height={830}
                      sizes="(max-width: 1040px) 100vw, 640px"
                    />
                  </div>
                  <p className="small cap">Northwind&rsquo;s booking site, the Drive247 demo account. Live at northwind.drive-247.com.</p>
                </div>
                <div>
                  <h2 className="two">
                    <span className="s">Your name on the site.</span> <span className="s">Only your cars on it.</span>
                  </h2>
                  <p className="lead">
                    On a marketplace, renters compare your car with every other one in the same search. On your own site they
                    only see yours, and the booking and the renter&rsquo;s details stay with you.
                  </p>
                  <dl className="facts">
                    <div>
                      <dt>Domain</dt>
                      <dd>Your own web address, logo and colors.</dd>
                    </div>
                    <div>
                      <dt>Payments</dt>
                      <dd>Straight to your Stripe. Deposits held on the renter&rsquo;s card.</dd>
                    </div>
                    <div>
                      <dt>Renter checks</dt>
                      <dd>Trax checks each license against a selfie.</dd>
                    </div>
                    <div>
                      <dt>Agreements</dt>
                      <dd>E-signed before pickup.</dd>
                    </div>
                    <div>
                      <dt>Handover</dt>
                      <dd>Lockbox pickup, and on-trip insurance through Bonzah.</dd>
                    </div>
                  </dl>
                  <a className="btn" data-cta="site" href={turoAltHref("site")}>
                    Build your site free
                  </a>
                </div>
              </div>
            </section>

            {/* Calculator */}
            <section className="dark-sec" id="calculator">
              <div className="wrap">
                <Ta5Calculator plans={plans} trialHref={turoAltHref("calculator")} />
                <p className="calc-fine">
                  Illustrative. Turo fees: up to 30% per trip; calculated at 30%. Card processing estimated at 3%
                  (Stripe&rsquo;s standard US card rate is 2.9% + 30¢ per payment). Drive247 plan at its standard monthly
                  price for your fleet size.
                </p>
              </div>
            </section>

            {/* Comparison */}
            <section>
              <div className="wrap">
                <div className="head">
                  <h2>Turo and your own site, row by row.</h2>
                </div>
                <table className="ctable">
                  <thead>
                    <tr>
                      <th scope="col">
                        <span className="skip">Topic</span>
                      </th>
                      <th scope="col">On Turo</th>
                      <th scope="col" className="us">
                        On your Drive247 site
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {COMPARISON.map((row) => (
                      <tr key={row.topic}>
                        <th scope="row">{row.topic}</th>
                        <td className="them" data-col="On Turo">
                          <b>{row.turo.title}</b>
                          <p>{row.turo.body}</p>
                          {row.turo.fine && <small>{row.turo.fine}</small>}
                          {row.turo.source && (
                            <small>
                              <a href={row.turo.source} target="_blank" rel="noopener nofollow">
                                Source: Turo quality standards
                              </a>
                            </small>
                          )}
                        </td>
                        <td className="us" data-col="On your Drive247 site">
                          <b>{row.us.title}</b>
                          <p>{row.us.body}</p>
                          {row.us.fine && <small>{row.us.fine}</small>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Switching */}
            <section className="steps-sec">
              <div className="wrap">
                <div className="head">
                  <h2>Set up in a week, without stopping Turo.</h2>
                </div>
                <ol className="steps">
                  <li>
                    <h3>Start your free trial</h3>
                    <p>Name your site and add your cars.{noCard}</p>
                    <a className="link" data-cta="steps" href={turoAltHref("steps")}>
                      Start free trial
                    </a>
                  </li>
                  <li>
                    <h3>Add Turo Sync</h3>
                    <p>Install the Chrome extension and press Sync. Your Turo trips land in your calendar.</p>
                    <a className="link" href={TURO_SYNC_CHROME_URL} target="_blank" rel="noopener">
                      Get it from the Chrome Web Store
                    </a>
                  </li>
                  <li>
                    <h3>Have your onboarding call</h3>
                    <p>Our team sets up your site, payments and agreements with you. Free on every plan.</p>
                  </li>
                  <li>
                    <h3>Share your link</h3>
                    <p>Put your booking link on Google, your social pages and with local partners.</p>
                  </li>
                </ol>
              </div>
            </section>

            {/* Pricing */}
            <section className="price-sec" id="pricing">
              <div className="wrap">
                <div className="head">
                  <h2>One monthly price, sized to your fleet.</h2>
                  <p className="lead">0% commission on every booking. No setup fee and no contract.</p>
                  {campaign && (
                    <p className="offer">
                      {campaign.headline.replace(/[.\s]+$/, "")}. {campaignCardSmallPrint(campaign.endsAt)}
                    </p>
                  )}
                </div>
                <Ta5Pricing plans={plans} enterprise={enterprise} offer={offer} />
                <div className="incl">
                  <h3>Every plan includes</h3>
                  <div className="incl-grid">
                    {INCLUDED.map((col) => (
                      <div key={col.group}>
                        <h4>{col.group}</h4>
                        <ul>
                          {col.items.map((item) => (
                            <li key={item.text}>
                              {item.text}
                              {item.note && <em>{item.note}</em>}
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                </div>
                <p className="small price-fine">
                  Prices in US dollars a month, after the 14-day free trial. Card processing is charged by Stripe at its
                  standard rate.
                </p>
              </div>
            </section>

            {/* FAQ */}
            <section>
              <div className="wrap faq-grid">
                <div className="aside">
                  <h2>Questions from Turo hosts.</h2>
                  <p>Drive247 is not affiliated with Turo.</p>
                </div>
                <div>
                  {FAQ.map((item) => (
                    <details key={item.q}>
                      <summary>{item.q}</summary>
                      <p>{item.a}</p>
                    </details>
                  ))}
                </div>
              </div>
            </section>

            {/* Final */}
            <section className="final">
              <div className="chev" aria-hidden="true" />
              <div className="wrap">
                <h2>
                  <span className="s">Turo takes up to 30% of every trip.</span> <span className="s">Drive247 takes 0%.</span>
                </h2>
                <div className="side">
                  <p>Your cars. Your site. Your renters.</p>
                  <div className="ctas">
                    <a className="btn white" data-cta="final" href={turoAltHref("final")}>
                      Start your free trial
                    </a>
                    <a className="btn line" href="/strategy-call">
                      Book a demo
                    </a>
                  </div>
                  <p className="small">14-day free trial.{noCard} Turo fees: up to 30% per trip.</p>
                </div>
              </div>
            </section>
          </main>
        </Ta5CalcProvider>

        <div className="mbar" id="mbar">
          <p>
            <b>14-day free trial</b>
            {offerLine ?? (cardSkip ? "No card needed. 0% commission." : "0% commission.")}
          </p>
          <a className="btn" data-cta="sticky" href={turoAltHref("sticky")}>
            Start free trial
          </a>
        </div>
      </div>

      <Footer note="Drive247 is not affiliated with Turo." trialHref={turoAltHref("footer")} />
      <Ta5Effects />
    </LandingTheme>
  );
}
