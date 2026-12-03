/**
 * Northwind booking site v2 — the blog: the index's post cards and the article
 * page. Server components; the routes (app/(northwind-v2)/…/(site)/blog) do the
 * loading and the gating exactly as v1's do, and hand the rows in.
 *
 * The article is a readable column (720px) rather than the page width, with v2
 * type for each block `htmlToBlocks` finds. Text only, never injected HTML.
 */

import Link from 'next/link';
import { ArrowLeft, ArrowRight, FileText, Newspaper, Pencil, Plus, Power } from 'lucide-react-nw';

import { Editable, cmsAction, cmsFields, cmsImage, cmsRich, cmsSection } from '@nw/lib/cms/editable';
import type { BlogPostFull, BlogPostSummary } from '@nw/lib/cms/queries';
import { cn } from '@nw/lib/utils';

import { CARD_INTERACTIVE, EmptyState, PageHeader, SITE_CONTAINER, SITE_WIDE } from '../kit';
import { htmlToBlocks, type PostBlock } from './html-blocks';

const BAR_BUTTON = 'inline-flex h-10 items-center gap-2 rounded-full px-4 text-[14px] font-medium transition-colors';

/** "2026-09-09" -> "9 September 2026", as v1's blog pages print it. */
function formatDate(value: string | null): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }).format(date);
}

/** Date · author · read time, whichever of the three the post has. */
function metaLine(post: BlogPostSummary): string {
  return [
    formatDate(post.publishedAt),
    post.authorName,
    post.readingTimeMinutes ? `${post.readingTimeMinutes} min read` : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

/* ─────────────────────────────── index ──────────────────────────────────── */

/** The blog's own words (`blog / hero`). The posts are written in the post editor. */
export const BLOG_COPY = {
  title: 'News and guides',
  subtitle: 'Updates from us, and plain advice on renting and driving.',
  empty_title: 'Nothing published yet',
  empty_text: 'We have not posted anything here yet. Check back soon.',
  read_more: 'Read the post',
  back: 'All posts',
};
type BlogCopy = typeof BLOG_COPY;

export function BlogIndexV2({
  posts,
  copy = BLOG_COPY,
  editing = false,
  enabled = true,
}: {
  posts: BlogPostSummary[];
  copy?: BlogCopy;
  editing?: boolean;
  enabled?: boolean;
}) {
  return (
    <div className="pv2-enter">
      <div {...cmsSection('blog.hero', 'Hero')}>
        <PageHeader
          title={<Editable path="blog.hero.title">{copy.title}</Editable>}
          description={<Editable path="blog.hero.subtitle">{copy.subtitle}</Editable>}
        />
      </div>

      {editing ? (
        // Only in the portal's editor: real buttons that open the portal's blog pages.
        <div className={cn(SITE_WIDE, 'pb-6')}>
          <div className="flex flex-col gap-4 rounded-2xl border border-pv-border bg-pv-card p-5 md:flex-row md:items-center md:justify-between">
            <div className="flex items-start gap-3">
              <span
                aria-hidden
                className={cn('mt-1.5 size-2.5 shrink-0 rounded-full', enabled ? 'bg-emerald-500' : 'bg-pv-muted-fg/40')}
              />
              <div>
                <p className="text-[15px] font-semibold text-pv-fg">{enabled ? 'Your blog is on' : 'Your blog is off'}</p>
                <p className="mt-0.5 text-[13.5px] text-pv-muted-fg">
                  {enabled
                    ? 'Visitors see the published posts below. New posts start as drafts.'
                    : 'Visitors cannot open this page yet. Turn it on when your first post is ready.'}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" data-cms-button="blog-new" className={cn(BAR_BUTTON, 'bg-pv-primary text-white hover:bg-pv-primary/90')}>
                <Plus aria-hidden className="size-4" />
                Write a new post
              </button>
              <button type="button" data-cms-button="blog-list" className={cn(BAR_BUTTON, 'border border-pv-border bg-pv-card text-pv-fg hover:bg-pv-tint')}>
                <FileText aria-hidden className="size-4" />
                All posts and drafts
              </button>
              <button
                type="button"
                data-cms-button={enabled ? 'blog-off' : 'blog-on'}
                className={cn(BAR_BUTTON, 'border border-pv-border bg-pv-card text-pv-fg hover:bg-pv-tint')}
              >
                <Power aria-hidden className="size-4" />
                {enabled ? 'Turn blog off' : 'Turn blog on'}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <section {...cmsSection('blog.posts', 'Posts')} className={cn(SITE_WIDE, 'pt-2')}>
        {posts.length === 0 && !editing ? (
          <EmptyState
            icon={<Newspaper aria-hidden className="size-5" />}
            title={copy.empty_title}
            description={copy.empty_text}
          />
        ) : (
          // In the editor the bar above adds posts and each card opens its own editor, so no list handles here.
          <ul
            className={cn('grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:gap-5', editing && 'min-h-24 pb-8')}
          >
            {editing && posts.length === 0 ? (
              <li className="col-span-full rounded-2xl border border-dashed border-pv-border px-6 py-8 text-center text-[14px] text-pv-muted-fg">
                No published posts yet. Visitors would see:{' '}
                <Editable path="blog.hero.empty_title">{copy.empty_title}</Editable>.{' '}
                <Editable path="blog.hero.empty_text">{copy.empty_text}</Editable>
              </li>
            ) : null}
            {posts.map((post) => (
              <li key={post.id} className="flex">
                {editing ? <EditablePostCard post={post} /> : <PostCard post={post} copy={copy} />}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function PostImage({ src }: { src: string | null }) {
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element -- operator-supplied hosts
    <img src={src} alt="" loading="lazy" className="aspect-[16/10] w-full rounded-xl bg-pv-muted object-cover" />
  ) : (
    <div aria-hidden className="grid aspect-[16/10] w-full place-items-center rounded-xl bg-pv-tint text-pv-primary">
      <Newspaper className="size-6" />
    </div>
  );
}

function PostCard({ post, copy }: { post: BlogPostSummary; copy: BlogCopy }) {
  const meta = metaLine(post);
  return (
    <Link href={`/blog/${post.slug}`} className={cn(CARD_INTERACTIVE, 'group flex w-full flex-col p-3')}>
      <PostImage src={post.featuredImageUrl} />
      <div className="flex flex-1 flex-col px-2 pb-2 pt-4">
        {post.category ? (
          <p className="text-xs font-semibold uppercase tracking-[0.06em] text-pv-primary">{post.category}</p>
        ) : null}
        {meta ? <p className="mt-1 text-xs text-pv-muted-fg">{meta}</p> : null}
        <h2 className="mt-1.5 text-[17px] font-semibold leading-snug tracking-[-0.01em] text-pv-fg">{post.title}</h2>
        {post.excerpt ? (
          <p className="mt-2 line-clamp-3 text-[14px] leading-relaxed text-pv-muted-fg">{post.excerpt}</p>
        ) : null}
        <span className="mt-auto inline-flex items-center gap-1.5 pt-4 text-[13px] font-medium text-pv-link">
          {copy.read_more}
          <ArrowRight
            aria-hidden
            className="size-3.5 transition-transform duration-200 ease-out group-hover:translate-x-0.5 motion-reduce:transition-none"
          />
        </span>
      </div>
    </Link>
  );
}

/** The same card in the editor: the whole card opens the post in the portal's post editor, where everything about it is changed. */
function EditablePostCard({ post }: { post: BlogPostSummary }) {
  const meta = metaLine(post);
  return (
    <div
      role="button"
      tabIndex={0}
      data-cms-button={`edit-post:${post.id}`}
      className={cn(CARD_INTERACTIVE, 'group relative flex w-full cursor-pointer flex-col p-3 text-left')}
    >
      <PostImage src={post.featuredImageUrl} />
      <span className="absolute right-5 top-5 inline-flex items-center gap-1.5 rounded-full bg-pv-primary px-3 py-1.5 text-[13px] font-medium text-white opacity-0 shadow-md transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
        <Pencil aria-hidden className="size-3.5" />
        Edit post
      </span>
      <div className="flex flex-1 flex-col px-2 pb-2 pt-4">
        {post.category ? (
          <p className="text-xs font-semibold uppercase tracking-[0.06em] text-pv-primary">{post.category}</p>
        ) : null}
        {meta ? <p className="mt-1 text-xs text-pv-muted-fg">{meta}</p> : null}
        <h2 className="mt-1.5 text-[17px] font-semibold leading-snug tracking-[-0.01em] text-pv-fg">{post.title}</h2>
        {post.excerpt ? <p className="mt-2 text-[14px] leading-relaxed text-pv-muted-fg">{post.excerpt}</p> : null}
        <span className="mt-auto inline-flex items-center gap-1.5 pt-4 text-[13px] font-medium text-pv-link">
          Edit post
          <ArrowRight aria-hidden className="size-3.5" />
        </span>
      </div>
    </div>
  );
}

/* ────────────────────────────── article ─────────────────────────────────── */

/** The reading measure: wide enough for an image, narrow enough for prose. */
const COLUMN = 'mx-auto w-full max-w-[720px]';

export function BlogArticleV2({
  post,
  copy = BLOG_COPY,
  editing = false,
}: {
  post: BlogPostFull;
  copy?: BlogCopy;
  editing?: boolean;
}) {
  const meta = metaLine(post);
  const blocks = htmlToBlocks(post.content);
  const row = `table:blog_posts.${post.id}`;

  return (
    <article {...cmsSection('blog.post', 'Post')} {...(editing ? cmsAction('blog-back', 'Back to all posts', 'tr') : {})} className={cn(SITE_CONTAINER, 'pv2-enter pt-8 md:pt-12')}>
      <div className={COLUMN}>
        <Link
          href="/blog"
          className="-ml-2 inline-flex min-h-11 items-center gap-1.5 rounded-full px-2 text-sm text-pv-muted-fg transition-colors duration-200 hover:text-pv-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pv-primary/30 motion-reduce:transition-none"
        >
          <ArrowLeft aria-hidden className="size-4" />
          <Editable path="blog.hero.back">{copy.back}</Editable>
        </Link>

        <header
          className="mt-4"
          {...(editing
            ? cmsFields('post SEO', [
                { path: `${row}.meta_title`, label: 'Title in Google (leave empty to use the post title)', value: post.metaTitle ?? '' },
                { path: `${row}.meta_description`, label: 'Description in Google', value: post.metaDescription ?? '', long: true },
              ])
            : {})}
        >
          {post.category ? (
            <p className="text-xs font-semibold uppercase tracking-[0.06em] text-pv-primary">{post.category}</p>
          ) : null}
          <h1 className="text-[32px] font-bold leading-[1.1] tracking-[-0.035em] text-pv-fg md:text-[44px]">
            {editing ? <Editable path={`${row}.title`}>{post.title}</Editable> : post.title}
          </h1>
          {meta ? <p className="mt-3 text-sm text-pv-muted-fg">{meta}</p> : null}
          {editing ? (
            <p className="mt-3 text-sm text-pv-muted-fg">
              Summary on the blog page:{' '}
              <Editable path={`${row}.excerpt`} placeholder="A short summary for the blog page">
                {post.excerpt ?? ''}
              </Editable>
            </p>
          ) : null}
        </header>
      </div>

      {post.featuredImageUrl || editing ? (
        <div {...(editing ? cmsImage(`${row}.featured_image_url`, post.featuredImageUrl ?? '') : {})} className="mx-auto mt-8 w-full max-w-[960px]">
          {post.featuredImageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- operator-supplied hosts
            <img
              src={post.featuredImageUrl}
              alt=""
              className="aspect-[16/9] w-full rounded-2xl border border-pv-border bg-pv-muted object-cover"
            />
          ) : (
            <div aria-hidden className="grid aspect-[16/9] w-full place-items-center rounded-2xl bg-pv-tint text-pv-primary">
              <Newspaper className="size-8" />
            </div>
          )}
        </div>
      ) : null}

      <div className={cn(COLUMN, 'mt-8 md:mt-10')} {...(editing ? cmsRich(`${row}.content`, post.content, 'post') : {})}>
        {editing && blocks.length === 0 ? (
          <p className="text-[16px] italic text-pv-muted-fg">Nothing written yet. Use &ldquo;Edit post&rdquo; to write it.</p>
        ) : null}
        {blocks.map((block, index) => (
          <ArticleBlock key={index} block={block} />
        ))}
      </div>
    </article>
  );
}

/** One block of the body. Spacing lives on each block so the first never pushes the column down. */
export function ArticleBlock({ block }: { block: PostBlock }) {
  switch (block.kind) {
    case 'heading':
      return block.level === 2 ? (
        <h2 className="mb-3 mt-10 text-[24px] font-bold leading-[1.2] tracking-[-0.025em] text-pv-fg first:mt-0">
          {block.text}
        </h2>
      ) : (
        <h3 className="mb-2 mt-8 text-[19px] font-semibold leading-snug tracking-[-0.015em] text-pv-fg first:mt-0">
          {block.text}
        </h3>
      );
    case 'paragraph':
      return <p className="mb-5 text-[16px] leading-[1.75] text-pv-fg/85 md:text-[17px]">{block.text}</p>;
    case 'list': {
      const ListTag = block.ordered ? 'ol' : 'ul';
      return (
        <ListTag
          className={cn(
            'mb-6 space-y-2 pl-6 text-[16px] leading-[1.7] text-pv-fg/85 marker:text-pv-muted-fg md:text-[17px]',
            block.ordered ? 'list-decimal' : 'list-disc',
          )}
        >
          {block.items.map((item, index) => (
            <li key={index} className="pl-1">
              {item}
            </li>
          ))}
        </ListTag>
      );
    }
    case 'quote':
      return (
        <blockquote className="my-8 border-l-2 border-pv-primary pl-5">
          {block.paragraphs.map((text, index) => (
            <p key={index} className="text-[18px] font-medium leading-[1.6] text-pv-fg [&+p]:mt-3">
              {text}
            </p>
          ))}
        </blockquote>
      );
    case 'code':
      return (
        <pre className="mb-6 overflow-x-auto rounded-xl border border-pv-border bg-pv-muted p-4 font-mono text-[13px] leading-relaxed text-pv-fg">
          <code>{block.text}</code>
        </pre>
      );
    case 'image':
      return (
        // eslint-disable-next-line @next/next/no-img-element -- operator-supplied hosts
        <img
          src={block.src}
          alt={block.alt}
          loading="lazy"
          className="my-8 w-full rounded-xl border border-pv-border bg-pv-muted object-cover"
        />
      );
    case 'rule':
      return <hr className="my-10 border-pv-border" />;
  }
}
