import { cmsSection } from '@nw/lib/cms/editable';
import { loadPageSections, loadPromotions } from '@nw/lib/cms/server';
import { cn } from '@nw/lib/utils';
import { PromoCodesSection } from '@nw/site-v2/sections/promo-codes-section';
import { PromotionsGrid } from '@nw/site-v2/sections/promotions-grid';
import { SITE_WIDE } from '@nw/site-v2/kit';

/**
 * Northwind booking site v2: the offers and the promo codes.
 * The `promotions` table for the offer cards, `promotions / empty_state` for
 * the empty case, and the codes the operator ticked "Show on my website" for.
 */
export async function PromotionsListSection() {
  const [seed, sections] = await Promise.all([loadPromotions(), loadPageSections('promotions')]);

  return (
    <div className={cn(SITE_WIDE, 'pt-4')}>
      <section id="offers" {...cmsSection('promotions.empty_state', 'Offers')}>
        <PromotionsGrid seed={seed} sectionsSeed={sections} />
      </section>

      <PromoCodesSection />
    </div>
  );
}
