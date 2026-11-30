import { Check } from 'lucide-react-nw';

import { Editable, cmsHide, cmsItem, cmsList, cmsSection } from '@nw/lib/cms/editable';
import { loadSection } from '@nw/lib/cms/server';
import { cn } from '@nw/lib/utils';
import { loadHomeContent } from '@nw/site-v2/home-content-loader';
import { StartBookingButton } from '@nw/site-v2/sections/start-booking';

/**
 * Northwind booking site v2 — the home page's last word: edge to edge, the
 * page fading into the brand tint, the question and one button centred. The tint runs on under the footer's
 * skyline (site-footer.tsx), so the call to action and the footer read as one
 * closing scene with no gap between them.
 *
 * Every word is the operator's to edit in place (`home / home_cta_v2`,
 * defaults in `home-content.ts`), and the promises under the button (their
 * cancellation terms, say) can be added and removed there. On the home page
 * the section can be hidden.
 *
 * Other pages close with the same scene (`page`). A page that has its own
 * closing call to action in the CMS (About's `about / final_cta`) puts its
 * heading, line and tagline here, each editable in place; whatever it leaves
 * empty falls back to the home page's.
 */
const PAGE_CTA = {
  about: { slug: 'about', key: 'final_cta' },
} as const;

export async function HomeCta({
  page,
  onTint = false,
}: { page?: keyof typeof PAGE_CTA; onTint?: boolean } = {}) {
  const [{ cta, editing }, own] = await Promise.all([
    loadHomeContent(),
    page
      ? loadSection(PAGE_CTA[page].slug, PAGE_CTA[page].key, { title: '', description: '', tagline: '' })
      : Promise.resolve(null),
  ]);
  const ownPath = page ? `${PAGE_CTA[page].slug}.${PAGE_CTA[page].key}` : null;
  const title = own?.title?.trim() ?? '';
  const description = own?.description?.trim() ?? '';
  const tagline = own?.tagline?.trim() ?? '';

  const onHome = !page;
  if (onHome && cta.hidden && !editing) return null;

  // Kept with their STORED index: the editor writes back by position.
  const promises = cta.trust_points
    .map((point, index) => ({ point, index }))
    .filter(({ point }) => editing || point.trim() !== '');

  return (
    <section
      {...cmsSection(ownPath ?? 'home.home_cta_v2', 'Call to action')}
      {...(onHome ? cmsHide('home.home_cta_v2.hidden', cta.hidden) : {})}
      aria-labelledby="cta-title"
      className={cn(
        'relative isolate overflow-hidden px-5 pt-20 text-center md:pt-28',
        // On a page whose sections already sit on the tint (About), the scene
        // carries on in it with no gap; elsewhere it fades in from the page.
        onTint ? 'bg-pv-tint' : 'mt-20 bg-gradient-to-b from-transparent via-pv-tint/60 to-pv-tint md:mt-28',
        // Pulled down under the footer by its top margin plus the skyline's height
        // (both in site-footer.tsx), and padded by the same, so the hills sit on the tint.
        'mb-[calc(-4rem-max(130px,16.67vw))] pb-[calc(4rem+max(130px,16.67vw)-8px)]',
        'md:mb-[calc(-6rem-max(130px,16.67vw))] md:pb-[calc(6rem+max(130px,16.67vw)+40px)]',
      )}
    >
      <div data-reveal>
      <h2
        id="cta-title"
        className="mx-auto max-w-4xl text-[38px] font-extrabold leading-[1.02] tracking-[-0.05em] text-pv-fg [text-wrap:balance] sm:text-[54px] lg:text-[68px]"
      >
        {ownPath && title ? (
          <Editable path={`${ownPath}.title`}>{title}</Editable>
        ) : onHome ? (
          <Editable path="home.home_cta_v2.title">{cta.title}</Editable>
        ) : (
          cta.title
        )}
      </h2>
      <p className="mx-auto mt-5 max-w-xl text-[17px] leading-relaxed text-pv-muted-fg [text-wrap:balance] md:text-[20px]">
        {ownPath && description ? (
          <Editable path={`${ownPath}.description`}>{description}</Editable>
        ) : onHome ? (
          <Editable path="home.home_cta_v2.description">{cta.description}</Editable>
        ) : (
          cta.description
        )}
      </p>

      <StartBookingButton className="mt-9 h-14 px-8 text-[16px]">
        {onHome ? <Editable path="home.home_cta_v2.button">{cta.button}</Editable> : cta.button}
      </StartBookingButton>

      {ownPath && tagline ? (
        <p className="mt-5 flex items-center justify-center gap-1.5 text-[14px] md:text-[15px] text-pv-muted-fg">
          <Check aria-hidden className="size-3.5 shrink-0 text-pv-primary" strokeWidth={3} />
          <Editable path={`${ownPath}.tagline`}>{tagline}</Editable>
        </p>
      ) : promises.length > 0 || (onHome && editing) ? (
        <ul
          {...(onHome && editing ? cmsList('home.home_cta_v2.trust_points', 'promise', cta.trust_points, 'New promise') : {})}
          className={cn(
            'mt-5 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-[14px] md:text-[15px] text-pv-muted-fg',
            onHome && editing && 'min-h-8 pb-6',
          )}
        >
          {promises.map(({ point, index }) => (
            <li key={index} {...(onHome && editing ? cmsItem(index) : {})} className="inline-flex items-center gap-1.5">
              <Check aria-hidden className="size-3.5 shrink-0 text-pv-primary" strokeWidth={3} />
              {onHome ? (
                <Editable path={`home.home_cta_v2.trust_points.${index}`} placeholder="Promise">
                  {point}
                </Editable>
              ) : (
                point
              )}
            </li>
          ))}
        </ul>
      ) : null}
      </div>
    </section>
  );
}
