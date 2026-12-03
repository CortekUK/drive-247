import { cmsSection } from '@nw/lib/cms/editable';
import { isEditMode, loadPageSections, loadPromotions, loadSection, loadSitePromoCodes } from '@nw/lib/cms/server';
import { cn } from '@nw/lib/utils';
import { PROMO_CODES, PromoCodesSection } from '@nw/site-v2/sections/promo-codes-section';
import { PromotionsGrid } from '@nw/site-v2/sections/promotions-grid';
import { SITE_WIDE } from '@nw/site-v2/kit';

/**
 * Northwind booking site v2: the offers and the promo codes.
 * The `promotions` table for the offer cards, `promotions / empty_state` for
 * the empty case, and the codes the operator ticked "Show on my website" for.
 */
export async function PromotionsListSection() {
  const [seed, sections, codes, codesCopy, editing] = await Promise.all([
    loadPromotions(),
    loadPageSections('promotions'),
    loadSitePromoCodes(),
    loadSection('promotions', 'promo_codes', PROMO_CODES),
    isEditMode(),
  ]);
  const codesShown = codes.length > 0 && !codesCopy.hidden;

  return (
    <div className={cn(SITE_WIDE, 'pt-4')}>
      <section id="offers" {...cmsSection('promotions.empty_state', 'Offers')}>
        <PromotionsGrid seed={seed} sectionsSeed={sections} codesShown={codesShown} editing={editing} />
      </section>

      <PromoCodesSection />
    </div>
  );
}
