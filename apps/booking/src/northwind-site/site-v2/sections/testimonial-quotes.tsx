'use client';

import { Skeleton } from '@nw/components/ui/skeleton';
import { useTestimonials } from '@nw/hooks/use-testimonials';
import { cmsItem, cmsList } from '@nw/lib/cms/editable';
import type { TestimonialItem } from '@nw/lib/cms/types';
import { cn } from '@nw/lib/utils';
import { CARD } from '@nw/site-v2/kit';
import { TestimonialCard } from '@nw/site-v2/sections/testimonial-card';

/** The band is a two-up grid; more quotes than that belong on /reviews. */
const VISIBLE = 2;

/**
 * The live half of the v2 testimonial band. Same data and rules as v1
 * (`components/sections/testimonial-quotes.tsx`): seeded by the server, kept
 * live by `useTestimonials`, and no real quotes means no quotes.
 *
 * In the editor every review is shown, each with a Remove handle and the grid
 * with "Add review", because this is where the operator manages them. The
 * ones past the first two are marked: they show on the Reviews page only.
 */
export function TestimonialQuotes({ seed, editing = false }: { seed: TestimonialItem[] | null; editing?: boolean }) {
  const { testimonials, isLoading } = useTestimonials(seed, editing);

  if (isLoading) {
    return (
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2" aria-hidden>
        {Array.from({ length: VISIBLE }, (_, index) => (
          <div key={index} className={`${CARD} flex flex-col gap-4 p-6`}>
            <Skeleton className="h-4 w-24 bg-pv-tint" />
            <Skeleton className="h-16 w-full bg-pv-tint" />
            <Skeleton className="h-9 w-40 bg-pv-tint" />
          </div>
        ))}
      </div>
    );
  }

  if (testimonials.length === 0 && !editing) return null;

  const shown = editing ? testimonials : testimonials.slice(0, VISIBLE);

  return (
    <div
      {...(editing ? cmsList('table:testimonials', 'review') : {})}
      className={cn('grid grid-cols-1 gap-4 md:grid-cols-2', editing && 'min-h-24 pb-6')}
    >
      {editing && shown.length === 0 ? (
        <p className="col-span-full rounded-2xl border border-dashed border-pv-border px-6 py-8 text-center text-[14px] text-pv-muted-fg">
          No reviews yet. Add your first one below.
        </p>
      ) : null}
      {shown.map((testimonial, index) => (
        <div key={testimonial.id} {...(editing ? cmsItem(testimonial.id) : {})} className="relative">
          <TestimonialCard
            quote={testimonial.quote}
            author={testimonial.author}
            rowId={testimonial.id}
            stars={testimonial.stars}
            source={testimonial.source}
            className={cn(editing && index >= VISIBLE && 'opacity-60')}
          />
          {editing && index >= VISIBLE ? (
            <span className="pointer-events-none absolute bottom-3 right-4 text-[11px] font-medium text-pv-muted-fg">
              Shows on the Reviews page
            </span>
          ) : null}
        </div>
      ))}
    </div>
  );
}
