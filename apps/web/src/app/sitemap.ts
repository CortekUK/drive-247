import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/constants";
import { ALL_POSTS } from "@/content/posts";
import { STORIES } from "@/content/stories";
import { FEE_CALCULATOR_PUBLISHED, PUBLISHED_SEO_PAGES } from "@/content/seo-pages";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: SITE_URL, lastModified: new Date(), changeFrequency: "weekly", priority: 1 },
    { url: `${SITE_URL}/privacy`, lastModified: new Date(), changeFrequency: "monthly", priority: 0.3 },
    { url: `${SITE_URL}/terms`, lastModified: new Date(), changeFrequency: "monthly", priority: 0.3 },
    { url: `${SITE_URL}/security`, lastModified: new Date(), changeFrequency: "monthly", priority: 0.3 },
    { url: `${SITE_URL}/find-a-car`, lastModified: new Date(), changeFrequency: "daily", priority: 0.8 },
    // The Google Search ad group's landing page, and the organic page for "Turo alternative" searches.
    { url: `${SITE_URL}/turo-alternative`, lastModified: new Date(), changeFrequency: "monthly", priority: 0.8 },
    // Search pages once Neema approves them (content/seo-pages: drafts stay out). Items 25, 26, 28.
    ...(FEE_CALCULATOR_PUBLISHED
      ? [{ url: `${SITE_URL}/turo-fee-calculator`, lastModified: new Date(), changeFrequency: "monthly" as const, priority: 0.7 }]
      : []),
    ...PUBLISHED_SEO_PAGES.map((page) => ({
      url: `${SITE_URL}/${page.slug}`,
      lastModified: new Date(`${page.updated}T00:00:00Z`),
      changeFrequency: "monthly" as const,
      priority: 0.7,
    })),
    ...ALL_POSTS.map((post) => ({
      url: `${SITE_URL}/blog/${post.slug}`,
      lastModified: new Date(`${post.date}T00:00:00Z`),
      changeFrequency: "monthly" as const,
      priority: 0.5,
    })),
    ...(STORIES.length > 0
      ? [
          ...STORIES.map((story) => ({
            url: `${SITE_URL}/customers/${story.slug}`,
            lastModified: new Date(`${story.date}T00:00:00Z`),
            changeFrequency: "monthly" as const,
            priority: 0.5,
          })),
        ]
      : []),
  ];
}
