import type { Metadata } from "next";
import { headers } from "next/headers";

import { DEFAULT_SITE_LOGO } from "./defaults";
import { loadSection, resolveTenant } from "./server";
import type { CmsPageSlug } from "./types";

/**
 * A page's own "Search listing" block, as Next metadata.
 *
 * Every CMS page carries a `seo` section — Title, Description, Keywords, with
 * the character limits shown in the portal — and NOTHING in this app read it.
 * Each route exported a hardcoded `metadata = { title: "About" }`, so an
 * operator could write the sentence Google shows under their link, publish it,
 * and the page still said "About".
 *
 * Blank fields fall through: the title to the route's own fallback, and the
 * description to the tenant-level one set in Site Settings -> Search & sharing.
 * That ordering matters — a page-specific description is more useful than the
 * site-wide one, but a blank page field must not blank the site default.
 *
 * The root layout's `generateMetadata` still supplies the `%s · Tenant Name`
 * template, so a page only has to return its own half.
 */
/** Where each CMS page lives on the site, for its canonical link. */
const PAGE_PATH: Partial<Record<CmsPageSlug, string>> = {
  home: "/",
  about: "/about",
  fleet: "/fleet",
  reviews: "/reviews",
  promotions: "/promotions",
  contact: "/contact",
  blog: "/blog",
  privacy: "/privacy",
  terms: "/terms",
};

/** This page's full address on the tenant's own domain, so Google treats one address as the real one. */
export async function canonicalUrl(path: string): Promise<string | undefined> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  if (!host) return undefined;
  const proto = h.get("x-forwarded-proto") ?? (host.includes("localhost") ? "http" : "https");
  return `${proto}://${host}${path}`;
}

/**
 * The picture for a shared link when the page has none of its own: the
 * site-wide one, then the home page's, then the logo. Without it most pages
 * shared to WhatsApp or Facebook showed no picture at all.
 */
export async function fallbackShareImage(siteWide: string | null | undefined): Promise<string> {
  if (siteWide?.trim()) return siteWide.trim();
  const [homeSeo, logo] = await Promise.all([
    loadSection("home", "seo", { og_image: "" }),
    loadSection("site-settings", "logo", DEFAULT_SITE_LOGO),
  ]);
  return homeSeo.og_image?.trim() || logo.logo_url?.trim() || "";
}

export async function pageMetadata(
  slug: CmsPageSlug,
  fallbackTitle: string,
): Promise<Metadata> {
  const [tenant, seo] = await Promise.all([resolveTenant(), loadSection(slug, "seo", {
    title: "",
    description: "",
    keywords: "",
    /** What a link to this page shows when shared (WhatsApp, Facebook, X…). Blank = the title and description. */
    og_title: "",
    og_description: "",
    /** The picture on a shared link. Blank = the site-wide one from Site settings. */
    og_image: "",
    /** "Hide this page from Google". */
    no_index: false,
  })]);

  const title = seo.title.trim() || fallbackTitle;
  const description = seo.description.trim();
  const keywords = seo.keywords
    .split(",")
    .map((word) => word.trim())
    .filter((word) => word !== "");
  const shareTitle = seo.og_title.trim() || title;
  const shareDescription = seo.og_description.trim() || description;
  // Next replaces the layout's whole `openGraph` with a page's, so the
  // site-wide picture has to be carried down here or it would be lost.
  const shareImage = seo.og_image.trim() || (await fallbackShareImage(tenant?.og_image_url));
  const path = PAGE_PATH[slug];
  const canonical = path ? await canonicalUrl(path) : undefined;

  /* An empty title must be OMITTED, not returned as "". The home page passes no
     fallback — its title is the tenant's name, resolved once in the root layout
     — and returning an empty string here would override that with nothing. */
  return {
    ...(title ? { title } : {}),
    ...(description ? { description } : {}),
    ...(keywords.length > 0 ? { keywords } : {}),
    ...(seo.no_index === true ? { robots: { index: false, follow: true } } : {}),
    ...(canonical ? { alternates: { canonical } } : {}),
    ...(shareTitle || shareDescription || shareImage
      ? {
          openGraph: {
            ...(shareTitle ? { title: shareTitle } : {}),
            ...(shareDescription ? { description: shareDescription } : {}),
            ...(shareImage ? { images: [{ url: shareImage }] } : {}),
          },
          twitter: {
            card: shareImage ? "summary_large_image" : "summary",
            ...(shareTitle ? { title: shareTitle } : {}),
            ...(shareDescription ? { description: shareDescription } : {}),
            ...(shareImage ? { images: [shareImage] } : {}),
          },
        }
      : {}),
  };
}
