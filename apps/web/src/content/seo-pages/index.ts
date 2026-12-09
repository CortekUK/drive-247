import type { SeoPage } from "./types";
import { page as getaroundAlternative } from "./compare/getaround-alternative";
import { page as hqRentalAlternative } from "./compare/hq-rental-software-alternative";
import { page as fleetwireAlternative } from "./compare/fleetwire-alternative";
import { page as oneNowAlternative } from "./compare/1now-alternative";
import { page as bookingWebsite } from "./feature/car-rental-booking-website";
import { page as smallFleetSoftware } from "./feature/car-rental-software-small-fleets";
import { page as agreementSoftware } from "./feature/car-rental-agreement-software";
import { page as idVerification } from "./feature/renter-id-verification";

/**
 * Every search page (types.ts), and the links the rest of the site gives them (item 22: "internal
 * links from the homepage, footer and blog to /turo-alternative and every new page like it").
 *
 * A page with `draft: true` is built and can be opened by its address for review, but it is
 * noindex, left out of the sitemap and not linked from anywhere until Neema approves it.
 */
export const SEO_PAGES: readonly SeoPage[] = [
  // Feature pages (item 28); the first two are the landing pages of ad groups 2 and 3 (item 11).
  bookingWebsite,
  smallFleetSoftware,
  agreementSoftware,
  idVerification,
  // Comparison pages (item 26), Getaround first, then the software competitors as researched.
  getaroundAlternative,
  hqRentalAlternative,
  fleetwireAlternative,
  oneNowAlternative,
];

export function getSeoPage(slug: string): SeoPage | undefined {
  return SEO_PAGES.find((page) => page.slug === slug);
}

export const PUBLISHED_SEO_PAGES: readonly SeoPage[] = SEO_PAGES.filter((page) => !page.draft);

export interface SiteLink {
  label: string;
  href: string;
}

/**
 * /turo-fee-calculator stays a draft until Neema reviews it (its page.tsx, `DRAFT`). Flip this
 * with it.
 */
export const FEE_CALCULATOR_PUBLISHED = false;

/** The pages the footer, the home page and the blog link to, in this order. */
export const SEO_LINKS: readonly SiteLink[] = [
  { label: "Turo alternative", href: "/turo-alternative" },
  ...(FEE_CALCULATOR_PUBLISHED ? [{ label: "Turo fee calculator", href: "/turo-fee-calculator" }] : []),
  ...PUBLISHED_SEO_PAGES.map((page) => ({ label: page.eyebrow, href: `/${page.slug}` })),
];
