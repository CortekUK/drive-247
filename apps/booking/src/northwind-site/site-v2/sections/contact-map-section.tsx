import { MapPin } from 'lucide-react-nw';

import { DEFAULT_SITE_LOGO, EMPTY_CONTACT_INFO } from '@nw/lib/cms/defaults';
import { Editable, cmsHide, cmsSection } from '@nw/lib/cms/editable';
import { isEditMode, loadSection, loadSiteContact } from '@nw/lib/cms/server';
import { cn } from '@nw/lib/utils';
import { CARD, SITE_WIDE } from '@nw/site-v2/kit';
import { HOURS_COPY, OpeningHoursCard, loadOpeningHours } from '@nw/site-v2/sections/contact-hours';
import { addressFields } from '@nw/site-v2/sections/contact-details-section';

/**
 * Northwind booking site v2 — the lower half of /contact: on the left, when
 * a renter can come by (`contact-hours.tsx`) and where (the map); on the
 * right, the message form (passed in as `children`).
 *
 * The map follows the current section's rules
 * (`components/sections/contact-map-section.tsx`, which documents why): no
 * findable address means no map, the contact page's own office field wins
 * over Site Settings. With neither hours nor a map, the form stands alone.
 */
function joinAddress(parts: readonly string[]): string {
  return parts.map((part) => part.trim()).filter((part) => part !== '').join(', ');
}

export async function ContactMapSection({ children }: { children?: React.ReactNode }) {
  const [site, logo, info, openingHours, hoursCopy, map, editing] = await Promise.all([
    loadSiteContact(),
    loadSection('site-settings', 'logo', DEFAULT_SITE_LOGO),
    loadSection('contact', 'contact_info', EMPTY_CONTACT_INFO),
    loadOpeningHours(),
    loadSection('contact', 'hours', HOURS_COPY),
    loadSection('contact', 'map', { hidden: false, title: 'Where we are' }),
    isEditMode(),
  ]);

  // The same address as the "Visit us" card: Site settings first, then the old Contact field.
  const hasSiteAddress = site.address_line1.trim() !== '' || site.city.trim() !== '';
  const siteAddress = hasSiteAddress
    ? joinAddress([site.address_line1, site.address_line2, site.city, site.state, site.zip, site.country])
    : '';
  const address = (editing || !map.hidden ? siteAddress || info.office.address.trim() : '');
  const hours = openingHours && (editing || !hoursCopy.hidden) ? openingHours : null;

  const form = (
    <div id="contact-form" className="h-full min-w-0 scroll-mt-24">
      {children}
    </div>
  );

  if (address === '' && !hours) {
    return (
      <section className={cn(SITE_WIDE, 'pb-16 pt-16 md:pb-28 md:pt-24')}>
        <div className="mx-auto max-w-3xl">{form}</div>
      </section>
    );
  }

  const name = logo.logo_alt.trim() || 'Our';
  // Clicking the map opens the business's own Google Maps link when it has one, else a search for the address.
  const mapsLink = site.google_maps_url.trim() || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;

  return (
    <section className={cn(SITE_WIDE, 'grid gap-6 pb-16 pt-16 md:pb-28 md:pt-24 lg:grid-cols-2 lg:gap-10')}>
      <div data-reveal className="flex min-w-0 flex-col gap-6">
        {hours ? (
          <div {...cmsSection('contact.hours', 'Hours')} {...cmsHide('contact.hours.hidden', !!hoursCopy.hidden)}>
            <OpeningHoursCard hours={hours} copy={hoursCopy} editing={editing} />
          </div>
        ) : null}
        {address !== '' ? (
          <div
            {...cmsSection('contact.map', 'Map')}
            {...cmsHide('contact.map.hidden', !!map.hidden, 'map')}
            className="flex flex-1 flex-col"
          >
            <h2 className="flex items-center gap-2 text-[20px] font-extrabold tracking-[-0.03em] text-pv-fg md:text-[22px]">
              <MapPin aria-hidden className="size-5 text-pv-primary" strokeWidth={2.25} />
              <Editable path="contact.map.title">{map.title}</Editable>
            </h2>
            {/* The map follows this address; in the editor it opens the address form. */}
            <p
              {...(editing ? { ...addressFields(site, info.office.address), 'data-cms-corner': 'side' } : {})}
              className={cn('mt-1.5 text-[14.5px] text-pv-muted-fg', editing && 'w-fit')}
            >
              {address}
            </p>
            <div className={cn(CARD, 'relative mt-4 flex min-h-[280px] flex-1 overflow-hidden md:min-h-[320px]')}>
              <iframe
                src={`https://maps.google.com/maps?q=${encodeURIComponent(address)}&z=14&output=embed&iwloc=near`}
                title={`Map: ${name === 'Our' ? 'where we are' : name}`}
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
                className="block min-h-full w-full flex-1 border-0"
              />
              {/* The whole map is one link; Google's own "Open in Maps" would only search the address text. */}
              {editing ? null : (
                <a
                  href={mapsLink}
                  target="_blank"
                  rel="noreferrer"
                  aria-label="Open in Google Maps"
                  className="absolute inset-0 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-pv-primary/40"
                />
              )}
            </div>
          </div>
        ) : null}
      </div>
      {/* Stretched to the left column's height, so both end on one line. */}
      <div data-reveal style={{ '--d': '100ms' } as React.CSSProperties}>
        {form}
      </div>
    </section>
  );
}
