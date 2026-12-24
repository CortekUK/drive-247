'use client';

/**
 * Buying Bonzah cover for one rental (feat-025). The customer picks the cover,
 * gives the insurer whatever the ID check did not, and pays on its own checkout
 * page. The wording for each cover is the insurer's and is not ours to change.
 */

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Loader2 } from 'lucide-react-nw';

import { BONZAH_DISCLOSURE_AGREEMENT, BONZAH_DISCLOSURE_HEADING, BONZAH_DISCLOSURE_PARAGRAPHS, BONZAH_FLYER_URLS, BONZAH_LINKS } from '@/lib/bonzah-compliance';
import { COVERAGE_INFO } from '@/lib/bonzah-coverage';
import type { CustomerRentalDetail } from '@nw/hooks/use-customer-rental';
import { useTenantBranding } from '@nw/hooks/use-tenant-branding';
import { cn } from '@nw/lib/utils';
import { buyCover, fetchCoverPrices, type CoverKey, type Coverage } from '@nw/site-v2/book-simple/api';
import { V2_BUTTON_PRIMARY } from '@portal-v2-shared/button-styles';

const KEYS: readonly CoverKey[] = ['cdw', 'rcli', 'sli', 'pai'];
const LINK = 'font-medium text-pv-primary underline underline-offset-2';

const FIELDS: Record<string, { label: string; hint?: string; type?: string; autoComplete?: string }> = {
  date_of_birth: { label: 'Date of birth', type: 'date', autoComplete: 'bday' },
  phone: { label: 'Phone', type: 'tel', autoComplete: 'tel' },
  address_street: { label: 'Home address', autoComplete: 'address-line1' },
  address_city: { label: 'City', autoComplete: 'address-level2' },
  address_state: { label: 'State', hint: 'Two letters, like FL', autoComplete: 'address-level1' },
  address_zip: { label: 'ZIP code', autoComplete: 'postal-code' },
  license_number: { label: 'License number' },
  license_state: { label: 'State on your license', hint: 'Two letters, like FL' },
};

export function CoverForm({ tenantId, rental }: { tenantId: string; rental: CustomerRentalDetail }) {
  const { formatCurrency } = useTenantBranding();
  const [coverage, setCoverage] = useState<Coverage>({ cdw: true, rcli: true, sli: false, pai: false });
  const [missing, setMissing] = useState<string[]>([]);
  const [details, setDetails] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The insurer's final quote, when it differs from the price shown: confirmed before paying.
  const [repriced, setRepriced] = useState<{ url: string; amount: number } | null>(null);
  const prices = useQuery({
    queryKey: ['cover-prices', rental.id, rental.startDate, rental.endDate],
    queryFn: () => fetchCoverPrices(tenantId, rental.id),
    staleTime: 10 * 60_000,
  });
  const breakdown = prices.data?.ok ? prices.data.breakdown : null;
  const total = breakdown ? KEYS.reduce((sum, key) => sum + (coverage[key] ? breakdown[key] : 0), 0) : 0;
  const any = KEYS.some((key) => coverage[key]);

  const toggle = (key: CoverKey) => {
    setRepriced(null); // a different choice is a different quote
    setCoverage((now) => {
      const next = { ...now, [key]: !now[key] };
      // Supplemental liability only exists on top of the renter's liability cover.
      if (key === 'sli' && next.sli) next.rcli = true;
      if (key === 'rcli' && !next.rcli) next.sli = false;
      return next;
    });
  };

  const pay = async () => {
    setBusy(true);
    setError(null);
    const result = await buyCover(tenantId, rental.id, coverage, details);
    if (result.ok) {
      // Never send someone to pay a different amount from the one on the button.
      if (Math.round(result.amount * 100) !== Math.round(total * 100)) {
        setBusy(false);
        setRepriced({ url: result.url, amount: result.amount });
        return;
      }
      window.location.assign(result.url);
      return;
    }
    setBusy(false);
    if (result.missing) {
      // The first answer names the fields; after that, name the ones still not right.
      setError(missing.length ? `Please check: ${result.missing.map((field) => FIELDS[field]?.label ?? field).join(', ')}.` : null);
      setMissing((now) => [...new Set([...now, ...result.missing!])]);
      return;
    }
    setError(result.message);
  };

  return (
    <div className="mt-4 flex flex-col gap-4">
      <ul className="flex flex-col gap-2.5">
        {KEYS.map((key) => {
          const info = COVERAGE_INFO[key];
          return (
            <li key={key} className={cn('rounded-2xl border p-4', coverage[key] ? 'border-pv-primary' : 'border-pv-border')}>
              <label className="flex cursor-pointer items-start gap-3">
                <input type="checkbox" checked={coverage[key]} onChange={() => toggle(key)} className="mt-1 size-4 shrink-0 accent-pv-primary" />
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="text-[14.5px] font-medium text-pv-fg">{info.name}</span>
                    <span className="shrink-0 text-[14px] font-medium tabular-nums text-pv-fg">{breakdown && !repriced ? formatCurrency(breakdown[key]) : ''}</span>
                  </span>
                  <span className="mt-1 block text-[13px] leading-relaxed text-pv-muted-fg">{info.description}</span>
                </span>
              </label>
              <details className="ml-7 mt-2 text-[13px] leading-relaxed text-pv-muted-fg">
                <summary className="cursor-pointer font-medium text-pv-primary">What it covers</summary>
                <p className="mt-2">{info.deductibleLabel}. {info.maxCoverage}.</p>
                <ul className="mt-1 list-disc pl-4">
                  {[...info.features, ...info.exclusions].map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
                <a href={BONZAH_FLYER_URLS[key]} target="_blank" rel="noreferrer" className={cn(LINK, 'mt-1 inline-block')}>
                  Full details
                </a>
              </details>
            </li>
          );
        })}
      </ul>

      {missing.length ? (
        <div>
          <p className="mb-3 text-[14px] text-pv-fg">The insurer needs a few more details.</p>
          <div className="grid gap-3 sm:grid-cols-2">
            {missing.map((field) => (
              <label key={field} className="flex flex-col gap-1.5 text-[13px] text-pv-muted-fg">
                {FIELDS[field]?.label ?? field}
                <input
                  type={FIELDS[field]?.type ?? 'text'}
                  autoComplete={FIELDS[field]?.autoComplete}
                  placeholder={FIELDS[field]?.hint}
                  value={details[field] ?? ''}
                  onChange={(event) => setDetails((now) => ({ ...now, [field]: event.target.value }))}
                  className="h-11 rounded-xl border border-pv-border bg-transparent px-3 text-[16px] text-pv-fg outline-none focus-visible:border-pv-primary sm:text-[14px]"
                />
              </label>
            ))}
          </div>
        </div>
      ) : null}

      <details className="text-[12.5px] leading-relaxed text-pv-muted-fg">
        <summary className="cursor-pointer font-medium text-pv-fg">{BONZAH_DISCLOSURE_HEADING}</summary>
        {BONZAH_DISCLOSURE_PARAGRAPHS.map((line) => (
          <p key={line} className="mt-2">{line}</p>
        ))}
        <p className="mt-2">
          <a href={BONZAH_LINKS.excludedVehicles} target="_blank" rel="noreferrer" className={LINK}>Cars that cannot be covered</a>
        </p>
      </details>
      <p className="text-[12.5px] leading-relaxed text-pv-muted-fg">
        {BONZAH_DISCLOSURE_AGREEMENT.prefix}
        <a href={BONZAH_LINKS.termsOfService} target="_blank" rel="noreferrer" className={LINK}>{BONZAH_DISCLOSURE_AGREEMENT.termsLabel}</a>
        {BONZAH_DISCLOSURE_AGREEMENT.conjunction}
        <a href={BONZAH_LINKS.privacyPolicy} target="_blank" rel="noreferrer" className={LINK}>{BONZAH_DISCLOSURE_AGREEMENT.privacyLabel}</a>
        {BONZAH_DISCLOSURE_AGREEMENT.suffix}
      </p>
      {/* One button, one price. Once the insurer has quoted, only its price is shown:
          the per-cover amounts above are estimates, so they are hidden too. */}
      {repriced ? (
        <>
          <p role="status" className="text-[14px] text-pv-fg">
            The insurer&apos;s price for the cover you chose is {formatCurrency(repriced.amount)}.
          </p>
          <button type="button" onClick={() => window.location.assign(repriced.url)} className={cn(V2_BUTTON_PRIMARY, 'h-11 w-full cursor-pointer px-5 sm:w-auto sm:self-start')}>
            Pay {formatCurrency(repriced.amount)} for cover
          </button>
        </>
      ) : (
        <>
        <button type="button" onClick={() => void pay()} disabled={busy || !any || !breakdown} className={cn(V2_BUTTON_PRIMARY, 'h-11 w-full cursor-pointer px-5 sm:w-auto sm:self-start')}>
          {busy || prices.isFetching ? <Loader2 aria-hidden className="size-4 animate-spin motion-reduce:animate-none" /> : null}
          {/* No price until Bonzah has given one: never a guess on the button. */}
          {!breakdown ? (prices.isFetching ? 'Getting the insurer\'s prices' : 'Prices unavailable') : total > 0 ? `Pay ${formatCurrency(total)} for cover` : 'Choose a cover'}
        </button>
        {!breakdown && !prices.isFetching ? (
          <p role="alert" className="text-[13.5px] text-pv-danger">
            The insurer could not give a price just now.{' '}
            <button type="button" onClick={() => void prices.refetch()} className={LINK}>Try again</button>
          </p>
        ) : null}
        </>
      )}
      {error ? <p role="alert" className="text-[13.5px] text-pv-danger">{error}</p> : null}
    </div>
  );
}
