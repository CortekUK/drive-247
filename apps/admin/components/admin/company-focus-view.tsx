'use client';

/**
 * Rental Companies → Trial and No card (Haris, 21 Dec 2026).
 *
 * Two short lists for chasing sign-ups, built from the same billing labels as
 * the main list (public.admin_company_billing()), so a company is "on trial"
 * here exactly when the main list says Trial.
 *
 * Trial: every company the main list labels Trial (a live Stripe subscription,
 *   nothing paid yet), soonest trial end first.
 * No card: companies that have not given us a card and are not paying:
 *   trials with no card, then companies that never started a Stripe
 *   subscription at all (and are not suspended). Paying companies are left out
 *   even when we hold no card number for them: Stripe is taking their money.
 *
 * Test companies are left out of both. Trial end dates are read from
 * tenant_subscriptions (the live subscription, else the latest).
 */

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { cn } from '@/lib/utils';
import { Card } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { FilterSearch } from '@/components/admin/filter-primitives';
import { PAGE_DESCRIPTION, PAGE_HEADER, PAGE_HEADER_TEXT, PAGE_TITLE } from '@/components/admin/header-buttons';
import { NoMatchState } from '@/components/admin/empty-state';

export type FocusMode = 'trial' | 'no_card';

export interface FocusCompany {
  id: string;
  company_name: string;
  admin_name: string | null;
  contact_email: string | null;
  status: string;
  created_at: string;
}

export interface FocusBilling {
  label: string;
  subscription_status: string | null;
  has_card: boolean;
}

const LIVE = ['active', 'trialing', 'past_due', 'unpaid'];

const fmtDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : null;

function daysLeft(iso: string) {
  const d = Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000);
  if (d < 0) return 'ended';
  if (d === 0) return 'ends today';
  return d === 1 ? '1 day left' : `${d} days left`;
}

export function CompanyFocusView({
  mode,
  tenants,
  billing,
}: {
  mode: FocusMode;
  tenants: FocusCompany[];
  billing: Map<string, FocusBilling> | null;
}) {
  const router = useRouter();
  const [search, setSearch] = useState('');
  const [trialEnds, setTrialEnds] = useState<Map<string, string | null> | null>(null);

  // Trial end per company: the live subscription's, else the latest one's.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const { data, error } = await (supabase as any)
        .from('tenant_subscriptions')
        .select('tenant_id, status, trial_end, created_at')
        .order('created_at', { ascending: false });
      if (cancelled) return;
      if (error) {
        console.error('Trial end dates unavailable:', error);
        setTrialEnds(new Map());
        return;
      }
      const best = new Map<string, { live: boolean; trial_end: string | null }>();
      for (const r of (data ?? []) as { tenant_id: string; status: string; trial_end: string | null }[]) {
        const live = LIVE.includes(r.status);
        const prev = best.get(r.tenant_id);
        if (!prev || (live && !prev.live)) best.set(r.tenant_id, { live, trial_end: r.trial_end });
      }
      setTrialEnds(new Map([...best].map(([k, v]) => [k, v.trial_end])));
    })();
    return () => { cancelled = true; };
  }, []);

  const rows = useMemo(() => {
    if (!billing) return [];
    const picked = tenants.filter((t) => {
      const b = billing.get(t.id);
      if (!b || b.label === 'test' || b.label === 'paying') return false;
      if (mode === 'trial') return b.label === 'trial';
      if (b.label === 'trial') return !b.has_card;
      return b.subscription_status == null && t.status !== 'suspended';
    });
    const end = (id: string) => trialEnds?.get(id) ?? null;
    return picked.sort((a, c) => {
      if (mode === 'no_card') {
        // Trials first (newest sign-up first), then the never-subscribed.
        const at = billing.get(a.id)?.label === 'trial' ? 0 : 1;
        const ct = billing.get(c.id)?.label === 'trial' ? 0 : 1;
        if (at !== ct) return at - ct;
        return c.created_at.localeCompare(a.created_at);
      }
      // Trial: soonest end first; unknown ends last.
      const ea = end(a.id);
      const ec = end(c.id);
      if (ea && ec) return ea.localeCompare(ec);
      return ea ? -1 : ec ? 1 : c.created_at.localeCompare(a.created_at);
    });
  }, [mode, tenants, billing, trialEnds]);

  const q = search.trim().toLowerCase();
  const shown = q
    ? rows.filter((t) =>
        [t.company_name, t.admin_name, t.contact_email].some((v) => v?.toLowerCase().includes(q)))
    : rows;

  const title = mode === 'trial' ? 'Trial' : 'No card';
  const trialCount = rows.filter((t) => billing?.get(t.id)?.label === 'trial').length;
  const description = !billing
    ? 'Billing labels could not be loaded'
    : mode === 'trial'
      ? `${rows.length} on trial · ${rows.filter((t) => !billing.get(t.id)?.has_card).length} with no card`
      : `${rows.length} with no card · ${trialCount} on trial · ${rows.length - trialCount} never started a subscription`;

  return (
    <div className="space-y-6">
      <div className={cn('flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between', PAGE_HEADER)}>
        <div className={PAGE_HEADER_TEXT}>
          <h1 className={cn('text-2xl sm:text-3xl font-bold tracking-tight', PAGE_TITLE)}>{title}</h1>
          <p className={cn('text-sm text-muted-foreground', PAGE_DESCRIPTION)}>{description}</p>
        </div>
      </div>

      <FilterSearch
        scopeLabel={title}
        value={search}
        onChange={setSearch}
        placeholder="Search by company, name or email..."
      />

      <Card className="overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Company</TableHead>
              <TableHead>Email</TableHead>
              <TableHead>Signed up</TableHead>
              <TableHead>{mode === 'trial' ? 'Trial ends' : 'Stripe'}</TableHead>
              <TableHead>Card</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {shown.map((t) => {
              const b = billing?.get(t.id);
              const onTrial = b?.label === 'trial';
              const end = trialEnds?.get(t.id) ?? null;
              return (
                <TableRow key={t.id} onClick={() => router.push(`/admin/rentals/${t.id}`)} className="cursor-pointer">
                  <TableCell className="max-md:whitespace-nowrap">
                    <span className="block font-semibold text-foreground">{t.company_name}</span>
                    {t.admin_name && <span className="block text-xs text-muted-foreground">{t.admin_name}</span>}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-sm text-muted-foreground">{t.contact_email || '—'}</TableCell>
                  <TableCell className="whitespace-nowrap text-sm">{fmtDate(t.created_at)}</TableCell>
                  <TableCell className="whitespace-nowrap text-sm">
                    {onTrial ? (
                      end ? (
                        <>
                          <span className="block">{fmtDate(end)}</span>
                          <span className="block text-xs text-muted-foreground">{daysLeft(end)}</span>
                        </>
                      ) : trialEnds ? '—' : ''
                    ) : (
                      <span className="text-muted-foreground">No subscription</span>
                    )}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-sm">
                    {b?.has_card
                      ? <span className="text-success">Card added</span>
                      : <span className="text-destructive">No card</span>}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
        {shown.length === 0 && (
          q ? (
            <NoMatchState noun="companies" onClear={() => setSearch('')} size="section" />
          ) : (
            <p className="p-6 text-center text-sm text-muted-foreground">
              {!billing ? 'Billing labels could not be loaded.' : mode === 'trial' ? 'Nobody is on trial.' : 'Every company has a card.'}
            </p>
          )
        )}
      </Card>
    </div>
  );
}
