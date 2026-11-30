import { Editable, cmsHide, cmsSection } from '@nw/lib/cms/editable';
import { isEditMode, loadTestimonials } from '@nw/lib/cms/server';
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
export async function TestimonialsSection({ home = false }: { home?: boolean } = {}) {
  const [{ reviews }, seed, editing] = await Promise.all([loadHomeContent(), loadTestimonials(), isEditMode()]);

  if ((seed?.length ?? 0) === 0 && !editing) return null;
  if (home && reviews.hidden && !editing) return null;

  return (
    <section
      {...cmsSection('home.testimonials_header', 'Reviews')}
      {...(home ? cmsHide('home.testimonials_header.hidden', reviews.hidden) : {})}
      className={cn(SITE_WIDE, 'pt-20 md:pt-28')}
    >
      <SiteHeading
        title={<Editable path="home.testimonials_header.title">{reviews.title}</Editable>}
        description={<Editable path="home.testimonials_header.subtitle">{reviews.subtitle}</Editable>}
      />
      <div data-reveal className="mt-10">
        <TestimonialQuotes seed={seed} editing={editing} />
      </div>
    </section>
  );
}
