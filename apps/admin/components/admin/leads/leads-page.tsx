'use client';

/**
 * /admin/leads — Brian's leads (Ghulam, 21 Dec 2026).
 *
 * A LEAD started the drive-247.com signup and has no portal yet, card or not.
 * Once their portal exists they are a customer (Rental Companies) and leave
 * this list for good: public.admin_leads() checks for the company every time.
 *
 * Each row: what they told us, the step they stopped at, their PostHog
 * recording, whether the drop-off email/SMS went (and when it will), a call
 * they booked on Brian's calendar, and the lead log (every step, message and
 * team alert with its status). "Messages & alerts" edits the ONE drop-off
 * email and SMS, the delay, who on our side is told, and the lead line number.
 *
 * Data: admin_leads(), admin_lead_events(), lead_outreach_settings.
 * Sending: the lead-dropoff-run edge function (cron every 10 minutes).
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { CalendarCheck, Loader2, MoreHorizontal, PlayCircle, RefreshCw, ScrollText, Send, Settings2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { FilterChip, FilterSearch } from '@/components/admin/filter-primitives';
import { HEADER_ACTIONS, PAGE_DESCRIPTION, PAGE_HEADER, PAGE_HEADER_TEXT, PAGE_TITLE } from '@/components/admin/header-buttons';
import { NoMatchState } from '@/components/admin/empty-state';
import { toast } from '@/components/ui/sonner';
import { LeadLogDialog, LeadSettingsDialog } from './lead-dialogs';
import { ago, Pill, posthogRecordingUrl, shortDateTime, STEP, type LeadRow } from './lead-model';

type Tab = 'all' | 'details' | 'business' | 'card' | 'messaged' | 'call';

const TABS: Array<{ id: Tab; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'details', label: 'Stopped at details' },
  { id: 'business', label: 'Stopped at business' },
  { id: 'card', label: 'Stopped at card' },
  { id: 'messaged', label: 'Messaged' },
  { id: 'call', label: 'Call booked' },
];

function inTab(r: LeadRow, tab: Tab): boolean {
  switch (tab) {
    case 'details':
    case 'business':
    case 'card':
      return (r.last_step ?? 'details') === tab;
    case 'messaged':
      return !!r.dropoff_sent_at;
    case 'call':
      return !!r.next_call_at;
    default:
      return true;
  }
}

export function LeadsPage() {
  const params = useSearchParams();
  const [rows, setRows] = useState<LeadRow[] | null>(null);
  const [tab, setTab] = useState<Tab>('all');
  const [search, setSearch] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [logFor, setLogFor] = useState<LeadRow | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [sending, setSending] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('admin_leads');
    if (error) {
      console.error('[leads] admin_leads failed', error);
      toast.error('Could not load the leads');
      setRows((r) => r ?? []);
      return;
    }
    setRows(Array.isArray(data) ? (data as LeadRow[]) : []);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // ?lead=<id> (from the team alert email) opens that lead's log.
  const wanted = params.get('lead');
  useEffect(() => {
    if (!wanted || !rows) return;
    const hit = rows.find((r) => r.lead_id === wanted);
    if (hit) setLogFor(hit);
  }, [wanted, rows]);

  const refresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const sendNow = async (r: LeadRow) => {
    setSending(r.lead_id);
    const { data, error } = await supabase.functions.invoke('lead-dropoff-run', {
      body: { action: 'send_now', leadId: r.lead_id },
    });
    setSending(null);
    if (error || !data?.success) {
      toast.error(data?.error ?? 'Could not send the drop-off messages');
      return;
    }
    toast.success(`Sent. Email: ${data.result?.email ?? '—'}. SMS: ${data.result?.sms ?? '—'}.`);
    void load();
  };

  const q = search.trim().toLowerCase();
  const matching = useMemo(
    () =>
      (rows ?? []).filter(
        (r) =>
          !q ||
          [r.full_name, r.email, r.phone, r.city_state].some((v) => (v ?? '').toLowerCase().includes(q)),
      ),
    [rows, q],
  );
  const visible = matching.filter((r) => inTab(r, tab));
  const count = (t: Tab) => matching.filter((r) => inTab(r, t)).length;

  return (
    <div className="space-y-6">
      <div className={cn('flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between', PAGE_HEADER)}>
        <div className={PAGE_HEADER_TEXT}>
          <h1 className={cn('text-2xl sm:text-3xl font-bold tracking-tight', PAGE_TITLE)}>Leads</h1>
          <p className={cn('text-sm text-muted-foreground', PAGE_DESCRIPTION)}>
            People who started signing up and have no portal yet. Once their portal is made they move to Rental Companies.
          </p>
        </div>
        <div className={HEADER_ACTIONS}>
          <Button variant="outline" className="h-8 gap-2 rounded-full" onClick={() => void refresh()} disabled={refreshing}>
            <RefreshCw className={cn('h-4 w-4', refreshing && 'animate-spin')} />
            Refresh
          </Button>
          <Button variant="outline" className="h-8 gap-2 rounded-full" onClick={() => setSettingsOpen(true)}>
            <Settings2 className="h-4 w-4" />
            Messages &amp; alerts
          </Button>
        </div>
      </div>

      <FilterSearch scopeLabel="Leads" value={search} onChange={setSearch} placeholder="Search by name, email, phone or city..." />

      <div className="flex flex-wrap items-center gap-1.5">
        {TABS.map((t) => (
          <FilterChip key={t.id} active={tab === t.id} onClick={() => setTab(t.id)}>
            {`${t.label}${rows ? ` (${count(t.id)})` : ''}`}
          </FilterChip>
        ))}
      </div>

      <Card className="overflow-hidden">
        {!rows ? (
          <div className="space-y-3 p-4">
            {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-6 w-full" />)}
          </div>
        ) : visible.length === 0 ? (
          <div className="p-6">
            <NoMatchState noun="leads" onClear={() => { setSearch(''); setTab('all'); }} />
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Lead</TableHead>
                <TableHead>What they told us</TableHead>
                <TableHead>Stopped at</TableHead>
                <TableHead>Last active</TableHead>
                <TableHead>Drop-off message</TableHead>
                <TableHead>Recording</TableHead>
                <TableHead className="text-right">Log</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visible.map((r) => {
                const step = STEP[r.last_step ?? 'details'] ?? STEP.details;
                const rec = posthogRecordingUrl(r);
                return (
                  <TableRow key={r.lead_id} className="cursor-pointer" onClick={() => setLogFor(r)}>
                    <TableCell className="align-top">
                      <div className="font-medium text-foreground">{r.full_name || '—'}</div>
                      <div className="text-xs text-muted-foreground">{r.email ?? '—'}</div>
                      {r.phone && <div className="text-xs text-muted-foreground">{r.phone}</div>}
                    </TableCell>
                    <TableCell className="align-top text-xs text-muted-foreground">
                      {[
                        r.fleet_size && `${r.fleet_size} cars`,
                        r.city_state,
                        r.heard_about && `heard via ${r.heard_about === 'other' && r.heard_about_other ? r.heard_about_other : r.heard_about}`,
                        r.promo_code && `code ${r.promo_code}`,
                      ]
                        .filter(Boolean)
                        .join(' · ') || '—'}
                    </TableCell>
                    <TableCell className="align-top">
                      <div className="flex flex-wrap gap-1">
                        <Pill className={step.className}>{step.label}</Pill>
                        {r.has_login && <Pill className="border-border bg-muted text-muted-foreground">Has a login</Pill>}
                        {r.next_call_at && (
                          <Pill className="border-success/30 bg-success/10 text-success">
                            <CalendarCheck className="mr-1 inline h-3 w-3" />
                            Call {shortDateTime(r.next_call_at)}
                          </Pill>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="align-top whitespace-nowrap text-sm">
                      {ago(r.updated_at)}
                      <div className="text-xs text-muted-foreground">started {shortDateTime(r.created_at)}</div>
                    </TableCell>
                    <TableCell className="align-top whitespace-nowrap text-sm">
                      {r.dropoff_sent_at ? (
                        <span className="text-success">Sent {ago(r.dropoff_sent_at)}</span>
                      ) : r.dropoff_due_at ? (
                        new Date(r.dropoff_due_at).getTime() > Date.now() ? (
                          <span className="text-muted-foreground">Goes {inLabel(r.dropoff_due_at)}</span>
                        ) : (
                          <span className="text-muted-foreground">Going out now</span>
                        )
                      ) : (
                        <span className="text-muted-foreground">Not automatic</span>
                      )}
                    </TableCell>
                    <TableCell className="align-top whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                      {rec ? (
                        <a
                          href={rec}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                        >
                          <PlayCircle className="h-3.5 w-3.5" /> Watch
                        </a>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell className="align-top text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                      <Button variant="outline" size="sm" className="h-7 gap-1.5" onClick={() => setLogFor(r)}>
                        <ScrollText className="h-3.5 w-3.5" />
                        Log{r.event_count ? ` (${r.event_count})` : ''}
                      </Button>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="sm" className="ml-1 h-7 w-7 p-0" aria-label="More">
                            {sending === r.lead_id ? <Loader2 className="h-4 w-4 animate-spin" /> : <MoreHorizontal className="h-4 w-4" />}
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem disabled={!r.email || sending !== null} onClick={() => void sendNow(r)}>
                            <Send className="mr-2 h-4 w-4" />
                            {r.dropoff_sent_at ? 'Send the drop-off messages again' : 'Send the drop-off messages now'}
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </Card>

      <LeadLogDialog lead={logFor} onOpenChange={(o) => !o && setLogFor(null)} />
      <LeadSettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} onSaved={() => void load()} />
    </div>
  );
}

function inLabel(iso: string): string {
  const mins = Math.max(1, Math.round((new Date(iso).getTime() - Date.now()) / 60000));
  if (mins < 60) return `in ${mins} min`;
  const h = Math.round(mins / 60);
  return `in ${h} hour${h === 1 ? '' : 's'}`;
}
