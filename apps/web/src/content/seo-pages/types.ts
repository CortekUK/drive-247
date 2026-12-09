/**
 * Search pages (Google Ads and SEO task list, Dec 8 2026, items 23–28).
 *
 * Every page here is plain data, drawn by one template (components/seo-page/seo-page.tsx) that
 * follows the page standard of /turo-alternative (item 23): its own title, meta description,
 * canonical, structured data (WebPage + BreadcrumbList + FAQPage) and Open Graph card.
 *
 * Writing rules (the /turo-alternative brief, Neema, 7 Dec 2026), kept here for every writer:
 * - US spelling and US dates ("Dec 31"). No emojis, no badges, no exclamation marks.
 * - Other brands are named in plain text only: no logos, colors or screenshots of their apps.
 * - Turo fees are always "up to 30%". Every example figure is labelled "Illustrative".
 * - No testimonials, no customer counts, no invented statistics. A figure about another company
 *   carries a `source` link to that company's own page.
 * - Only describe what Drive247 does today for a self-serve operator.
 *
 * `draft: true` keeps a page out of Google (noindex), out of the sitemap and out of the site's
 * links until Neema approves it (the task list's rule: "nothing is published without review").
 * To publish: set `draft: false` and `reviewed` to the approval date.
 */

export type SeoPageKind = "compare" | "feature";

export interface SeoSource {
  label: string;
  url: string;
}

export interface SeoCompareRow {
  /** What the row is about, e.g. "Commission". */
  topic: string;
  them: { title: string; body: string; source?: string };
  us: { title: string; body: string };
}

export interface SeoSection {
  heading: string;
  /** One or two short paragraphs. `**bold**` is allowed. */
  body?: readonly string[];
  /** Cards under the heading. */
  points?: readonly { title: string; body: string }[];
}

export interface SeoPage {
  /** The address without the leading slash, e.g. "getaround-alternative". */
  slug: string;
  kind: SeoPageKind;
  /** true until Neema approves: noindex, not in the sitemap, not linked. */
  draft: boolean;
  /** ISO date of the approval, once approved. */
  reviewed?: string;
  /** ISO date the facts were last checked. */
  updated: string;

  /** <title>, under 60 characters before " | Drive247". */
  title: string;
  /** Meta description, 140–155 characters. */
  description: string;
  /** The words people search, for the writers' and the ads' reference. Not shown. */
  keywords: readonly string[];

  /** Small label above the heading, e.g. "Getaround alternative". */
  eyebrow: string;
  h1: string;
  lead: string;

  /** compare pages: the other product's name and the side-by-side rows. */
  themName?: string;
  rows?: readonly SeoCompareRow[];

  sections: readonly SeoSection[];
  /** "How it works" steps, 3 or 4. */
  steps?: readonly { title: string; body: string }[];
  faq: readonly { q: string; a: string }[];
  closing: { heading: string; body: string };
  /** Fine print under the closing strip, e.g. "Drive247 is not affiliated with Getaround." */
  disclaimer?: string;
  sources?: readonly SeoSource[];
  /** The `src` tag on this page's trial buttons, e.g. "getaround-alt". */
  src: string;
}
