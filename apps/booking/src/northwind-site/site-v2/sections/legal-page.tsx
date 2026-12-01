import Link from 'next/link';

import { Editable, cmsFields, cmsLink, cmsRich, cmsSection } from '@nw/lib/cms/editable';
import { htmlToBlocks } from '@nw/lib/cms/html';
import { isEditMode, loadSection } from '@nw/lib/cms/server';
import type { CmsPageSlug } from '@nw/lib/cms/types';
import { cn } from '@nw/lib/utils';
import { PageHeader, SITE_WIDE } from '@nw/site-v2/kit';

/**
 * Northwind booking site v2 — Privacy Policy and Terms & Conditions.
 *
 * Same source and the same safety rule as the current page
 * (`components/sections/legal-page.tsx`): the portal's rich text goes through
 * `htmlToParagraphs`, never `dangerouslySetInnerHTML`, because the portal does
 * not sanitise on write and this page is public. An unpublished policy says so
 * plainly rather than inventing one.
 *
 * The body is a single readable column (720px) on the page itself, like a
 * printed policy, with the way to ask about it at the foot.
 */

const EMPTY = {
  title: '',
  last_updated: '',
  content: '',
  updated_label: 'Last updated',
  empty_text: 'This page has not been published yet. Please contact us if you need a copy.',
  question: 'Questions about this page?',
  link_text: 'Contact us',
  link: '/contact',
};

/** "2026-09-08" -> "8 September 2026", and anything unparseable is dropped. */
function formatDate(value: string): string | null {
  const trimmed = value.trim();
  if (trimmed === '') return null;
  const date = new Date(trimmed);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }).format(date);
}

export async function LegalPage({
  slug,
  sectionKey,
  fallbackTitle,
}: {
  slug: Extract<CmsPageSlug, 'privacy' | 'terms'>;
  sectionKey: string;
  fallbackTitle: string;
}) {
  const [legal, editing] = await Promise.all([loadSection(slug, sectionKey, EMPTY), isEditMode()]);
  const base = `${slug}.${sectionKey}`;

  const title = legal.title.trim() || fallbackTitle;
  const updated = formatDate(legal.last_updated);
  const blocks = htmlToBlocks(legal.content);
  const link = legal.link.trim() || '/contact';

  return (
    <article {...cmsSection(base, 'Page')}>
      <PageHeader
        title={<Editable path={`${base}.title`}>{title}</Editable>}
        meta={
          updated || editing ? (
            <span
              {...(editing
                ? cmsFields('date', [
                    {
                      path: `${base}.last_updated`,
                      label: 'Last updated (for example 2026-12-01)',
                      value: legal.last_updated,
                      placeholder: 'YYYY-MM-DD',
                    },
                  ])
                : {})}
            >
              <Editable path={`${base}.updated_label`}>{legal.updated_label}</Editable> {updated ?? 'not set'}
            </span>
          ) : undefined
        }
      />
      <div className={cn(SITE_WIDE, 'pb-16 md:pb-28')}>
        <div className="max-w-[720px]" {...(editing ? cmsRich(`${base}.content`, legal.content, fallbackTitle.toLowerCase()) : {})}>
          {blocks.length > 0 ? (
            <div className="flex flex-col gap-5">
              {blocks.map((block, index) =>
                block.kind === 'heading' ? (
                  block.level === 2 ? (
                    <h2 key={index} className="mt-4 text-[22px] font-extrabold tracking-[-0.03em] text-pv-fg md:text-[24px]">
                      {block.text}
                    </h2>
                  ) : (
                    <h3 key={index} className="mt-2 text-[18px] font-bold tracking-[-0.02em] text-pv-fg">
                      {block.text}
                    </h3>
                  )
                ) : block.kind === 'list' ? (
                  block.ordered ? (
                    <ol key={index} className="ml-5 flex list-decimal flex-col gap-2 text-[16px] leading-[1.8] text-pv-fg/85">
                      {block.items.map((item, i) => <li key={i}>{item}</li>)}
                    </ol>
                  ) : (
                    <ul key={index} className="ml-5 flex list-disc flex-col gap-2 text-[16px] leading-[1.8] text-pv-fg/85">
                      {block.items.map((item, i) => <li key={i}>{item}</li>)}
                    </ul>
                  )
                ) : (
                  <p key={index} className="text-[16px] leading-[1.8] text-pv-fg/85">
                    {block.text}
                  </p>
                ),
              )}
            </div>
          ) : (
            <p className="text-[16px] leading-relaxed text-pv-muted-fg">
              {editing ? (
                <span className="italic">Nothing written yet. Use &ldquo;Edit {fallbackTitle.toLowerCase()}&rdquo; to write it.</span>
              ) : (
                legal.empty_text
              )}
            </p>
          )}
        </div>
        <div className="max-w-[720px]">
          {editing ? (
            <p className="mt-6 text-[14px] text-pv-muted-fg">
              When there is nothing written, visitors see:{' '}
              <Editable path={`${base}.empty_text`}>{legal.empty_text}</Editable>
            </p>
          ) : null}
          <p className="mt-12 border-t border-pv-border pt-6 text-[14.5px] text-pv-muted-fg">
            <Editable path={`${base}.question`}>{legal.question}</Editable>{' '}
            <Link
              href={link}
              {...cmsLink(`${base}.link`, link)}
              className="font-semibold text-pv-fg underline decoration-pv-border underline-offset-4 hover:decoration-pv-fg"
            >
              <Editable path={`${base}.link_text`}>{legal.link_text}</Editable>
            </Link>
          </p>
        </div>
      </div>
    </article>
  );
}
