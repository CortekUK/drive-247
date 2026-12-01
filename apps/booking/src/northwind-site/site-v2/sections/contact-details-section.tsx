import { ArrowRight, Mail, MapPin, MessageCircle, Phone } from 'lucide-react-nw';
import type { LucideIcon } from 'lucide-react-nw';

import { DEFAULT_CONTACT_INFO, DEFAULT_TRUST_BADGES } from '@nw/lib/cms/defaults';
import { Editable, cmsFields, cmsGhost, cmsHide, cmsItem, cmsList, cmsSection } from '@nw/lib/cms/editable';
import { resolveIcon } from '@nw/lib/cms/icons';
import { isEditMode, loadSection, loadSiteContact } from '@nw/lib/cms/server';
import { cn } from '@nw/lib/utils';
import { SITE_WIDE } from '@nw/site-v2/kit';

type DetailRow = {
  id: string;
  Icon: LucideIcon;
  label: string;
  /** What tapping the card does, e.g. "Call us". */
  action: string;
  value: string;
  note: string;
  href?: string;
  /** CMS paths for the visual editor — the value and its note. */
  path: string;
  notePath: string;
  /** Shown in the editor when the value is blank. */
  placeholder: string;
  /** The address is edited in parts, through a small form, not typed in place. */
  fields?: ReturnType<typeof cmsFields>;
};

/** The address form ("Edit address"): the "Visit us" card and the map above the form both open it. */
export function addressFields(
  site: { address_line1: string; address_line2: string; city: string; state: string; zip: string; country: string; google_maps_url: string },
  officeFallback: string,
) {
  return cmsFields('address', [
    { path: 'site-settings.contact.address_line1', label: 'Street', value: site.address_line1 || officeFallback, placeholder: '12 High Street' },
    { path: 'site-settings.contact.address_line2', label: 'Second line (optional)', value: site.address_line2, placeholder: 'Unit 4' },
    { path: 'site-settings.contact.city', label: 'City', value: site.city },
    { path: 'site-settings.contact.state', label: 'State or county', value: site.state },
    { path: 'site-settings.contact.zip', label: 'Postcode or ZIP', value: site.zip },
    { path: 'site-settings.contact.country', label: 'Country', value: site.country },
    {
      path: 'site-settings.contact.google_maps_url',
      label: 'Google Maps link, opened by "Get directions" and the map (optional)',
      value: site.google_maps_url.trim(),
      placeholder: 'https://maps.app.goo.gl/...',
    },
  ]);
}

const CARD_COPY = {
  email: { label: 'Email', action: 'Send an email' },
  phone: { label: 'Phone', action: 'Call us' },
  whatsapp: { label: 'WhatsApp', action: 'Message us' },
  office: { label: 'Visit us', action: 'Get directions' },
};

/**
 * Northwind booking site v2 — the ways to reach the operator, as big tinted
 * cards a renter can tap, each with its icon sitting on the card's top edge,
 * starting just under the hero's wave so the whole curve shows. Every card ends in the
 * same row — what tapping does, and an arrow — so they line up: call, message on WhatsApp, email, and where they are. Each
 * says what tapping it does. The form and the map come after
 * (`contact-map-section.tsx`).
 *
 * Same sources and precedence as the current section
 * (`components/sections/contact-details-section.tsx`, which documents why):
 * Site Settings wins for the business details, `contact / contact_info` is the
 * fallback and holds the notes, WhatsApp is page-only, and every row is absent
 * until the operator fills it in. Trust badges appear only once configured.
 */
function joinAddress(parts: readonly string[]): string {
  return parts.map((part) => part.trim()).filter((part) => part !== '').join(', ');
}

export async function ContactDetailsSection() {
  const [info, site, trust, editing] = await Promise.all([
    loadSection('contact', 'contact_info', {
      ...DEFAULT_CONTACT_INFO,
      email: { ...DEFAULT_CONTACT_INFO.email, ...CARD_COPY.email },
      phone: { ...DEFAULT_CONTACT_INFO.phone, ...CARD_COPY.phone },
      whatsapp: { ...DEFAULT_CONTACT_INFO.whatsapp, ...CARD_COPY.whatsapp },
      office: { ...DEFAULT_CONTACT_INFO.office, ...CARD_COPY.office },
    }),
    loadSiteContact(),
    loadSection('contact', 'trust_badges', { ...DEFAULT_TRUST_BADGES, hidden: false }),
    isEditMode(),
  ]);

  // One source for the email, phone and address: Site settings, which falls back to the
  // company details in the portal. Editing a card here edits that source.
  const email = site.email.trim() || info.email.address.trim();
  // One phone: Site settings' Phone (older sites may only have `phone_display`), then the Contact page's own.
  const phone = site.phone.trim() || site.phone_display.trim() || info.phone.number.trim();
  const office =
    joinAddress([site.address_line1, site.address_line2, site.city, site.state, site.zip, site.country]) ||
    info.office.address.trim();
  const whatsapp = info.whatsapp.number.trim();
  const mapLink = site.google_maps_url.trim();

  const rows: DetailRow[] = [];

  if (email !== '' || editing) {
    rows.push({
      id: 'email',
      Icon: Mail,
      label: info.email.label,
      action: info.email.action,
      value: email,
      note: info.email.response_time.trim(),
      href: email ? `mailto:${email}` : undefined,
      // One email: editing it here changes Site settings, the same one the footer uses.
      path: 'site-settings.contact.email',
      notePath: 'contact.contact_info.email.response_time',
      placeholder: 'you@yourcompany.com',
    });
  }

  if (phone !== '' || editing) {
    rows.push({
      id: 'phone',
      Icon: Phone,
      label: info.phone.label,
      action: info.phone.action,
      value: phone,
      note: info.phone.availability.trim(),
      // Dials the number as shown, so changing it here changes where the call goes.
      href: phone ? `tel:${phone.replace(/[^+\d]/g, '')}` : undefined,
      path: 'site-settings.contact.phone',
      notePath: 'contact.contact_info.phone.availability',
      placeholder: 'Your phone number',
    });
  }

  if (whatsapp !== '' || editing) {
    rows.push({
      id: 'whatsapp',
      Icon: MessageCircle,
      label: info.whatsapp.label,
      action: info.whatsapp.action,
      value: whatsapp,
      note: info.whatsapp.description.trim(),
      href: whatsapp ? `https://wa.me/${whatsapp.replace(/[^\d]/g, '')}` : undefined,
      path: 'contact.contact_info.whatsapp.number',
      notePath: 'contact.contact_info.whatsapp.description',
      placeholder: 'WhatsApp number (often the same as your phone). Leave empty to hide this row',
    });
  }

  if (office !== '' || editing) {
    rows.push({
      id: 'location',
      Icon: MapPin,
      label: info.office.label,
      action: info.office.action,
      value: office,
      note: '',
      href: office ? mapLink || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(office)}` : undefined,
      path: '',
      notePath: '',
      placeholder: 'Your address',
      // Top right of the card is empty, so the pill covers no words there.
      fields: { ...addressFields(site, info.office.address), 'data-cms-corner': 'tr' } as ReturnType<typeof cmsFields>,
    });
  }

  const badges = trust.badges
    .map((badge, index) => ({ badge, index }))
    .filter(({ badge }) => editing || badge.label.trim() !== '');
  const showBadges = editing || (!trust.hidden && badges.length > 0);

  return (
    <section {...cmsSection('contact.contact_info', 'Contact details')} aria-label="Ways to reach us" className={cn(SITE_WIDE, 'pt-7 md:pt-9')}>
      {rows.length > 0 ? (
        <ul
          data-reveal-group
          className={cn(
            'grid gap-x-4 gap-y-10 sm:grid-cols-2 lg:gap-x-5',
            rows.length >= 4 ? 'xl:grid-cols-4' : rows.length === 3 ? 'lg:grid-cols-3' : '',
          )}
        >
          {rows.map(({ id, Icon, label, action, value, note, href, path, notePath, placeholder, fields }) => {
            // Calling is the quickest way to an answer, so the phone card is
            // the one in the brand colour; the rest are white.
            const lead = id === 'phone';
            const body = (
              <>
                <span
                  className={cn(
                    'absolute -top-5 left-5 grid size-11 place-items-center rounded-xl',
                    lead
                      ? 'bg-pv-card text-pv-primary'
                      : 'bg-pv-primary text-pv-primary-fg',
                  )}
                >
                  <Icon aria-hidden className="size-5" strokeWidth={2} />
                </span>

                <span
                  className={cn(
                    'mt-3 block text-[12px] font-semibold uppercase tracking-[0.08em]',
                    lead ? 'text-pv-primary-fg/75' : 'text-pv-muted-fg',
                  )}
                >
                  <Editable path={`contact.contact_info.${id === 'location' ? 'office' : id}.label`}>{label}</Editable>
                </span>
                <span
                  className={cn(
                    'mt-1.5 block text-[17px] font-extrabold leading-snug tracking-[-0.025em] [overflow-wrap:anywhere]',
                    !lead && 'text-pv-fg',
                  )}
                >
                  {/* An address may break after its "@", never in the middle of a word. */}
                  {fields ? (
                    value || <span className="opacity-50">{placeholder}</span>
                  ) : (
                  <Editable path={path} placeholder={placeholder}>
                    {id === 'email' && value.includes('@') ? (
                      <>
                        {value.slice(0, value.indexOf('@'))}
                        <wbr />
                        {value.slice(value.indexOf('@'))}
                      </>
                    ) : (
                      value
                    )}
                  </Editable>
                  )}
                </span>
                {note !== '' || (editing && notePath) ? (
                  <span
                    className={cn(
                      'mt-1 block text-[13.5px] leading-relaxed',
                      lead ? 'text-pv-primary-fg/75' : 'text-pv-muted-fg',
                    )}
                  >
                    <Editable path={notePath} placeholder="A short note, like when you answer">
                      {note}
                    </Editable>
                  </span>
                ) : null}

                {/* At least 20px, and whatever else the card's height leaves. */}
                <span aria-hidden className="block min-h-4 flex-1" />
                {href || editing ? (
                  <span
                    className={cn(
                      'flex items-center justify-between gap-3 border-t pt-3 text-[14px] font-semibold',
                      lead ? 'border-pv-primary-fg/20' : 'border-pv-border text-pv-fg',
                    )}
                  >
                    <Editable path={`contact.contact_info.${id === 'location' ? 'office' : id}.action`}>{action}</Editable>
                    <span
                      className={cn(
                        'grid size-8 shrink-0 place-items-center rounded-full transition-transform duration-200 ease-out group-hover:translate-x-0.5 motion-reduce:transition-none',
                        lead ? 'bg-pv-card text-pv-primary' : 'bg-pv-tint text-pv-primary dark:text-pv-fg',
                      )}
                    >
                      <ArrowRight aria-hidden className="size-4" strokeWidth={2.25} />
                    </span>
                  </span>
                ) : null}
              </>
            );
            const box = cn(
              'relative flex w-full flex-col rounded-2xl px-5 pb-4 pt-8 sm:min-h-[184px]',
              lead
                ? 'bg-[linear-gradient(155deg,hsl(var(--primary)),hsl(var(--primary)/0.8))] text-pv-primary-fg'
                : 'border border-pv-border bg-pv-card',
            );
            return (
              <li key={id} {...(fields ?? {})} {...cmsGhost(editing && value === '')} className="flex">
                {href ? (
                  <a
                    href={href}
                    {...(id === 'location' ? { target: '_blank', rel: 'noreferrer' } : {})}
                    className={cn(
                      box,
                      'group transition-colors duration-200 ease-out focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-pv-primary/30 motion-reduce:transition-none',
                      !lead && 'hover:border-pv-primary/40',
                    )}
                  >
                    {body}
                  </a>
                ) : (
                  <div className={box}>{body}</div>
                )}
              </li>
            );
          })}
        </ul>
      ) : null}

      {showBadges ? (
        <ul
          {...cmsHide('contact.trust_badges.hidden', !!trust.hidden, 'badges', 'tr')}
          {...(editing ? cmsList('contact.trust_badges.badges', 'badge', trust.badges, { label: 'New badge', icon: '', tooltip: '' }) : {})}
          className={cn('mt-6 flex flex-wrap justify-center gap-2', editing && 'min-h-12 pb-6')}
        >
          {badges.map(({ badge, index }) => {
            const Icon = resolveIcon(badge.icon);
            return (
              <li
                key={`${badge.label}-${index}`}
                {...(editing ? cmsItem(index, 'tr') : {})}
                title={badge.tooltip || undefined}
                className="inline-flex items-center gap-1.5 rounded-full bg-pv-tint px-3.5 py-2 text-[13px] font-medium text-pv-fg"
              >
                <Icon aria-hidden className="size-4 shrink-0 text-pv-primary" strokeWidth={1.75} />
                <Editable path={`contact.trust_badges.badges.${index}.label`} placeholder="Badge text">
                  {badge.label}
                </Editable>
              </li>
            );
          })}
        </ul>
      ) : null}
    </section>
  );
}
