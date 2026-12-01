import { CalendarClock, Timer } from 'lucide-react-nw';

import { Editable, cmsAction, cmsGhost, cmsHide, cmsItem, cmsList, cmsSection } from '@nw/lib/cms/editable';
import { isEditMode, loadSection, loadSitePromoCodes } from '@nw/lib/cms/server';
import { cn } from '@nw/lib/utils';
import { CARD, SiteHeading } from '@nw/site-v2/kit';
import { PromoCodeCopy } from '@nw/site-v2/sections/promo-code-copy';

export const PROMO_CODES = {
  hidden: false,
  title: 'Promo codes',
  subtitle: 'Type a code at checkout and the discount comes off your total.',
  automatic_label: 'Comes off by itself on rentals of',
  copy: 'Copy',
  copied: 'Copied',
};

/**
 * The promo codes the operator ticked "Show on my website" for in Settings.
 * The codes, discounts and dates come from the portal and are changed there;
 * the words around them are the operator's. Nothing shows when no code is ticked.
 */
export async function PromoCodesSection() {
  const [all, copy, editing] = await Promise.all([
    loadSitePromoCodes(),
    loadSection('promotions', 'promo_codes', PROMO_CODES),
    isEditMode(),
  ]);
  // A code whose first day is still ahead shows in the editor only, faded, with its start date.
  const codes = editing ? all : all.filter((promo) => !promo.startsOn);
  if (!editing && (copy.hidden || codes.length === 0)) return null;

  return (
    <section
      {...cmsSection('promotions.promo_codes', 'Promo codes')}
      {...cmsHide('promotions.promo_codes.hidden', !!copy.hidden)}
      className="pt-16 md:pt-20"
    >
      <SiteHeading
        align="left"
        title={<Editable path="promotions.promo_codes.title">{copy.title}</Editable>}
        description={
          <Editable path="promotions.promo_codes.subtitle" placeholder="A short line under the title">
            {copy.subtitle}
          </Editable>
        }
      />
      <ul
        {...(editing ? cmsList('table:promocodes', 'promo code', undefined, undefined, 'Take off website') : {})}
        className={cn('mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:gap-5', editing && 'min-h-16 pb-6')}
      >
        {editing && codes.length === 0 ? (
          <li className="col-span-full rounded-2xl border border-dashed border-pv-border px-6 py-8 text-center text-[14px] text-pv-muted-fg">
            No promo codes on your website yet. Add one below, or tick &ldquo;Show on my website&rdquo; on a code in
            Settings, Promo codes.
          </li>
        ) : null}
        {codes.map((promo) => (
          <li
            key={promo.id}
            {...(editing ? cmsItem(promo.id) : {})}
            {...cmsGhost(editing && promo.startsOn !== '', `Visitors see this code from its first day. ${promo.startsOn}.`)}
            className={cn(CARD, 'flex flex-col gap-3 p-5')}
          >
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <p className="text-[28px] font-extrabold leading-none tracking-[-0.04em] text-pv-fg">{promo.discount}</p>
              {promo.name ? <p className="truncate text-[14px] font-medium text-pv-muted-fg">{promo.name}</p> : null}
            </div>
            {promo.startsOn ? (
              <p className="flex items-center gap-1.5 text-[13px] font-medium text-pv-primary">
                <CalendarClock aria-hidden className="size-4 shrink-0" strokeWidth={1.75} />
                {promo.startsOn}. Not on your website until then.
              </p>
            ) : null}
            <PromoCodeCopy code={promo.code} copyLabel={copy.copy} copiedLabel={copy.copied} />
            {promo.automatic ? (
              <p className="flex items-center gap-1.5 text-[13px] text-pv-muted-fg">
                <Timer aria-hidden className="size-4 shrink-0" strokeWidth={1.75} />
                <span>
                  <Editable path="promotions.promo_codes.automatic_label">{copy.automatic_label}</Editable>{' '}
                  {promo.automatic}
                </span>
              </p>
            ) : null}
            {promo.validUntil ? (
              <p className="mt-auto flex items-center gap-1.5 text-[13px] text-pv-muted-fg">
                <CalendarClock aria-hidden className="size-4 shrink-0" strokeWidth={1.75} />
                {promo.validUntil}
              </p>
            ) : null}
            {/* The code, discount and dates are the code's own: they open its form in the portal. */}
            {editing ? <span {...cmsAction(`promo-edit:${promo.id}`, 'Edit code, discount and dates', 'tl')} className="block h-9 w-56" /> : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
