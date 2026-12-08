import type { Metadata } from "next";
import { Check, Plus, X } from "lucide-react";

import { Footer } from "@/components/layout/footer";
import { rich } from "@/components/content/post-article";
import { Accent, SectionHeading } from "@/components/sections/section-heading";
import { JsonLd } from "@/components/shared/json-ld";
import { LandingTheme } from "@/components/shared/landing-theme";
import "@/components/turo-alternative/turo-alternative.css";
import type { SeoPage } from "@/content/seo-pages/types";
import { SITE_URL } from "@/lib/constants";
import { formatDate } from "@/content/types";
import { SeoSourceTag, SeoTrialButton } from "./seo-trial";
import { seoSignupHref } from "./seo-href";
import "./seo-page.css";

/**
 * The page standard (Google Ads and SEO list, item 23, Dec 8 2026), shared by every search page:
 * like /turo-alternative, each ships with its own title, meta description, canonical, Open Graph
 * card and structured data (WebPage + BreadcrumbList + FAQPage). A new page is a data file in
 * content/seo-pages; nothing here changes per page.
 */

const TRIAL_NOTE = "14-day free trial. No setup fee. No contract.";
const OG_IMAGE = { url: "/og.png", width: 1200, height: 630, alt: "Drive247 — Direct Booking Platform" };

export function seoPageMetadata(page: SeoPage): Metadata {
  const title = `${page.title} | Drive247`;
  const path = `/${page.slug}`;
  return {
    title: { absolute: title },
    description: page.description,
    alternates: { canonical: path },
    // A draft can be opened for review but is kept out of Google until Neema approves it.
    robots: page.draft ? { index: false, follow: false } : { index: true, follow: true },
    openGraph: {
      title,
      description: page.description,
      url: path,
      siteName: "Drive247",
      type: "website",
      images: [OG_IMAGE],
    },
    twitter: { card: "summary_large_image", title, description: page.description, images: [OG_IMAGE.url] },
  };
}

/** WebPage + BreadcrumbList + FAQPage, one graph. */
export function seoPageLd(page: SeoPage): Record<string, unknown> {
  const url = `${SITE_URL}/${page.slug}`;
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        "@id": url,
        url,
        name: page.title,
        description: page.description,
        dateModified: page.updated,
        isPartOf: { "@type": "WebSite", name: "Drive247", url: SITE_URL },
        publisher: { "@type": "Organization", name: "Drive247", url: SITE_URL },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Drive247", item: SITE_URL },
          { "@type": "ListItem", position: 2, name: page.eyebrow, item: url },
        ],
      },
      {
        "@type": "FAQPage",
        mainEntity: page.faq.map((item) => ({
          "@type": "Question",
          name: item.q,
          acceptedAnswer: { "@type": "Answer", text: item.a.replace(/\*\*?/g, "") },
        })),
      },
    ],
  };
}

export function SeoPageView({ page }: { page: SeoPage }) {
  const them = page.themName ?? "Them";
  const asOf = formatDate(page.updated);
  return (
    <LandingTheme>
      <JsonLd data={seoPageLd(page)} />
      {page.draft && (
        <p className="sp-draft" role="status">
          Draft for review: not indexed by Google and not linked from the site yet.
        </p>
      )}

      <main id="main">
        <section className="ta-hero" aria-labelledby="sp-title">
          <div className="ta-wrap ta-hero-copy">
            <span className="sp-eyebrow">{page.eyebrow}</span>
            <h1 id="sp-title" className="ta-h1">
              {rich(page.h1)}
            </h1>
            <p className="ta-sub">{rich(page.lead)}</p>
            <SeoTrialButton src={page.src} />
            <p className="ta-note">{TRIAL_NOTE}</p>
          </div>

          {page.rows && page.rows.length > 0 && (
            <div className="ta-wrap ta-wrap-wide">
              <div className="ta-vs" role="table" aria-label={`${them} and Drive247, side by side`}>
                <div className="ta-vs-head" role="row">
                  <span role="columnheader" className="is-topic">
                    <span className="sr-only">What</span>
                  </span>
                  <span role="columnheader" className="is-turo">
                    On {them}
                  </span>
                  <span role="columnheader" className="is-us">
                    On Drive247
                  </span>
                </div>
                {page.rows.map((row) => (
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
                          On {them}
                        </p>
                        <p className="ta-vs-title">{row.them.title}</p>
                        <p className="ta-vs-body">
                          {rich(row.them.body)}
                          {/* Ghulam, 8 Dec: an "as of" date on every price or feature claim about another company. */}
                          {page.kind === "compare" && <span className="sp-asof"> As of {asOf}.</span>}
                          {row.them.source && (
                            <>
                              {" "}
                              <a href={row.them.source} target="_blank" rel="noopener noreferrer">
                                Source
                              </a>
                            </>
                          )}
                        </p>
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
                        <p className="ta-vs-body">{rich(row.us.body)}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              {page.kind === "compare" && (
                <p className="sp-table-note">
                  What this page says about {them} is as of {asOf}, from {them}&rsquo;s own pages, linked above and under
                  Sources. Plans and prices change, so check them before you decide.
                </p>
              )}
            </div>
          )}
        </section>

        {page.sections.map((section, i) => {
          const id = `sp-s${i}`;
          return (
            <section key={section.heading} className={`ta-sec${i % 2 === 1 ? " bg-muted/50" : ""}`} aria-labelledby={id}>
              <div className="ta-wrap">
                <SectionHeading id={id} title={section.heading} />
                {section.body && section.body.length > 0 && (
                  <div className="sp-copy">
                    {section.body.map((para) => (
                      <p key={para}>{rich(para)}</p>
                    ))}
                  </div>
                )}
                {section.points && section.points.length > 0 && (
                  <ul className={`sp-points${section.points.length % 3 === 0 ? " is-three" : ""}`}>
                    {section.points.map((point) => (
                      <li key={point.title} className="sp-point">
                        <h3>{point.title}</h3>
                        <p>{rich(point.body)}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>
          );
        })}

        {page.steps && page.steps.length > 0 && (
          <section className="ta-sec" aria-labelledby="sp-how">
            <div className="ta-wrap">
              <SectionHeading
                id="sp-how"
                title={
                  <>
                    How it <Accent>works</Accent>
                  </>
                }
              />
              <ol className="ta-stairs">
                {page.steps.map((step, i) => (
                  <li key={step.title} className="ta-stair">
                    <div className="ta-stair-text">
                      <h3>{step.title}</h3>
                      <p>{rich(step.body)}</p>
                    </div>
                    <span className="ta-stair-block" aria-hidden>
                      {i + 1}
                    </span>
                  </li>
                ))}
              </ol>
              <SeoTrialButton src={page.src} />
            </div>
          </section>
        )}

        <section className="ta-sec ta-faq-sec" aria-labelledby="sp-faq">
          <div className="ta-wrap">
            <SectionHeading id="sp-faq" title="FAQ" />
            <div className="ta-faq">
              {page.faq.map((item, i) => (
                <details key={item.q} className="ta-faq-item" open={i === 0}>
                  <summary>
                    {item.q}
                    <span className="ta-faq-icon" aria-hidden>
                      <Plus strokeWidth={2.2} />
                    </span>
                  </summary>
                  <p>{rich(item.a)}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="ta-strip" aria-labelledby="sp-strip">
          <div className="ta-wrap ta-wrap-wide ta-strip-in">
            <div className="ta-strip-copy">
              <h2 id="sp-strip">{rich(page.closing.heading)}</h2>
              <p>{rich(page.closing.body)}</p>
            </div>
            <div className="ta-strip-cta">
              <SeoTrialButton src={page.src} />
              <p className="ta-note">{TRIAL_NOTE}</p>
            </div>
          </div>
        </section>

        {(page.sources?.length ?? 0) > 0 && (
          <aside className="sp-sources" aria-label="Sources">
            <h2>Sources</h2>
            <ul>
              {page.sources!.map((source) => (
                <li key={source.url}>
                  <a href={source.url} target="_blank" rel="noopener noreferrer">
                    {source.label}
                  </a>
                </li>
              ))}
            </ul>
            <p className="sp-updated">Facts checked {formatDate(page.updated)}.</p>
          </aside>
        )}
      </main>

      <Footer note={page.disclaimer} trialHref={seoSignupHref(page.src)} />
      <SeoSourceTag src={page.src} />
    </LandingTheme>
  );
}
