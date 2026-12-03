import { notFound } from "next/navigation";
import type { Metadata } from "next";

import { canonicalUrl, fallbackShareImage } from "@nw/lib/cms/metadata";
import { isEditMode, loadBlogEnabled, loadBlogPost, loadSection } from "@nw/lib/cms/server";
import { BLOG_COPY, BlogArticleV2 } from "@nw/site-v2/blog/blog-v2";
import { HomeCta } from "@nw/site-v2/sections/home-cta";

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const post = await loadBlogPost(slug);
  if (!post) return {};
  const title = post.metaTitle?.trim() || post.title;
  const description = post.metaDescription?.trim() || post.excerpt || undefined;
  // The post's cover photo is the picture on a shared link.
  const image = post.featuredImageUrl?.trim() || (await fallbackShareImage(null));
  const canonical = await canonicalUrl(`/blog/${post.slug}`);
  return {
    title,
    description,
    /* The operator's own "hide from search" switch on the post. */
    robots: post.noindex ? { index: false, follow: false } : undefined,
    ...(canonical ? { alternates: { canonical } } : {}),
    openGraph: {
      type: "article",
      title,
      ...(description ? { description } : {}),
      ...(image ? { images: [{ url: image }] } : {}),
    },
    twitter: {
      card: image ? "summary_large_image" : "summary",
      title,
      ...(description ? { description } : {}),
      ...(image ? { images: [image] } : {}),
    },
  };
}

/** One blog post, v2. Same gating as v1: blog switched off or no such published post is a 404. */
export default async function BlogPostV2Page({ params }: Params) {
  const { slug } = await params;
  const [enabled, post, copy, editing] = await Promise.all([
    loadBlogEnabled(),
    loadBlogPost(slug),
    loadSection("blog", "hero", BLOG_COPY),
    isEditMode(),
  ]);
  if ((!enabled && !editing) || !post) notFound();

  return (
    <>
      <BlogArticleV2 post={post} copy={copy} editing={editing} />
      <HomeCta page="blog" />
    </>
  );
}
