'use client';

/**
 * Rental Companies → Cancel requests (22 Dec 2026).
 *
 * Every company that asked to cancel its Drive247 subscription, in one place,
 * with a button that cancels it in Stripe and in Drive247 together
 * (admin-cancel-subscription). "Who is cancelled must not be charged": the
 * default cancels today and voids every unpaid bill, so no retry or reminder
 * reaches a company that has left. "At the end of the paid period" is there for
 * a company that paid for the month and keeps it.
 *
 * A request that came by text, call or email has no row of its own, so
 * "Cancel a company" picks any company whose subscription is still running and
 * records the request as it cancels.
 *
 * Decline answers a request without touching the subscription
 * (approve-cancellation-request, decision "reject").
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ExternalLink, Loader2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { FilterChip, FilterSearch } from '@/components/admin/filter-primitives';
import { HEADER_ACTIONS, PAGE_DESCRIPTION, PAGE_HEADER, PAGE_HEADER_TEXT, PAGE_TITLE } from '@/components/admin/header-buttons';
import { NoMatchState } from '@/components/admin/empty-state';
import { confirmDialog } from '@/components/ui/confirm';
import { toast } from '@/components/ui/sonner';

const LIVE = ['active', 'trialing', 'past_due', 'unpaid', 'paused', 'incomplete'];

interface Sub {
  tenant_id: string;
  status: string;
  amount: number | null;
  currency: string | null;
  interval: string | null;
  stripe_subscription_id: string;
  stripe_account: string | null;
  current_period_end: string | null;
  cancel_at: string | null;
  pause_collection: string | null;
}

interface RequestRow {
  id: string;
  tenant_id: string;
  status: 'pending' | 'approved' | 'rejected';
  note: string | null;
  admin_note: string | null;
  created_at: string;
  reviewed_at: string | null;
  company_name: string;
  requester_name: string | null;
  requester_email: string | null;
}

/** Who to cancel, as the dialog needs it. */
interface Target {
  tenantId: string;
  companyName: string;
  requestId?: string;
}

type Tab = 'waiting' | 'done' | 'all';
const TABS: { id: Tab; label: string }[] = [
  { id: 'waiting', label: 'Waiting' },
  { id: 'done', label: 'Done' },
  { id: 'all', label: 'All' },
];

const STATUS: Record<string, { label: string; className: string }> = {
  active: { label: 'Active', className: 'border-success/30 bg-success/10 text-success' },
  trialing: { label: 'Trialing', className: 'border-primary/30 bg-primary/10 text-primary' },
  past_due: { label: 'Past due', className: 'border-destructive/30 bg-destructive/10 text-destructive' },
  unpaid: { label: 'Unpaid', className: 'border-destructive/30 bg-destructive/10 text-destructive' },
  paused: { label: 'Paused', className: 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400' },
  canceled: { label: 'Canceled', className: 'border-border bg-muted text-muted-foreground' },
};

const money = (cents: number, currency = 'usd') =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: currency.toUpperCase() }).format(cents / 100);
const shortDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

function Pill({ className, children }: { className: string; children: React.ReactNode }) {
  return (
    <span className={cn('inline-flex items-center rounded border px-1.5 py-0.5 text-[11px] font-medium leading-none whitespace-nowrap', className)}>
      {children}
    </span>
  );
}

/** Reads a function's own error message rather than supabase-js's "non-2xx". */
async function invokeError(error: any): Promise<string> {
  let msg = error?.message ?? String(error);
  try {
    const b = await error?.context?.json?.();
    if (b?.error) msg = b.error;
  } catch { /* keep */ }
  return msg;
}

export function CancelRequestsView() {
  const router = useRouter();
  const [requests, setRequests] = useState<RequestRow[] | null>(null);
  const [subs, setSubs] = useState<Map<string, Sub>>(new Map());
  const [due, setDue] = useState<Map<string, number>>(new Map());
  const [companies, setCompanies] = useState<{ id: string; company_name: string }[]>([]);
  const [tab, setTab] = useState<Tab>('waiting');
  const [search, setSearch] = useState('');
  const [target, setTarget] = useState<Target | null>(null);
  const [picking, setPicking] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [{ data: reqs, error }, { data: liveSubs }, { data: openBills }, { data: tenants }] = await Promise.all([
      (supabase as any)
        .from('go_live_requests')
        .select('id, tenant_id, status, note, admin_note, created_at, reviewed_at, tenants:tenant_id (company_name), requester:requested_by (name, email)')
        .eq('integration_type', 'subscription_cancellation')
        .order('created_at', { ascending: false }),
      (supabase as any)
        .from('tenant_subscriptions')
        .select('tenant_id, status, amount, currency, interval, stripe_subscription_id, stripe_account, stripe_mode, current_period_end, cancel_at, pause_collection, created_at')
        .order('created_at', { ascending: false }),
      (supabase as any)
        .from('tenant_subscription_invoices')
        .select('tenant_id, amount_due, amount_paid')
        .eq('status', 'open'),
      (supabase as any).from('tenants').select('id, company_name').order('company_name'),
    ]);
    if (error) {
      toast.error(`Could not load the requests: ${error.message}`);
      setRequests([]);
      return;
    }
    // One subscription per company: the running one, else the most recent.
    const byTenant = new Map<string, Sub>();
    for (const s of (liveSubs ?? []) as (Sub & { stripe_mode: string })[]) {
      if (s.stripe_mode === 'test') continue;
      const cur = byTenant.get(s.tenant_id);
      if (!cur || (!LIVE.includes(cur.status) && LIVE.includes(s.status))) byTenant.set(s.tenant_id, s);
    }
    const owed = new Map<string, number>();
    for (const b of (openBills ?? []) as { tenant_id: string; amount_due: number; amount_paid: number }[]) {
      owed.set(b.tenant_id, (owed.get(b.tenant_id) ?? 0) + Math.max(0, (b.amount_due ?? 0) - (b.amount_paid ?? 0)));
    }
    setSubs(byTenant);
    setDue(owed);
    setCompanies(((tenants ?? []) as { id: string; company_name: string }[])
      .filter((t) => LIVE.includes(byTenant.get(t.id)?.status ?? '')));
    setRequests(((reqs ?? []) as any[]).map((r) => ({
      id: r.id,
      tenant_id: r.tenant_id,
      status: r.status,
      note: r.note,
      admin_note: r.admin_note,
      created_at: r.created_at,
      reviewed_at: r.reviewed_at,
      company_name: r.tenants?.company_name ?? 'Deleted company',
      requester_name: r.requester?.name ?? null,
      requester_email: r.requester?.email ?? null,
    })));
  }, []);

  useEffect(() => { void load(); }, [load]);

  const inTab = (r: RequestRow, t: Tab) => (t === 'all' ? true : t === 'waiting' ? r.status === 'pending' : r.status !== 'pending');
  const count = (t: Tab) => (requests ?? []).filter((r) => inTab(r, t)).length;
  const visible = useMemo(() => (requests ?? []).filter((r) => {
    if (!inTab(r, tab)) return false;
    if (!search) return true;
    const q = search.toLowerCase();
    return [r.company_name, r.requester_name, r.requester_email, r.note].some((v) => v?.toLowerCase().includes(q));
  }), [requests, tab, search]);

  const decline = async (r: RequestRow) => {
    const ok = await confirmDialog({
      title: `Decline ${r.company_name}'s request?`,
      description: 'The request is closed and their subscription keeps running as it is.',
      confirmLabel: 'Decline',
    });
    if (!ok) return;
    setBusyId(r.id);
    const { error } = await supabase.functions.invoke('approve-cancellation-request', {
      body: { requestId: r.id, decision: 'reject' },
    });
    setBusyId(null);
    if (error) {
      toast.error(await invokeError(error));
      return;
    }
    toast.success(`${r.company_name}'s request declined. Nothing changed on their subscription.`);
    void load();
  };

  return (
    <div className="space-y-6">
      <div className={cn('flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between', PAGE_HEADER)}>
        <div className={PAGE_HEADER_TEXT}>
          <h1 className={cn('text-2xl sm:text-3xl font-bold tracking-tight', PAGE_TITLE)}>Cancel requests</h1>
          <p className={cn('text-sm text-muted-foreground', PAGE_DESCRIPTION)}>
            {requests ? `${count('waiting')} waiting` : 'Loading…'} · cancelling here stops billing in Stripe and in Drive247
          </p>
        </div>
        <div className={HEADER_ACTIONS}>
          <Button variant="outline" className="h-8 rounded-full" onClick={() => setPicking(true)}>
            Cancel a company
          </Button>
        </div>
      </div>

      <FilterSearch scopeLabel="Cancel requests" value={search} onChange={setSearch} placeholder="Search by company, person or reason..." />

      <div className="flex flex-wrap items-center gap-1.5">
        {TABS.map((t) => (
          <FilterChip key={t.id} active={tab === t.id} onClick={() => setTab(t.id)}>
            {`${t.label}${requests ? ` (${count(t.id)})` : ''}`}
          </FilterChip>
        ))}
      </div>

      <Card className="overflow-hidden">
        {!requests ? (
          <div className="space-y-3 p-4">
            {Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-6 w-full" />)}
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Company</TableHead>
                <TableHead>Asked</TableHead>
                <TableHead>Reason</TableHead>
                <TableHead>Subscription</TableHead>
                <TableHead>Unpaid</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visible.map((r) => {
                const s = subs.get(r.tenant_id);
                const running = !!s && LIVE.includes(s.status);
                const st = s ? (STATUS[s.status] ?? { label: s.status, className: 'border-border bg-muted text-muted-foreground' }) : null;
                const owed = due.get(r.tenant_id) ?? 0;
                return (
                  <TableRow key={r.id} className="cursor-pointer align-top" onClick={() => router.push(`/admin/rentals/${r.tenant_id}`)}>
                    <TableCell className="font-medium text-foreground whitespace-nowrap">{r.company_name}</TableCell>
                    <TableCell className="whitespace-nowrap text-sm">
                      {shortDate(r.created_at)}
                      {(r.requester_name || r.requester_email) && (
                        <div className="text-xs text-muted-foreground">{r.requester_name ?? r.requester_email}</div>
                      )}
                    </TableCell>
                    <TableCell className="max-w-[280px] text-sm text-muted-foreground">
                      <span className="line-clamp-2">{r.note ?? '—'}</span>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      {!s ? <span className="text-muted-foreground">—</span> : (
                        <div className="space-y-1">
                          <div className="flex flex-wrap gap-1">
                            {st && <Pill className={st.className}>{st.label}</Pill>}
                            {running && s.pause_collection && <Pill className="border-border bg-muted text-muted-foreground">Billing paused</Pill>}
                            {running && s.cancel_at && <Pill className="border-border bg-muted text-muted-foreground">Ends {shortDate(s.cancel_at)}</Pill>}
                          </div>
                          {s.amount != null && (
                            <div className="text-xs text-muted-foreground">
                              {money(s.amount, s.currency ?? 'usd')} / {s.interval ?? 'month'}
                              {' · '}
                              <a
                                href={`https://dashboard.stripe.com/subscriptions/${s.stripe_subscription_id}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={(e) => e.stopPropagation()}
                                className="inline-flex items-center gap-0.5 text-primary hover:underline"
                              >
                                Stripe{s.stripe_account === 'uk' ? ' UK' : ''} <ExternalLink className="h-3 w-3" />
                              </a>
                            </div>
                          )}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-xs font-medium">
                      {owed > 0 ? <span className="text-destructive">{money(owed, s?.currency ?? 'usd')}</span> : <span className="text-muted-foreground">Nothing</span>}
                    </TableCell>
                    <TableCell className="text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                      {r.status === 'pending' ? (
                        <div className="inline-flex gap-2">
                          {running && (
                            <Button
                              size="sm"
                              variant="destructive"
                              className="h-8 rounded-full"
                              disabled={busyId === r.id}
                              onClick={() => setTarget({ tenantId: r.tenant_id, companyName: r.company_name, requestId: r.id })}
                            >
                              Cancel subscription
                            </Button>
                          )}
                          <Button size="sm" variant="outline" className="h-8 rounded-full" disabled={busyId === r.id} onClick={() => void decline(r)}>
                            {busyId === r.id ? <Loader2 className="h-4 w-4 animate-spin" /> : running ? 'Decline' : 'Close'}
                          </Button>
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground">
                          {r.status === 'approved' ? 'Cancelled' : 'Declined'}
                          {r.reviewed_at ? ` · ${shortDate(r.reviewed_at)}` : ''}
                        </span>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
        {requests && visible.length === 0 && (
          tab === 'waiting' && !search
            ? <p className="p-8 text-center text-sm text-muted-foreground">No company is waiting to cancel.</p>
            : <NoMatchState noun="requests" onClear={() => { setSearch(''); setTab('all'); }} />
        )}
      </Card>

      <PickCompanyDialog
        open={picking}
        companies={companies}
        onClose={() => setPicking(false)}
        onPick={(c) => { setPicking(false); setTarget({ tenantId: c.id, companyName: c.company_name }); }}
      />
      <CancelDialog
        target={target}
        sub={target ? subs.get(target.tenantId) ?? null : null}
        owed={target ? due.get(target.tenantId) ?? 0 : 0}
        onClose={() => setTarget(null)}
        onDone={() => { setTarget(null); void load(); }}
      />
    </div>
  );
}

/** For a request that came by text, call or email: any company still billed. */
function PickCompanyDialog({ open, companies, onClose, onPick }: {
  open: boolean;
  companies: { id: string; company_name: string }[];
  onClose: () => void;
  onPick: (c: { id: string; company_name: string }) => void;
}) {
  const [q, setQ] = useState('');
  useEffect(() => { if (open) setQ(''); }, [open]);
  const list = companies.filter((c) => c.company_name.toLowerCase().includes(q.toLowerCase())).slice(0, 50);
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Cancel a company</DialogTitle>
          <DialogDescription>For a cancellation asked by text, call or email. Only companies that are still being billed are listed.</DialogDescription>
        </DialogHeader>
        <Input autoFocus placeholder="Search companies..." value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="max-h-72 overflow-y-auto rounded-md border">
          {list.length === 0 ? (
            <p className="p-4 text-sm text-muted-foreground">No company matches.</p>
          ) : list.map((c) => (
            <button
              key={c.id}
              type="button"
              className="block w-full border-b px-3 py-2 text-left text-sm last:border-b-0 hover:bg-muted"
              onClick={() => onPick(c)}
            >
              {c.company_name}
            </button>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function CancelDialog({ target, sub, owed, onClose, onDone }: {
  target: Target | null;
  sub: Sub | null;
  owed: number;
  onClose: () => void;
  onDone: () => void;
}) {
  const [when, setWhen] = useState<'now' | 'period_end'>('now');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (target) { setWhen('now'); setReason(''); } }, [target]);

  const submit = async () => {
    if (!target) return;
    setBusy(true);
    const { data, error } = await supabase.functions.invoke('admin-cancel-subscription', {
      body: { tenantId: target.tenantId, when, requestId: target.requestId, reason },
    });
    setBusy(false);
    if (error || data?.error) {
      toast.error(error ? await invokeError(error) : data.error);
      return;
    }
    toast.success(
      when === 'now'
        ? `${target.companyName} cancelled in Stripe and Drive247. Nothing more will be charged.`
        : `${target.companyName} ends on ${data?.endsAt ? shortDate(data.endsAt) : 'the end of the paid period'}. No further bill.`,
    );
    onDone();
  };

  const periodEnd = sub?.current_period_end ? shortDate(sub.current_period_end) : null;
  return (
    <Dialog open={!!target} onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Cancel {target?.companyName}&rsquo;s subscription?</DialogTitle>
          <DialogDescription>
            {sub?.amount != null ? `${money(sub.amount, sub.currency ?? 'usd')} / ${sub.interval ?? 'month'}. ` : ''}
            This is done in Stripe and in Drive247 together, and the company gets an email confirming it.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2">
          {([
            { id: 'now', title: 'Cancel now', body: owed > 0
              ? `Ends today. The unpaid ${money(owed, sub?.currency ?? 'usd')} is cancelled too, so nothing more is charged.`
              : 'Ends today. Nothing more is charged.' },
            { id: 'period_end', title: 'At the end of the paid period', body: periodEnd
              ? `They keep access until ${periodEnd}, then it ends. No further bill.`
              : 'They keep access until the period they paid for ends. No further bill.' },
          ] as const).map((o) => (
            <button
              key={o.id}
              type="button"
              onClick={() => setWhen(o.id)}
              className={cn(
                'block w-full rounded-lg border p-3 text-left transition-colors',
                when === o.id ? 'border-primary bg-primary/5' : 'hover:bg-muted',
              )}
            >
              <div className="text-sm font-medium">{o.title}</div>
              <div className="text-xs text-muted-foreground">{o.body}</div>
            </button>
          ))}
          {when === 'period_end' && owed > 0 && (
            <p className="text-xs text-destructive">
              They still owe {money(owed, sub?.currency ?? 'usd')}, and Stripe keeps trying to collect it. Choose Cancel now to stop that.
            </p>
          )}
        </div>

        <Textarea placeholder="Note (optional): why, or how they asked" value={reason} onChange={(e) => setReason(e.target.value)} rows={2} />

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={busy}>Keep subscription</Button>
          <Button variant="destructive" onClick={() => void submit()} disabled={busy}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Cancel subscription'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
