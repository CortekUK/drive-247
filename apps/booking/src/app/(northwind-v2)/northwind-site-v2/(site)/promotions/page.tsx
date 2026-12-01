import { Editable, cmsSection } from '@nw/lib/cms/editable';
import { pageMetadata } from '@nw/lib/cms/metadata';
import { loadSection } from '@nw/lib/cms/server';
import { PatternHero } from '@nw/site-v2/sections/pattern-hero';
import { HomeCta } from '@nw/site-v2/sections/home-cta';
import { PromotionsListSection } from '@nw/site-v2/sections/promotions-list-section';
import { ScrollReveal } from '@nw/site-v2/sections/scroll-reveal';

/**
 * Northwind booking site v2 — /promotions: the offers running now, how to use
 * one, and the small print. The headline is plain on purpose — a renter is
 * here to see what is cheaper, not to be sold to. The offers rise over the
 * opening's curved edge.
 */

export function generateMetadata() {
  return pageMetadata('promotions', 'Promotions');
}

export default async function PromotionsPage() {
  const hero = await loadSection('promotions', 'hero', {
    title: 'Offers and deals',
    subtitle: 'Our current discounts on cars, with the dates each one runs until.',
  });
  return (
    <>
      <ScrollReveal />
      <PatternHero
        cms={cmsSection('promotions.hero', 'Hero')}
        title={<Editable path="promotions.hero.title">{hero.title}</Editable>}
        description={<Editable path="promotions.hero.subtitle">{hero.subtitle}</Editable>}
      />
      <div className="relative -mt-16 sm:-mt-24 lg:-mt-36">
        <PromotionsListSection />
      </div>
      <HomeCta page="promotions" />
    </>
  );
}
