/** Where the portal edits a website page. /cms/blog is the list of posts, so the Blog page lives at /cms/blog-page. */
export const cmsEditorHref = (slug: string) => (slug === "blog" ? "/cms/blog-page" : `/cms/${slug}`);
