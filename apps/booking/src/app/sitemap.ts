import type { MetadataRoute } from "next";
import { headers } from "next/headers";
import { createClient } from "@supabase/supabase-js";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const entries: MetadataRoute.Sitemap = [];

  try {
    const headersList = await headers();
    const tenantSlug = headersList.get("x-tenant-slug");

    if (
      !tenantSlug ||
      !process.env.NEXT_PUBLIC_SUPABASE_URL ||
      !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    ) {
      return entries;
    }

    let siteUrl = `https://${tenantSlug}.drive-247.com`;

    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    );

    // Static pages
    const staticPages = [
      { path: "/", changeFrequency: "weekly" as const, priority: 1.0 },
      { path: "/about", changeFrequency: "monthly" as const, priority: 0.8 },
      { path: "/fleet", changeFrequency: "weekly" as const, priority: 0.9 },
      { path: "/contact", changeFrequency: "monthly" as const, priority: 0.7 },
      { path: "/testimonials", changeFrequency: "weekly" as const, priority: 0.6 },
      { path: "/promotions", changeFrequency: "weekly" as const, priority: 0.7 },
      { path: "/faq", changeFrequency: "monthly" as const, priority: 0.5 },
      { path: "/blog", changeFrequency: "daily" as const, priority: 0.8 },
    ];

    for (const page of staticPages) {
      entries.push({
        url: `${siteUrl}${page.path}`,
        changeFrequency: page.changeFrequency,
        priority: page.priority,
      });
    }

    // Get tenant ID
    const { data: tenant } = await supabase
      .from("tenants")
      .select("id, blog_enabled, custom_booking_domain, custom_domain_live_at")
      .eq("slug", tenantSlug)
      .single();

    // feat-013 (Bryan's item 2): the company's own domain once it is live, so Google indexes the
    // address the company's SEO effort is building; the subdomain otherwise. Re-point what was added.
    const own = (tenant as any)?.custom_domain_live_at && (tenant as any)?.custom_booking_domain
      ? `https://${String((tenant as any).custom_booking_domain).replace(/^https?:\/\//, "").replace(/\/.*$/, "")}`
      : null;
    if (own) {
      for (const e of entries) e.url = e.url.replace(siteUrl, own);
      siteUrl = own;
    }

    if (tenant?.id) {
      // Every car on the website, and every published local page (/car-rental/<slug>).
      const { data: cars } = await (supabase as any)
        .from("vehicles")
        .select("id")
        .eq("tenant_id", tenant.id)
        .eq("show_on_website", true)
        .eq("is_disposed", false);
      for (const car of cars ?? []) {
        entries.push({ url: `${siteUrl}/booking/${car.id}`, changeFrequency: "weekly", priority: 0.8 });
      }
      const { data: locals } = await (supabase as any)
        .from("tenant_local_pages")
        .select("slug, updated_at")
        .eq("tenant_id", tenant.id)
        .eq("published", true);
      for (const lp of locals ?? []) {
        entries.push({ url: `${siteUrl}/car-rental/${lp.slug}`, lastModified: new Date(lp.updated_at), changeFrequency: "monthly", priority: 0.8 });
      }
    }

    if (tenant?.blog_enabled) {
      // Get published blog posts
      const { data: posts } = await (supabase as any)
        .from("blog_posts")
        .select("slug, updated_at, published_at")
        .eq("tenant_id", tenant.id)
        .eq("status", "published")
        .order("published_at", { ascending: false });

      if (posts) {
        for (const post of posts) {
          entries.push({
            url: `${siteUrl}/blog/${post.slug}`,
            lastModified: new Date(post.updated_at || post.published_at),
            changeFrequency: "weekly",
            priority: 0.7,
          });
        }
      }
    }
  } catch (error) {
    console.error("Sitemap generation error:", error);
  }

  return entries;
}
