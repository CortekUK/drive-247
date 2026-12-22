'use client';

/**
 * Rental Companies → Subscriptions (Ghulam, 21 Dec 2026).
 *
 * Every platform subscription, laid out like Stripe's own Subscriptions page
 * so the two can be compared row for row: both Stripe accounts in one list
 * (the UAE/UK switch was removed the same day, Ghulam; each row says which
 * account in its Stripe link), live mode only, and the same tabs: All,
 * Active, Paused, Canceled, plus Trial and No card. "Active" counts exactly what Stripe's Active tab
 * counts (status active, collection-paused ones included, with a badge).
 * "Paused" is everyone whose billing is paused: Stripe's paused status, a
 * collection pause in Stripe, or a pause booked from our side.
 *
 * Where the rows come from: public.admin_subscriptions() reads
 * tenant_subscriptions, which Stripe's webhooks keep up to date, the hourly
 * reconcile-subscriptions run repairs against Stripe, and "Sync with Stripe"
 * repairs on demand. The run is recorded in stripe_sync_runs, which is how the
 * page knows when the data was last checked and what Stripe has that no
 * company here owns.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ExternalLink, Loader2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { FilterChip, FilterSearch } from '@/components/admin/filter-primitives';
import { HEADER_ACTIONS, PAGE_DESCRIPTION, PAGE_HEADER, PAGE_HEADER_TEXT, PAGE_TITLE } from '@/components/admin/header-buttons';
import { NoMatchState } from '@/components/admin/empty-state';
import { toast } from '@/components/ui/sonner';

interface SubscriptionRow {
  id: string;
  /** null: in Stripe, but its company was deleted here (from the last sync). */
  tenant_id: string | null;
  company_name: string | null;
  stripe_subscription_id: string;
  stripe_customer_id: string | null;
  stripe_account: 'uae' | 'uk';
  stripe_mode: 'live' | 'test';
  status: string;
  pause_collection: string | null;
  paused_by_us: boolean;
  customer_email: string | null;
  customer_name: string | null;
  amount_cents: number | null;
  /** null when unknown (a subscription with no company here). */
  due_cents: number | null;
  stripe_created_at: string | null;
  last_synced_at: string | null;
  /** From tenant_subscriptions; unknown (undefined) for Stripe-only rows. */
  has_card?: boolean;
  trial_end?: string | null;
}

interface SyncRun {
  id: string;
  source: string;
  started_at: string;
  finished_at: string | null;
  ok: boolean | null;
  subscriptions_seen: number | null;
  changed: number | null;
  invoices_changed: number | null;
  unlinked: number | null;
  detail: {
    orphans?: StripeOnly[];
    retiredUk?: (Omit<StripeOnly, 'status'> & { stripe_status: string })[];
    error?: string;
  } | null;
}

/** A Stripe subscription the last sync found with no company here. */
interface StripeOnly {
  account: string;
  mode: string;
  stripe_subscription_id: string;
  stripe_customer_id: string | null;
  status: string;
  customer_email?: string | null;
  customer_name?: string | null;
  stripe_created_at?: string | null;
}

/* Trial (Ghulam, 21 Dec 2026): Stripe's "trialing" status. Under this filter
   the Status column says only Card or No card (the filter already says
   trialing), and a Trial ends column gives the date and the days left,
   soonest first. The separate No card filter was dropped the same day. */
type Tab = 'all' | 'active' | 'trial' | 'paused' | 'canceled';
const TABS: { id: Tab; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'active', label: 'Active' },
  { id: 'trial', label: 'Trial' },
  { id: 'paused', label: 'Paused' },
  { id: 'canceled', label: 'Canceled' },
];

const isPaused = (r: SubscriptionRow) => r.status === 'paused' || !!r.pause_collection || r.paused_by_us;
const inTab = (r: SubscriptionRow, tab: Tab) =>
  tab === 'all' ? true
    : tab === 'active' ? r.status === 'active'
      : tab === 'trial' ? r.status === 'trialing'
        : tab === 'paused' ? isPaused(r)
          : r.status === 'canceled';

const shortDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

/** "4 days left", counted in whole days from now. */
function daysLeft(iso: string) {
  const d = Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000);
  if (d < 0) return 'ended';
  if (d === 0) return 'ends today';
  return d === 1 ? '1 day left' : `${d} days left`;
}

/** Stripe's own wording and colours for a subscription status. */
const STATUS: Record<string, { label: string; className: string }> = {
  active: { label: 'Active', className: 'border-success/30 bg-success/10 text-success' },
  trialing: { label: 'Trialing', className: 'border-primary/30 bg-primary/10 text-primary' },
  past_due: { label: 'Past due', className: 'border-destructive/30 bg-destructive/10 text-destructive' },
  unpaid: { label: 'Unpaid', className: 'border-destructive/30 bg-destructive/10 text-destructive' },
  canceled: { label: 'Canceled', className: 'border-border bg-muted text-muted-foreground' },
  incomplete: { label: 'Incomplete', className: 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400' },
  incomplete_expired: { label: 'Incomplete expired', className: 'border-border bg-muted text-muted-foreground' },
  paused: { label: 'Paused', className: 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400' },
};

function Pill({ className, children }: { className: string; children: React.ReactNode }) {
  return (
    <span className={cn('inline-flex items-center rounded border px-1.5 py-0.5 text-[11px] font-medium leading-none whitespace-nowrap', className)}>
      {children}
    </span>
  );
}

/** Stripe's "S" mark, in Stripe's colour. */
function StripeMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <rect width="24" height="24" rx="5" fill="#635BFF" />
      <path
        fill="#fff"
        d="M11.2 9.6c0-.6.5-.9 1.3-.9 1.2 0 2.6.4 3.8 1V6.3c-1.3-.5-2.5-.7-3.8-.7-3.1 0-5.2 1.6-5.2 4.3 0 4.2 5.8 3.5 5.8 5.3 0 .7-.6.9-1.4.9-1.3 0-2.9-.5-4.1-1.2v3.5c1.4.6 2.8.9 4.1.9 3.2 0 5.4-1.6 5.4-4.3 0-4.5-5.9-3.7-5.9-5.4Z"
      />
    </svg>
  );
}

const money = (cents: number) =>
  `$${(cents / 100).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

function ago(iso: string) {
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const h = Math.round(mins / 60);
  return h < 24 ? `${h} h ago` : new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function SubscriptionsView() {
  const router = useRouter();
  const [rows, setRows] = useState<SubscriptionRow[] | null>(null);
  const [lastRun, setLastRun] = useState<SyncRun | null>(null);
  const [tab, setTab] = useState<Tab>('active');
  const [search, setSearch] = useState('');
  const [syncing, setSyncing] = useState(false);
  const pollRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async () => {
    try {
      await loadOnce();
    } catch (e) {
      // Never leave the page on "Loading…": show an empty list and say so.
      console.error('Subscriptions failed to load:', e);
      toast.error('Could not load subscriptions');
      setRows((r) => r ?? []);
    }
  }, []);

  const loadOnce = async () => {
    const [subs, run, cards] = await Promise.all([
      (supabase as any).rpc('admin_subscriptions'),
      (supabase as any)
        .from('stripe_sync_runs')
        .select('*')
        .not('finished_at', 'is', null)
        .order('started_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
      (supabase as any).from('tenant_subscriptions').select('id, card_last4, trial_end'),
    ]);
    if (subs.error) {
      console.error('Subscriptions unavailable:', subs.error);
      toast.error('Could not load subscriptions');
      setRows([]);
    } else {
      const extra = new Map<string, { card_last4: string | null; trial_end: string | null }>(
        ((Array.isArray(cards?.data) ? cards.data : []) as { id: string; card_last4: string | null; trial_end: string | null }[]).map((c) => [c.id, c]));
      setRows((subs.data as SubscriptionRow[]).map((r) => {
        const e = extra.get(r.id);
        return e ? { ...r, has_card: !!e.card_last4, trial_end: e.trial_end } : r;
      }));
    }
    if (!run.error) setLastRun(run.data as SyncRun | null);
  };

  useEffect(() => {
    void load();
    return () => { if (pollRef.current) clearTimeout(pollRef.current); };
  }, [load]);

  /* Runs the full Stripe check (the same run the hourly job does) in the
     background, then follows it until it finishes and reloads. */
  const syncWithStripe = async () => {
    setSyncing(true);
    try {
      const { data, error } = await supabase.functions.invoke('reconcile-subscriptions', {
        body: { dryRun: false, background: true },
      });
      if (error) throw error;
      const runId: string | null = data?.runId ?? null;
      const startedAt = Date.now();
      const follow = async () => {
        const { data: run } = runId
          ? await (supabase as any).from('stripe_sync_runs').select('*').eq('id', runId).maybeSingle()
          : { data: null };
        if (run?.finished_at || Date.now() - startedAt > 5 * 60_000) {
          setSyncing(false);
          await load();
          if (run?.finished_at) {
            if (run.ok === false && run.detail?.error) toast.error(`Sync stopped: ${run.detail.error}`);
            else toast.success(`Synced with Stripe: ${run.subscriptions_seen ?? 0} subscriptions read, ${run.changed ?? 0} updated`);
          } else {
            toast.message('Still syncing in the background. The list will catch up shortly.');
          }
          return;
        }
        pollRef.current = setTimeout(follow, 3000);
      };
      pollRef.current = setTimeout(follow, 3000);
    } catch (e: any) {
      setSyncing(false);
      toast.error(`Could not sync with Stripe: ${e?.message ?? e}`);
    }
  };

  // Live mode only, both Stripe accounts together.
  // Stripe also still holds subscriptions of companies deleted here; the last
  // sync lists them, and they are shown too, so the counts match Stripe's.
  const inAccount = useMemo(() => {
    const ours = (rows ?? []).filter((r) => r.stripe_mode === 'live');
    const known = new Set((rows ?? []).map((r) => r.stripe_subscription_id));
    const stripeOnly: SubscriptionRow[] = [
      ...(lastRun?.detail?.orphans ?? []),
      ...(lastRun?.detail?.retiredUk ?? []).map((o) => ({ ...o, status: o.stripe_status })),
    ]
      .filter((o) => o.mode === 'live' && !known.has(o.stripe_subscription_id))
      .map((o) => ({
        id: o.stripe_subscription_id,
        tenant_id: null,
        company_name: null,
        stripe_subscription_id: o.stripe_subscription_id,
        stripe_customer_id: o.stripe_customer_id,
        stripe_account: (o.account === 'uk' ? 'uk' : 'uae') as 'uae' | 'uk',
        stripe_mode: 'live' as const,
        status: o.status,
        pause_collection: null,
        paused_by_us: false,
        customer_email: o.customer_email ?? null,
        customer_name: o.customer_name ?? null,
        amount_cents: null,
        due_cents: null,
        stripe_created_at: o.stripe_created_at ?? null,
        last_synced_at: null,
      }));
    return [...ours, ...stripeOnly].sort((a, b) =>
      (b.stripe_created_at ?? '').localeCompare(a.stripe_created_at ?? ''));
  }, [rows, lastRun]);
  const count = (t: Tab) => inAccount.filter((r) => inTab(r, t)).length;
  const visible = inAccount.filter((r) => {
    if (!inTab(r, tab)) return false;
    if (!search) return true;
    const q = search.toLowerCase();
    return [r.customer_email, r.customer_name, r.company_name, r.stripe_subscription_id]
      .some((v) => v?.toLowerCase().includes(q));
  });
  if (tab === 'trial') {
    visible.sort((a, b) => (a.trial_end ?? '9999').localeCompare(b.trial_end ?? '9999'));
  }
  const unlinked = inAccount.filter((r) => !r.tenant_id).length;

  return (
    <div className="space-y-6">
      <div className={cn('flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between', PAGE_HEADER)}>
        <div className={PAGE_HEADER_TEXT}>
          <h1 className={cn('text-2xl sm:text-3xl font-bold tracking-tight', PAGE_TITLE)}>Subscriptions</h1>
          <p className={cn('text-sm text-muted-foreground', PAGE_DESCRIPTION)}>
            {rows ? `${count('active')} active` : 'Loading…'}
            {lastRun?.finished_at && ` · checked against Stripe ${ago(lastRun.finished_at)}`}
          </p>
        </div>
        <div className={HEADER_ACTIONS}>
          <Button variant="outline" className="h-8 gap-2 rounded-full" onClick={() => void syncWithStripe()} disabled={syncing}>
            {syncing ? <Loader2 className="h-4 w-4 animate-spin" /> : <StripeMark className="h-4 w-4" />}
            {syncing ? 'Syncing…' : 'Sync with Stripe'}
          </Button>
        </div>
      </div>

      <FilterSearch
        scopeLabel="Subscriptions"
        value={search}
        onChange={setSearch}
        placeholder="Search by email, name or company..."
      />

      <div className="flex flex-wrap items-center gap-1.5">
        {TABS.map((t) => (
          <FilterChip key={t.id} active={tab === t.id} onClick={() => setTab(t.id)}>
            {`${t.label}${rows ? ` (${count(t.id)})` : ''}`}
          </FilterChip>
        ))}
        {unlinked > 0 && (
          <span className="ml-auto text-xs text-muted-foreground">
            {unlinked} of these belong to companies deleted here
          </span>
        )}
      </div>

      <Card className="overflow-hidden">
        {!rows ? (
          <div className="space-y-3 p-4">
            {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-6 w-full" />)}
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Customer name</TableHead>
                <TableHead>Customer email</TableHead>
                <TableHead>Company</TableHead>
                <TableHead>Status</TableHead>
                {tab === 'trial' && <TableHead>Trial ends</TableHead>}
                <TableHead>Stripe</TableHead>
                <TableHead>Balance</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visible.map((r) => {
                const st = STATUS[r.status] ?? { label: r.status, className: 'border-border bg-muted text-muted-foreground' };
                return (
                  <TableRow
                    key={r.id}
                    className={r.tenant_id ? 'cursor-pointer' : undefined}
                    onClick={() => r.tenant_id && router.push(`/admin/rentals/${r.tenant_id}`)}
                  >
                    <TableCell className="font-medium text-foreground whitespace-nowrap">{r.customer_name ?? '—'}</TableCell>
                    <TableCell className="text-muted-foreground whitespace-nowrap">{r.customer_email ?? '—'}</TableCell>
                    <TableCell className="whitespace-nowrap">
                      {r.tenant_id
                        ? (r.company_name ?? '—')
                        : <span className="text-muted-foreground italic">Deleted company</span>}
                    </TableCell>
                    <TableCell>
                      {tab === 'trial' ? (
                        r.has_card === undefined
                          ? <span className="text-muted-foreground">—</span>
                          : r.has_card
                            ? <Pill className="border-success/30 bg-success/10 text-success">Card</Pill>
                            : <Pill className="border-destructive/30 bg-destructive/10 text-destructive">No card</Pill>
                      ) : (
                      <div className="flex flex-wrap gap-1">
                        <Pill className={st.className}>{st.label}</Pill>
                        {r.pause_collection && r.status !== 'paused' && (
                          <Pill className="border-border bg-muted text-muted-foreground">Collection paused</Pill>
                        )}
                        {r.paused_by_us && !r.pause_collection && r.status !== 'paused' && (
                          <Pill className="border-border bg-muted text-muted-foreground">Paused</Pill>
                        )}
                      </div>
                      )}
                    </TableCell>
                    {tab === 'trial' && (
                      <TableCell className="whitespace-nowrap text-sm">
                        {r.trial_end
                          ? <>{shortDate(r.trial_end)}<span className="text-muted-foreground"> · {daysLeft(r.trial_end)}</span></>
                          : <span className="text-muted-foreground">—</span>}
                      </TableCell>
                    )}
                    <TableCell className="whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                      <a
                        href={`https://dashboard.stripe.com/subscriptions/${r.stripe_subscription_id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={r.stripe_subscription_id}
                        className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline dark:text-[hsl(var(--v2-link,var(--primary)))]"
                      >
                        Open in Stripe{r.stripe_account === 'uk' ? ' UK' : ''}
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-xs font-medium">
                      {r.due_cents == null
                        ? <span className="text-muted-foreground">—</span>
                        : r.due_cents > 0
                          ? <span className="text-destructive">{money(r.due_cents)} due</span>
                          : <span className="text-success">Nothing due</span>}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
        {rows && visible.length === 0 && (
          <NoMatchState noun="subscriptions" onClear={() => { setSearch(''); setTab('all'); }} />
        )}
      </Card>
    </div>
  );
}
