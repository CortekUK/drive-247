"use client";

import { CmsPageEditor } from "@/components/cms-v2/cms-page-editor";

/**
 * The Blog page in the live editor. It has its own address because /cms/blog
 * is the list of posts, where posts are written and kept as drafts.
 */
export default function BlogPageEditor() {
  return <CmsPageEditor slug="blog" />;
}
