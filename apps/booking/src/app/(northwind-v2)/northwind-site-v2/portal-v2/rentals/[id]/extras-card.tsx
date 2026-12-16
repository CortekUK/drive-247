'use client';

/**
 * Extras on the rental's own page (feat-025): add them any time, pay for them on
 * their own checkout, and take them back off until they are paid for. Prices and
 * stock are decided by the server; this shows the same list the website shows.
 */

import { useState } from 'react';
import { Loader2, Minus, Plus } from 'lucide-react-nw';

import type { CustomerRentalDetail } from '@nw/hooks/use-customer-rental';
import { useRentalExtras } from '@nw/hooks/use-rental-extras';
import { useTenantBranding } from '@nw/hooks/use-tenant-branding';
import { cn } from '@nw/lib/utils';
import { addExtras, payExtras, removeExtras, type BookingSteps, type CallResult } from '@nw/site-v2/book-simple/api';
import { V2_BUTTON_OUTLINE, V2_BUTTON_PRIMARY } from '@portal-v2-shared/button-styles';
import { Card, CardHeader, CardTitle } from '@portal-v2-shared/card';

const STEP = 'grid size-9 cursor-pointer place-items-center rounded-full border border-pv-border text-pv-fg outline-none transition-colors hover:bg-pv-fg/[0.04] focus-visible:ring-2 focus-visible:ring-pv-ring/50 disabled:cursor-default disabled:opacity-40';

export function ExtrasCard({ tenantId, rental, owing, canAdd, onChanged }: {
  tenantId: string;
  rental: CustomerRentalDetail;
  owing: BookingSteps['extras'];
  /** False once the rental has started: extras are added before pickup only. */
  canAdd: boolean;
  onChanged: () => void;
}) {
  const { formatCurrency } = useTenantBranding();
  const { extras, refetch } = useRentalExtras({ vehicleId: rental.vehicle?.id ?? null, startDate: rental.startDate, endDate: rental.endDate });
  const [picked, setPicked] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState<'pay' | 'remove' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const days = rental.nights ?? 1;
  const chosen = extras.filter((extra) => (picked[extra.id] ?? 0) > 0);
  const total = chosen.reduce((sum, extra) => sum + picked[extra.id] * extra.price * (extra.billingType === 'per_day' ? days : 1), 0);
  if ((!canAdd || extras.length === 0) && owing.owed <= 0) return null;

  const run = async (what: 'pay' | 'remove', call: () => Promise<CallResult<{ url?: string }>>) => {
    setBusy(what);
    setError(null);
    const result = await call();
    if (result.ok && result.url) {
      window.location.assign(result.url);
      return;
    }
    setBusy(null);
    if (!result.ok) setError(result.message);
    void refetch();
    onChanged();
  };

  const pay = () =>
    run('pay', async () => {
      if (chosen.length) {
        const added = await addExtras(tenantId, rental.id, chosen.map((extra) => ({ id: extra.id, quantity: picked[extra.id] })));
        if (!added.ok) return added;
        // On the bill now: choosing them again would add them twice.
        setPicked({});
        if (added.amount <= 0 && owing.owed <= 0) return { ok: true };
      }
      return payExtras(tenantId, rental.id);
    });

  return (
    <Card className="gap-0 py-0">
      <CardHeader className="border-b border-pv-border py-4">
        <CardTitle>Extras</CardTitle>
        <p className="text-[14px] text-pv-muted-fg">{canAdd ? 'Add these any time before you pick up the car.' : 'Your rental has started. To add an extra now, message the company.'}</p>
      </CardHeader>
      {owing.owed > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-pv-border px-4 py-3.5 sm:px-6">
          <p className="text-[14px] text-pv-fg">
            <span className="font-medium tabular-nums">{formatCurrency(owing.owed)}</span> of extras on your booking, not paid yet
          </p>
          {owing.removable ? (
            <button type="button" disabled={busy !== null} onClick={() => void run('remove', () => removeExtras(tenantId, rental.id))} className={cn(V2_BUTTON_OUTLINE, 'h-9 cursor-pointer px-4')}>
              {busy === 'remove' ? 'Removing…' : 'Remove'}
            </button>
          ) : null}
        </div>
      ) : null}
      {canAdd ? <ul>
        {extras.map((extra) => {
          const quantity = picked[extra.id] ?? 0;
          const most = extra.bookableQuantity ?? 99;
          return (
            <li key={extra.id} className="flex items-center gap-4 border-b border-pv-border px-4 py-3.5 sm:px-6">
              <div className="min-w-0 flex-1">
                <p className="text-[14.5px] font-medium text-pv-fg">{extra.name}</p>
                <p className="text-[13px] text-pv-muted-fg">
                  {formatCurrency(extra.price)}{extra.billingType === 'per_day' ? ' a day' : ''}
                  {extra.description ? ` · ${extra.description}` : ''}
                </p>
              </div>
              {most <= 0 ? (
                <span className="text-[13px] text-pv-muted-fg">Not free for your dates</span>
              ) : (
                <div className="flex items-center gap-2">
                  <button type="button" aria-label={`One less ${extra.name}`} disabled={quantity === 0 || busy !== null} onClick={() => setPicked((now) => ({ ...now, [extra.id]: quantity - 1 }))} className={STEP}>
                    <Minus aria-hidden className="size-4" />
                  </button>
                  <span aria-live="polite" className="w-6 text-center text-[14.5px] tabular-nums text-pv-fg">{quantity}</span>
                  <button type="button" aria-label={`One more ${extra.name}`} disabled={quantity >= most || busy !== null} onClick={() => setPicked((now) => ({ ...now, [extra.id]: quantity + 1 }))} className={STEP}>
                    <Plus aria-hidden className="size-4" />
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul> : null}
      <div className="px-4 py-4 sm:px-6">
        <button type="button" onClick={() => void pay()} disabled={busy !== null || total + owing.owed <= 0} className={cn(V2_BUTTON_PRIMARY, 'h-10 w-full cursor-pointer px-5 sm:w-auto')}>
          {busy === 'pay' ? <Loader2 aria-hidden className="size-4 animate-spin motion-reduce:animate-none" /> : null}
          {total + owing.owed > 0 ? `Pay ${formatCurrency(total + owing.owed)} for extras` : 'Choose an extra'}
        </button>
        {error ? <p role="alert" className="mt-2.5 text-[13.5px] text-pv-danger">{error}</p> : null}
      </div>
    </Card>
  );
}
