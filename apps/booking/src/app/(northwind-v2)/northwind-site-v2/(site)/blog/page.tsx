import { notFound } from "next/navigation";

import { pageMetadata } from "@nw/lib/cms/metadata";
import { isEditMode, loadBlogEnabled, loadBlogPosts, loadSection } from "@nw/lib/cms/server";
import { BLOG_COPY, BlogIndexV2 } from "@nw/site-v2/blog/blog-v2";
import { HomeCta } from "@nw/site-v2/sections/home-cta";

export function generateMetadata() {
  return pageMetadata("blog", "Blog");
}

/**
 * The blog index, v2. Gated exactly as v1's: `tenants.blog_enabled` off is a
 * 404 (the toggle is a decision not to have a blog), and only published posts
 * are ever listed (the query filters them).
 */
export default async function BlogIndexV2Page() {
  const [enabled, posts, copy, editing] = await Promise.all([
    loadBlogEnabled(),
    loadBlogPosts(),
    loadSection("blog", "hero", BLOG_COPY),
    isEditMode(),
  ]);
  // The editor still opens a switched-off blog, so it can be written before it goes on.
  if (!enabled && !editing) notFound();

  return (
    <>
      <BlogIndexV2 posts={posts} copy={copy} editing={editing} enabled={enabled} />
      <HomeCta page="blog" />
    </>
  );
}
