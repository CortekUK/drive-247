/**
 * The header and footer of the v2 site, as the operator edits them in the
 * live editor. Both live on the `site-settings` page: `navigation` is new,
 * `footer` is the section Site settings already had (tagline, copyright),
 * now with the link columns beside it. A plain file, so the client header
 * and the server footer can both read it.
 */

export type SiteLink = { label: string; href: string };

export interface SiteNavContent {
  links: SiteLink[];
  book_label: string;
}

export interface FooterColumn {
  heading: string;
  links: SiteLink[];
}

export interface SiteFooterContent {
  tagline: string;
  button_label: string;
  button_link: string;
  columns: FooterColumn[];
  cars_heading: string;
  hide_cars: boolean;
  contact_heading: string;
  hide_contact: boolean;
  /** The whole line. Blank shows "© <year> <name>. All rights reserved." */
  copyright_text: string;
}

/** The order a renter looks for things in: the cars, any deal, what others say, who we are, how to reach us. */
export const DEFAULT_SITE_NAV: SiteNavContent = {
  links: [
    { label: "Home", href: "/" },
    { label: "Fleet and Pricing", href: "/fleet" },
    { label: "Promotions", href: "/promotions" },
    { label: "Reviews", href: "/reviews" },
    { label: "About", href: "/about" },
    { label: "Blog", href: "/blog" },
    { label: "Contact", href: "/contact" },
  ],
  book_label: "Book a car",
};

export const DEFAULT_SITE_FOOTER: SiteFooterContent = {
  tagline: "Book your car online, day or night. We'll have it ready for you.",
  button_label: "Book a car",
  button_link: "/booking",
  columns: [
    {
      heading: "Company",
      links: [
        { label: "About us", href: "/about" },
        { label: "Contact us", href: "/contact" },
        { label: "Blog", href: "/blog" },
      ],
    },
    {
      heading: "Services",
      links: [
        { label: "Fleet and Pricing", href: "/fleet" },
        { label: "Book a Vehicle", href: "/booking" },
        { label: "Promotions", href: "/promotions" },
      ],
    },
    {
      heading: "Legal",
      links: [
        { label: "Privacy Policy", href: "/privacy" },
        { label: "Terms & Conditions", href: "/terms" },
      ],
    },
  ],
  cars_heading: "Our cars",
  hide_cars: false,
  contact_heading: "Contact us",
  hide_contact: false,
  copyright_text: "",
};

export const NEW_LINK: SiteLink = { label: "New link", href: "/" };
export const NEW_COLUMN: FooterColumn = { heading: "New column", links: [{ ...NEW_LINK }] };

const text = (v: unknown) => (typeof v === "string" ? v : "");

/** Stored links, with anything malformed dropped. */
export function cleanLinks(raw: unknown): SiteLink[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((l): l is Record<string, unknown> => !!l && typeof l === "object")
    .map((l) => ({ label: text(l.label), href: text(l.href).trim() || "/" }));
}

export function cleanColumns(raw: unknown): FooterColumn[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((c): c is Record<string, unknown> => !!c && typeof c === "object")
    .map((c) => ({ heading: text(c.heading), links: cleanLinks(c.links) }));
}

/** /blog 404s while the blog is off, so its links are left out then (the editor still shows them, dimmed). */
export const isBlogLink = (href: string) => href === "/blog" || href.startsWith("/blog/");
