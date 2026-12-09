import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";

import { ContentCta } from "@/components/content/content-cta";
import { PostArticle, rich } from "@/components/content/post-article";
import { PostCard } from "@/components/content/post-card";
import { PostPoster, posterFor } from "@/components/content/post-poster";
import { ALL_POSTS, DRAFT_POSTS, getPost, isDraftPost } from "@/content/posts";
import { SEO_LINKS } from "@/content/seo-pages";
import { formatDate } from "@/content/types";
import { JsonLd } from "@/components/shared/json-ld";
import { SITE_URL } from "@/lib/constants";
import "@/components/content/content.css";
import "@/components/content/post-article.css";

type Props = { params: Promise<{ slug: string }> };

/* Every post is known at build time; any other address is a 404. */
export const dynamicParams = false;

export function generateStaticParams() {
  return [...ALL_POSTS, ...DRAFT_POSTS].map((post) => ({ slug: post.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const post = getPost((await params).slug);
  if (!post) return {};
  return {
    title: `${post.title} — Drive247`,
    description: post.excerpt,
    alternates: { canonical: `/blog/${post.slug}` },
    // A guide waiting for review opens by its address but stays out of Google.
    ...(isDraftPost(post.slug) ? { robots: { index: false, follow: false } } : {}),
    openGraph: {
      type: "article",
      title: post.title,
      description: post.excerpt,
      publishedTime: post.date,
      images: [{ url: posterFor(post.slug)?.src ?? post.cover.src }],
    },
  };
}

export default async function PostPage({ params }: Props) {
  const post = getPost((await params).slug);
  if (!post) notFound();

  const photo = posterFor(post.slug);
  const others = ALL_POSTS.filter((other) => other.slug !== post.slug);
  const withPhotos = others.filter((other) => posterFor(other.slug));
  const more = (withPhotos.length > 0 ? withPhotos : others).slice(0, 3);

  // The page standard (Google Ads and SEO list, item 23): structured data on every article.
  const url = `${SITE_URL}/blog/${post.slug}`;
  const articleLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Article",
        headline: post.title,
        description: post.excerpt,
        datePublished: post.date,
        dateModified: post.date,
        mainEntityOfPage: url,
        image: `${SITE_URL}${photo?.src ?? post.cover.src}`,
        author: { "@type": "Organization", name: "Drive247", url: SITE_URL },
        publisher: { "@type": "Organization", name: "Drive247", logo: { "@type": "ImageObject", url: `${SITE_URL}/logo-light.png` } },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Drive247", item: SITE_URL },
          { "@type": "ListItem", position: 2, name: post.title, item: url },
        ],
      },
    ],
  };

  return (
    <article className="ar">
      <JsonLd data={articleLd} />
      <div className="ar-top">
        <Link href="/" aria-label="Drive247 home">
          <Image src="/logo-light.png" alt="Drive247" width={855} height={195} className="dark:hidden" priority />
          <Image src="/logo-dark.png" alt="Drive247" width={855} height={195} className="hidden dark:block" priority />
        </Link>
        <Link href="/" className="ar-back">
          <ArrowLeft strokeWidth={2} aria-hidden />
          Back to home
        </Link>
      </div>

      <header className="ar-hero">
        <p className="ar-meta">
          <span className="ar-meta-tag">{post.category}</span>
          <time dateTime={post.date}>{formatDate(post.date)}</time>
          <span>{post.readMinutes} min read</span>
        </p>
        <h1 className="ar-title">{rich(post.display ?? post.title)}</h1>
        <div className="ar-open">
          <div>
            <p className="ar-lead">{post.excerpt}</p>
            <p className="ar-by">By the Drive247 team</p>
          </div>
          {photo && (
            <div className="ar-photo">
              <Image src={photo.src} alt="" fill priority sizes="(min-width: 900px) 58vw, 100vw" style={{ objectPosition: photo.focus }} />
            </div>
          )}
        </div>
      </header>

      <PostArticle body={post.body} />

      <section className="ar-after" aria-labelledby="ar-more-title">
        <h2 id="ar-more-title" className="ar-after-title">
          Keep <em className="ar-cursive">reading</em>
        </h2>
        <div className="ar-after-grid">
          {more.map((other) =>
            posterFor(other.slug) ? <PostPoster key={other.slug} post={other} /> : <PostCard key={other.slug} post={other} />,
          )}
        </div>
        <ContentCta />
        {/* Google Ads and SEO list, item 22: every article links to the search pages. */}
        <nav className="ar-related" aria-label="More from Drive247">
          {SEO_LINKS.map((link) => (
            <Link key={link.href} href={link.href}>
              {link.label}
            </Link>
          ))}
        </nav>
      </section>
    </article>
  );
}
