import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { SeoPageView, seoPageMetadata } from "@/components/seo-page/seo-page";
import { SEO_PAGES, getSeoPage } from "@/content/seo-pages";

/**
 * Every search page (content/seo-pages): comparison pages and feature pages, one template
 * (Google Ads and SEO list, items 23, 26 and 28). Each is known at build time; any other address is
 * a 404, and a named route (/turo-alternative, /blog, /signup, ...) always wins over this one.
 */

type Props = { params: Promise<{ seoSlug: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return SEO_PAGES.map((page) => ({ seoSlug: page.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const page = getSeoPage((await params).seoSlug);
  return page ? seoPageMetadata(page) : {};
}

export default async function SeoSlugPage({ params }: Props) {
  const page = getSeoPage((await params).seoSlug);
  if (!page) notFound();
  return <SeoPageView page={page} />;
}
