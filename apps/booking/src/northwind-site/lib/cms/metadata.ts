import type { Metadata } from "next";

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
  const shareImage = seo.og_image.trim() || tenant?.og_image_url?.trim() || "";

  /* An empty title must be OMITTED, not returned as "". The home page passes no
     fallback — its title is the tenant's name, resolved once in the root layout
     — and returning an empty string here would override that with nothing. */
  return {
    ...(title ? { title } : {}),
    ...(description ? { description } : {}),
    ...(keywords.length > 0 ? { keywords } : {}),
    ...(seo.no_index === true ? { robots: { index: false, follow: true } } : {}),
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
