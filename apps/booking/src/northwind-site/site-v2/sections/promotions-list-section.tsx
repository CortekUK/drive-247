import { DEFAULT_PROMOTIONS_TERMS } from '@nw/lib/cms/defaults';
import { Editable, cmsGhost, cmsHide, cmsItem, cmsList, cmsSection } from '@nw/lib/cms/editable';
import { getSection } from '@nw/lib/cms/merge';
import { isEditMode, loadPageSections, loadPromotions, loadSitePromoCodes } from '@nw/lib/cms/server';
import { cn } from '@nw/lib/utils';
import { PromoCodesSection } from '@nw/site-v2/sections/promo-codes-section';
import { PromotionsGrid } from '@nw/site-v2/sections/promotions-grid';
import { CARD, SITE_WIDE, SiteHeading } from '@nw/site-v2/kit';

/**
 * Northwind booking site v2 — the offers, their steps and their small print.
 * Same sources as the current section (`components/sections/promotions-list-section.tsx`):
 * the `promotions` table for the cards, `promotions / empty_state` for the
 * empty case, `promotions / how_it_works` for how to use an offer, and
 * `promotions / terms` for the small print. The steps show once there are at
 * least two (one step is not a process), the terms once written — and both
 * only while an offer is running: rules for using an offer mean nothing on a
 * page that says there are none. The editor always shows them, so the
 * operator can still write them ahead of the next offer.
 */

type Step = { number?: string; title?: string; description?: string };
const EMPTY_HOW = { title: '', subtitle: '', steps: [] as Step[], hidden: false };

export async function PromotionsListSection() {
  const [seed, sections, editing, codes] = await Promise.all([
    loadPromotions(),
    loadPageSections('promotions'),
    isEditMode(),
    loadSitePromoCodes(),
  ]);

  const terms = getSection(sections, 'terms', { ...DEFAULT_PROMOTIONS_TERMS, hidden: false });
  const termsTitle = terms.title.trim();
  // An offer card or a promo code visitors can use today.
  const running = (seed?.items.length ?? 0) > 0 || codes.some((promo) => !promo.startsOn);
  const termsLive = running && !terms.hidden && termsTitle !== '' && terms.terms.length > 0;
  const showTerms = editing || termsLive;

  const how = getSection(sections, 'how_it_works', EMPTY_HOW);
  // Kept with their STORED index: the editor writes back by position.
  const steps = (how.steps ?? [])
    .map((step, index) => ({ ...step, index }))
    .filter((step) => (step.title ?? '').trim() !== '');
  const stepsLive = running && !how.hidden && steps.length >= 2;
  const showSteps = editing || stepsLive;
  // In the editor, why a box visitors cannot see is hidden from them (a hidden box says so itself).
  const offNote = 'Visitors see this while an offer or promo code is on your website.';
  const stepsNote = !running ? offNote : 'Visitors see this once it has at least 2 steps.';
  const termsNote = !running ? offNote : 'Visitors see this once it has a title and at least one term.';

  return (
    <div className={cn(SITE_WIDE, 'pt-4')}>
      <section id="offers" {...cmsSection('promotions.empty_state', 'Offers')}>
        <PromotionsGrid seed={seed} sectionsSeed={sections} />
      </section>

      <PromoCodesSection />

      {showSteps ? (
        <section
          {...cmsSection('promotions.how_it_works', 'How it works')}
          {...cmsHide('promotions.how_it_works.hidden', !!how.hidden)}
          className="pt-20 md:pt-28"
        >
          {editing && !how.hidden && !stepsLive ? (
            <p {...cmsGhost(true, stepsNote)} className="mb-4 text-center text-[12.5px] italic text-pv-muted-fg">
              {stepsNote}
            </p>
          ) : null}
          <SiteHeading
            title={<Editable path="promotions.how_it_works.title">{how.title.trim() || 'How it works'}</Editable>}
            description={
              how.subtitle.trim() || editing ? (
                <Editable path="promotions.how_it_works.subtitle" placeholder="A short line under the title">
                  {how.subtitle}
                </Editable>
              ) : undefined
            }
          />
          <ol
            data-reveal-group
            {...(editing ? cmsList('promotions.how_it_works.steps', 'step', how.steps ?? [], { number: '', title: 'New step', description: '' }) : {})}
            className={cn('mt-10 grid gap-4 lg:gap-5', steps.length >= 3 ? 'md:grid-cols-3' : 'md:grid-cols-2', editing && 'pb-6')}
          >
            {(editing ? (how.steps ?? []).map((step, index) => ({ ...step, index })) : steps).map((step, position) => (
              <li key={step.index} {...(editing ? cmsItem(step.index) : {})} className={cn(CARD, 'flex flex-col gap-4 p-6')}>
                <span className="grid size-10 place-items-center rounded-full bg-pv-fg text-[15px] font-bold text-pv-bg">
                  {position + 1}
                </span>
                <div>
                  <h3 className="text-[19px] font-bold tracking-[-0.02em] text-pv-fg">
                    <Editable path={`promotions.how_it_works.steps.${step.index}.title`} placeholder="Step title">
                      {step.title}
                    </Editable>
                  </h3>
                  {(step.description ?? '').trim() !== '' || editing ? (
                    <p className="mt-2 text-[14.5px] leading-relaxed text-pv-muted-fg">
                      <Editable path={`promotions.how_it_works.steps.${step.index}.description`} placeholder="What happens in this step">
                        {step.description}
                      </Editable>
                    </p>
                  ) : null}
                </div>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      {showTerms ? (
        <section
          {...cmsSection('promotions.terms', 'Terms')}
          {...cmsHide('promotions.terms.hidden', !!terms.hidden)}
          className="mx-auto max-w-3xl pt-16 md:pt-20"
        >
          {editing && !terms.hidden && !termsLive ? (
            <p {...cmsGhost(true, termsNote)} className="mb-3 text-[12.5px] italic text-pv-muted-fg">
              {termsNote}
            </p>
          ) : null}
          <h2 className="text-[15px] font-bold text-pv-fg">
            <Editable path="promotions.terms.title" placeholder="Offer terms">
              {termsTitle}
            </Editable>
          </h2>
          <ul {...(editing ? cmsList('promotions.terms.terms', 'line', terms.terms, 'New term') : {})} className={cn('mt-3 flex flex-col gap-2', editing && 'pb-6')}>
            {terms.terms.map((term, index) => (
              <li
                key={`${index}-${term.slice(0, 24)}`}
                {...(editing ? cmsItem(index, 'tr') : {})}
                className="flex gap-2.5 text-[14px] leading-relaxed text-pv-muted-fg"
              >
                <span aria-hidden className="mt-[9px] size-1.5 shrink-0 rounded-full bg-pv-muted-fg/50" />
                <span className="min-w-0 flex-1">
                  <Editable path={`promotions.terms.terms.${index}`} placeholder="Type a term here">
                    {term}
                  </Editable>
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
