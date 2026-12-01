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
 * empty case, and `promotions / terms` for the small print. The terms show once written,
 * and only while an offer or promo code is on the site: rules for using an
 * offer mean nothing on a page that says there are none. The editor always
 * shows them, so the operator can write them ahead of the next offer.
 */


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

  // In the editor, why a box visitors cannot see is hidden from them (a hidden box says so itself).
  const offNote = 'Visitors see this while an offer or promo code is on your website.';
  const termsNote = !running ? offNote : 'Visitors see this once it has a title and at least one term.';

  return (
    <div className={cn(SITE_WIDE, 'pt-4')}>
      <section id="offers" {...cmsSection('promotions.empty_state', 'Offers')}>
        <PromotionsGrid seed={seed} sectionsSeed={sections} />
      </section>

      <PromoCodesSection />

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
