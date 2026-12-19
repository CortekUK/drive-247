import { cache } from "react";
import { headers } from "next/headers";

import { v1LookColor, type V1LookColors } from "@portal-v2-shared/v1-look";
import { supabase } from "@nw/integrations/supabase/client";
import { CMS_EDIT_HEADER, DEV_FALLBACK_TENANT_SLUG, TENANT_HEADER } from "@nw/lib/constants";

import { DEFAULT_SITE_CONTACT } from "./defaults";
import { getSection } from "./merge";
import { withCompanyContact, type CompanyContactRow } from "./site-contact";
import {
  fetchBlogPost,
  fetchBlogPosts,
  fetchFaqs,
  fetchPageSections,
  fetchPromotions,
  fetchSitePromoCodes,
  fetchTestimonials,
  type BlogPostFull,
  type BlogPostSummary,
  type PromotionsResult,
  type SitePromoCode,
} from "./queries";
import type { CmsPageSlug, FaqItem, PageSections, SiteContactContent, TestimonialItem } from "./types";

/**
 * Server-side CMS loading. NOT a client module — it reads `next/headers` and
 * must only ever be called from a Server Component.
 *
 * Why the sections fetch on the server at all, when there are hooks right next
 * door: marketing copy that only exists after hydration is copy a crawler never
 * sees and a slow connection shows as a flash of placeholder text. The same
 * argument `fleet-seed.ts` makes for the vehicle list applies with more force
 * to the headline of the page.
 *
 * Every loader is wrapped in React's `cache()`, which dedupes by argument for
 * the lifetime of ONE request. The home page renders seven CMS-driven sections
 * and three of them read the `about` page's keys; without this that is three
 * identical queries. With it the whole page costs one tenant lookup plus one
 * query per distinct slug.
 */

export interface CmsTenant {
  id: string;
  currency_code: string | null;
  /**
   * Identity, for anything that would otherwise fall back to OUR name. These
   * ride on the tenant lookup the page already makes rather than a second
   * query, because `generateMetadata` runs before the tree renders and a
   * separate round trip there delays the whole document.
   */
  /** 'active' or 'suspended'. */
  status: string | null;
  company_name: string | null;
  app_name: string | null;
  meta_title: string | null;
  meta_description: string | null;
  og_image_url: string | null;
  /** The visitor notice from Site settings › Optional parts. */
  maintenance_banner_enabled: boolean | null;
  maintenance_banner_message: string | null;
  /** `tenants.logo_url`, so the header has the logo in the first HTML. */
  logo_url: string | null;
  /** The tab / Home Screen icon and the browser-bar colour, for the root layout's metadata. */
  favicon_url: string | null;
  primary_color: string | null;
  /** On a v1 company's v2 link: `primary_color` is the colour its v1 site wears (shared/portal-v2/v1-look.ts). */
  v1_look?: boolean;
  /**
   * The company's own contact details, from the portal's Settings > General >
   * Company details. `loadSiteContact` fills Site settings' blanks with them.
   */
  contact_email: CompanyContactRow["contact_email"];
  contact_phone: CompanyContactRow["contact_phone"];
  phone: CompanyContactRow["phone"];
  address: CompanyContactRow["address"];
}

/** The slug the middleware resolved for this request. */
export const getTenantSlug = cache(async (): Promise<string | null> => {
  const requestHeaders = await headers();
  return requestHeaders.get(TENANT_HEADER) ?? DEV_FALLBACK_TENANT_SLUG;
});

/**
 * Slug -> tenant. Suspended tenants resolve too, matching `TenantContext` and
 * `fleet-seed`: their site should say "unavailable", not quietly render as an
 * untenanted shell with placeholder copy.
 */
export const resolveTenant = cache(async (): Promise<CmsTenant | null> => {
  const slug = await getTenantSlug();
  if (!slug) return null;

  try {
    const { data, error } = await supabase
      .from("tenants")
      .select(
        "id, status, currency_code, company_name, app_name, meta_title, meta_description, og_image_url, maintenance_banner_enabled, maintenance_banner_message, logo_url, favicon_url, primary_color, secondary_color, accent_color, light_primary_color, light_secondary_color, light_accent_color, dark_accent_color, customer_theme_mode, contact_email, contact_phone, phone, address",
      )
      .eq("slug", slug)
      .in("status", ["active", "suspended"])
      .maybeSingle()
      .overrideTypes<CmsTenant & V1LookColors, { merge: false }>();

    if (error) {
      console.error("[cms] tenant lookup failed", {
        slug,
        message: error.message,
        code: error.code,
      });
      return null;
    }

    // The middleware sets this header on a v2 link only, and strips a visitor's own.
    if (data && (await headers()).get("x-v2-link") === "1") {
      return { ...data, primary_color: v1LookColor(data, "site"), v1_look: true };
    }
    return data ?? null;
  } catch (cause) {
    console.error("[cms] tenant lookup threw", { slug, cause });
    return null;
  }
});

/**
 * Is this render for the portal's visual editor?
 *
 * Decided by the middleware from `?cms-edit=1` and passed as a header, because
 * a layout-level Server Component has no access to the query string. In edit
 * mode the loaders below read each section's pending `draft_content` (falling
 * back to the live `content`) and ignore the page's published flag — the
 * operator must be able to see and edit a page that is not on the site yet.
 */
export const isEditMode = cache(async (): Promise<boolean> => {
  const requestHeaders = await headers();
  return requestHeaders.get(CMS_EDIT_HEADER) === "1";
});

export const loadPageSections = cache(
  async (slug: CmsPageSlug): Promise<PageSections> => {
    const tenant = await resolveTenant();
    if (!tenant) return {};
    return fetchPageSections(tenant.id, slug, { draft: await isEditMode() });
  },
);

/**
 * One section of one page, already merged over its typed default.
 *
 * This is the call almost every section makes. It cannot return null and it
 * cannot return a half-filled object: whatever happens upstream — no tenant, no
 * page row, a page the operator left in draft, a section they never touched —
 * the caller gets a complete `T`.
 */
export async function loadSection<T>(
  slug: CmsPageSlug,
  key: string,
  fallback: T,
): Promise<T> {
  return getSection(await loadPageSections(slug), key, fallback);
}

/**
 * `site-settings / contact` as the site shows it: Site settings first, the
 * company's own details (Settings > General > Company details) for its
 * blanks. The rule is `withCompanyContact` in site-contact.ts; this is the
 * loader that feeds it, deduped per request like every loader here.
 */
export const loadSiteContact = cache(async (): Promise<SiteContactContent> => {
  const [site, tenant] = await Promise.all([
    loadSection("site-settings", "contact", DEFAULT_SITE_CONTACT),
    resolveTenant(),
  ]);
  return withCompanyContact(site, tenant);
});

/**
 * The table-backed loaders return `null`, not `[]`, when there is no tenant to
 * scope to.
 *
 * The distinction is load-bearing downstream: these values are handed to the
 * client hooks as `initialData`, and React Query treats seeded data as fresh.
 * Seeding `[]` after a failed server lookup would therefore convince the
 * browser it already has the answer and suppress the refetch that would have
 * recovered. `null` seeds nothing and lets the client try again.
 */
export const loadTestimonials = cache(async (): Promise<TestimonialItem[] | null> => {
  const tenant = await resolveTenant();
  if (!tenant) return null;
  return fetchTestimonials(tenant.id, await isEditMode());
});

export const loadFaqs = cache(async (): Promise<FaqItem[] | null> => {
  const tenant = await resolveTenant();
  if (!tenant) return null;
  return fetchFaqs(tenant.id, await isEditMode());
});

/** Published posts for this tenant, newest first. */
export const loadBlogPosts = cache(async (): Promise<BlogPostSummary[]> => {
  const tenant = await resolveTenant();
  if (!tenant) return [];
  return fetchBlogPosts(tenant.id);
});

/** One published post by slug, or null. */
export const loadBlogPost = cache(async (slug: string): Promise<BlogPostFull | null> => {
  const tenant = await resolveTenant();
  if (!tenant) return null;
  return fetchBlogPost(tenant.id, slug);
});

/**
 * Has the operator switched the blog on?
 *
 * `tenants.blog_enabled` is the toggle behind "Show blog on website" in the
 * portal. It gated nothing on this site, because the site had no blog at all —
 * so an operator could turn it on, write a post, and there was no page.
 */
export const loadBlogEnabled = cache(async (): Promise<boolean> => {
  const slug = await getTenantSlug();
  if (!slug) return false;
  try {
    const { data } = await supabase
      .from("tenants")
      .select("blog_enabled")
      .eq("slug", slug)
      .maybeSingle()
      .overrideTypes<{ blog_enabled: boolean | null }, { merge: false }>();
    return data?.blog_enabled === true;
  } catch {
    return false;
  }
});

export const loadSitePromoCodes = cache(async (): Promise<SitePromoCode[]> => {
  const tenant = await resolveTenant();
  if (!tenant) return [];
  return fetchSitePromoCodes(tenant.id, tenant.currency_code);
});

export const loadPromotions = cache(async (): Promise<PromotionsResult | null> => {
  const tenant = await resolveTenant();
  if (!tenant) return null;
  return fetchPromotions(tenant.id, tenant.currency_code);
});

/* ── feat-013 · Booking-site SEO (Bryan's document, item 2) ─────────────── */

export interface LocalPageRow {
  slug: string;
  name: string;
  kind: "city" | "zip" | "airport";
  meta_title: string | null;
  meta_description: string | null;
  meta_keywords: string | null;
  body: string;
  updated_at: string;
}

/** This company's published local pages, for the footer and the sitemap. */
export const loadLocalPages = cache(async (): Promise<LocalPageRow[]> => {
  const tenant = await resolveTenant();
  if (!tenant) return [];
  try {
    const { data } = await (supabase as any)
      .from("tenant_local_pages")
      .select("slug, name, kind, meta_title, meta_description, meta_keywords, body, updated_at")
      .eq("tenant_id", tenant.id)
      .eq("published", true)
      .order("sort_order")
      .order("name");
    return (data ?? []) as LocalPageRow[];
  } catch (cause) {
    console.error("[cms] local pages lookup threw", { cause });
    return [];
  }
});

export const loadLocalPage = cache(async (slug: string): Promise<LocalPageRow | null> => {
  const pages = await loadLocalPages();
  return pages.find((p) => p.slug === slug) ?? null;
});

export interface VehicleSeoRow {
  id: string;
  make: string | null;
  model: string | null;
  year: number | null;
  daily_rent: number | null;
  description: string | null;
  photo_url: string | null;
  seo_title: string | null;
  seo_description: string | null;
  seo_keywords: string | null;
}

/** One of this company's cars, for its page's search fields and structured data. */
export const loadVehicleSeo = cache(async (vehicleId: string): Promise<VehicleSeoRow | null> => {
  const tenant = await resolveTenant();
  if (!tenant || !/^[0-9a-f-]{36}$/i.test(vehicleId)) return null;
  try {
    const { data } = await (supabase as any)
      .from("vehicles")
      .select("id, make, model, year, daily_rent, description, photo_url, seo_title, seo_description, seo_keywords")
      .eq("id", vehicleId)
      .eq("tenant_id", tenant.id)
      .maybeSingle();
    return (data ?? null) as VehicleSeoRow | null;
  } catch (cause) {
    console.error("[cms] vehicle seo lookup threw", { cause });
    return null;
  }
});
