import { Editable, cmsHide, cmsSection } from '@nw/lib/cms/editable';
import { isEditMode, loadSection, loadTestimonials } from '@nw/lib/cms/server';
import { cn } from '@nw/lib/utils';
import { loadHomeContent } from '@nw/site-v2/home-content-loader';
import { SITE_WIDE, SiteHeading } from '@nw/site-v2/kit';

import { TestimonialQuotes } from '@nw/site-v2/sections/testimonial-quotes';

/**
 * Northwind booking site v2 — the two-up review band (home, about, fleet).
 * Quotes from the `testimonials` table, heading and line from
 * `home / testimonials_header` (defaults in `home-content.ts`). No quotes
 * means no band, heading included, except in the editor, where the reviews
 * can be added, edited and removed in place.
 *
 * `home` gives the band its "Hide section" handle. Hiding it there hides it on
 * the home page only; the About and Fleet pages keep theirs.
 */
export async function TestimonialsSection({ home = false, page }: { home?: boolean; page?: 'about' | 'fleet' } = {}) {
  const [{ reviews }, seed, editing, own] = await Promise.all([
    loadHomeContent(),
    loadTestimonials(),
    isEditMode(),
    page ? loadSection(page, 'testimonials_header', { title: '', subtitle: '', hidden: false }) : Promise.resolve(null),
  ]);
  // Another page keeps its own heading at `<page>.testimonials_header`; blanks show the home page's.
  const base = page ? `${page}.testimonials_header` : 'home.testimonials_header';
  const title = own?.title?.trim() || reviews.title;
  const subtitle = own?.subtitle?.trim() || reviews.subtitle;
  const hidden = page ? !!own?.hidden : home && reviews.hidden;

  if ((seed?.length ?? 0) === 0 && !editing) return null;
  if (hidden && !editing) return null;

  return (
    <section
      {...cmsSection(base, 'Reviews')}
      {...(home || page ? cmsHide(`${base}.hidden`, hidden) : {})}
      className={cn(SITE_WIDE, 'pt-20 md:pt-28')}
    >
      <SiteHeading
        title={<Editable path={`${base}.title`}>{title}</Editable>}
        description={<Editable path={`${base}.subtitle`}>{subtitle}</Editable>}
      />
      <div data-reveal className="mt-10">
        <TestimonialQuotes seed={seed} editing={editing} />
      </div>
    </section>
  );
}
