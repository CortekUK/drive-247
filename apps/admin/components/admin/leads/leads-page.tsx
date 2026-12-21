'use client';

/**
 * Leads and Contacted — two tabs of Rental Companies (Ghulam, 21–22 Dec 2026).
 *
 * A LEAD started the drive-247.com signup and has no portal yet, card or not.
 * Once their portal exists they are a customer and leave both lists for good:
 * public.admin_leads() checks for the company every time. They then show under
 * Subscriptions (trial).
 *
 * Leads: people nobody on our side has contacted yet. Each row is kept simple
 * (Ghulam, 22 Dec): the name, an Info button (everything else, in a dialog),
 * where they came from, the step they stopped at, when they dropped off, which
 * automatic messages went (an Email and a Text pill, or Send now), the PostHog
 * recording, the log, and Contact.
 *
 * Contacted: leads Bryan emailed, texted or called (lead-contact), with their
 * last contact and the promo code he gave them.
 *
 * Data: admin_leads(), admin_lead_events(), lead_outreach_settings.
 * Sending: lead-dropoff-run (automatic, every 10 minutes) and lead-contact.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarCheck, Info, Loader2, Mail, MessageSquare, PlayCircle, RefreshCw, ScrollText, Send, Settings2, UserPlus } from 'lucide-react';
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
import { LeadInfoDialog, LeadLogDialog, LeadSettingsDialog } from './lead-dialogs';
import { AddLeadDialog, LeadContactDialog } from './lead-contact';
import { ago, Pill, posthogRecordingUrl, shortDateTime, sourceOf, STEP, type LeadRow } from './lead-model';

export type LeadsView = 'leads' | 'contacted';

type Chip = 'all' | 'details' | 'business' | 'card' | 'call' | 'offer' | 'meta' | 'google';

const CHIPS: Record<LeadsView, Array<{ id: Chip; label: string }>> = {
  leads: [
    { id: 'all', label: 'All' },
    { id: 'details', label: 'Stopped at details' },
    { id: 'business', label: 'Stopped at business' },
    { id: 'card', label: 'Stopped at card' },
    { id: 'meta', label: 'Meta ads' },
    { id: 'google', label: 'Google ads' },
    { id: 'call', label: 'Call booked' },
  ],
  contacted: [
    { id: 'all', label: 'All' },
    { id: 'offer', label: 'Given an offer' },
    { id: 'call', label: 'Call booked' },
  ],
};

function inChip(r: LeadRow, chip: Chip): boolean {
  switch (chip) {
    case 'details':
    case 'business':
    case 'card':
      return (r.last_step ?? 'details') === chip;
    case 'meta':
    case 'google':
      return r.source === chip;
    case 'call':
      return !!r.next_call_at;
    case 'offer':
      return !!r.offer_code;
    default:
      return true;
  }
}

const CONTACT_KIND: Record<string, string> = {
  contact_email: 'Emailed',
  contact_sms: 'Texted',
  contact_call: 'Called',
};

const SENT = 'border-success/30 bg-success/10 text-success';

export function LeadsPage({ view = 'leads' }: { view?: LeadsView }) {
  const [rows, setRows] = useState<LeadRow[] | null>(null);
  const [chip, setChip] = useState<Chip>('all');
  const [search, setSearch] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [infoFor, setInfoFor] = useState<LeadRow | null>(null);
  const [logFor, setLogFor] = useState<LeadRow | null>(null);
  const [contactFor, setContactFor] = useState<LeadRow | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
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
  useEffect(() => setChip('all'), [view]);

  // ?lead=<id> (from the team alert email) opens that lead's log. Read from the
  // address bar: this renders inside Rental Companies, which has no Suspense
  // boundary for useSearchParams.
  useEffect(() => {
    if (!rows) return;
    const wanted = new URL(window.location.href).searchParams.get('lead');
    const hit = wanted ? rows.find((r) => r.lead_id === wanted) : null;
    if (hit) setLogFor(hit);
  }, [rows]);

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
      toast.error(data?.error ?? 'Could not send the messages');
      return;
    }
    toast.success(`Email: ${data.result?.email ?? '—'}. Text: ${data.result?.sms ?? '—'}.`);
    void load();
  };

  // Keep an open contact window on the fresh row after a send.
  useEffect(() => {
    if (!rows) return;
    setContactFor((c) => (c ? rows.find((r) => r.lead_id === c.lead_id) ?? c : c));
  }, [rows]);

  const q = search.trim().toLowerCase();
  const mine = useMemo(
    () =>
      (rows ?? []).filter(
        (r) =>
          (view === 'contacted' ? !!r.contacted_at : !r.contacted_at) &&
          (!q || [r.full_name, r.email, r.phone, r.city_state].some((v) => (v ?? '').toLowerCase().includes(q))),
      ),
    [rows, q, view],
  );
  const visible = mine.filter((r) => inChip(r, chip));
  const count = (c: Chip) => mine.filter((r) => inChip(r, c)).length;

  return (
    <div className="space-y-6">
      <div className={cn('flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between', PAGE_HEADER)}>
        <div className={PAGE_HEADER_TEXT}>
          <div className="flex items-center gap-2">
            <h1 className={cn('text-2xl sm:text-3xl font-bold tracking-tight', PAGE_TITLE)}>{view === 'contacted' ? 'Contacted' : 'Leads'}</h1>
            <Button variant="ghost" size="sm" className="h-8 w-8 rounded-full p-0" onClick={() => void refresh()} disabled={refreshing} aria-label="Refresh">
              <RefreshCw className={cn('h-4 w-4', refreshing && 'animate-spin')} />
            </Button>
          </div>
          <p className={cn('text-sm text-muted-foreground', PAGE_DESCRIPTION)}>
            {view === 'contacted'
              ? 'Leads we have emailed, texted or called. Once they make their portal they move to Subscriptions.'
              : 'People who started signing up and have no portal yet.'}
          </p>
        </div>
        <div className={HEADER_ACTIONS}>
          <Button variant="outline" className="h-8 gap-2 rounded-full" onClick={() => setAddOpen(true)}>
            <UserPlus className="h-4 w-4" />
            Add a lead
          </Button>
          <Button variant="outline" className="h-8 gap-2 rounded-full" onClick={() => setSettingsOpen(true)}>
            <Settings2 className="h-4 w-4" />
            Automatic messages
          </Button>
        </div>
      </div>

      <FilterSearch scopeLabel={view === 'contacted' ? 'Contacted' : 'Leads'} value={search} onChange={setSearch} placeholder="Search by name, email, phone or city..." />

      <div className="flex flex-wrap items-center gap-1.5">
        {CHIPS[view].map((c) => (
          <FilterChip key={c.id} active={chip === c.id} onClick={() => setChip(c.id)}>
            {`${c.label}${rows ? ` (${count(c.id)})` : ''}`}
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
            <NoMatchState noun={view === 'contacted' ? 'contacted leads' : 'leads'} onClear={() => { setSearch(''); setChip('all'); }} />
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Info</TableHead>
                <TableHead>Source</TableHead>
                {view === 'leads' ? (
                  <>
                    <TableHead>Stopped at</TableHead>
                    <TableHead>Dropped off</TableHead>
                    <TableHead>Automatic message</TableHead>
                  </>
                ) : (
                  <>
                    <TableHead>Last contact</TableHead>
                    <TableHead>Offer</TableHead>
                  </>
                )}
                <TableHead>Recording</TableHead>
                <TableHead className="text-right">Log</TableHead>
                <TableHead className="text-right"><span className="sr-only">Contact</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visible.map((r) => {
                const step = STEP[r.last_step ?? 'details'] ?? STEP.details;
                const src = sourceOf(r);
                const rec = posthogRecordingUrl(r);
                const due = r.dropoff_due_at && !r.dropoff_sent_at ? new Date(r.dropoff_due_at).getTime() : null;
                return (
                  <TableRow key={r.lead_id}>
                    <TableCell className="font-medium text-foreground">
                      {r.full_name || r.email || 'No name'}
                      {r.next_call_at && (
                        <div className="mt-0.5 flex items-center gap-1 text-xs font-normal text-success">
                          <CalendarCheck className="h-3 w-3" /> Call {shortDateTime(r.next_call_at)}
                        </div>
                      )}
                    </TableCell>
                    <TableCell>
                      <Button variant="outline" size="sm" className="h-7 gap-1.5" onClick={() => setInfoFor(r)}>
                        <Info className="h-3.5 w-3.5" /> Info
                      </Button>
                    </TableCell>
                    <TableCell>
                      <Pill className={src.className}>{src.label}</Pill>
                    </TableCell>
                    {view === 'leads' ? (
                      <>
                        <TableCell>
                          <Pill className={step.className}>{step.label}</Pill>
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-sm" title={shortDateTime(r.updated_at)}>
                          {ago(r.updated_at)}
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          {r.dropoff_email_at || r.dropoff_sms_at ? (
                            <div className="flex flex-wrap gap-1">
                              {r.dropoff_email_at && (
                                <Pill className={SENT}><Mail className="mr-1 inline h-3 w-3" />Email</Pill>
                              )}
                              {r.dropoff_sms_at && (
                                <Pill className={SENT}><MessageSquare className="mr-1 inline h-3 w-3" />Text</Pill>
                              )}
                            </div>
                          ) : r.added_by ? (
                            <span className="text-xs text-muted-foreground">Not for leads added by hand</span>
                          ) : due && due > Date.now() ? (
                            <span className="text-xs text-muted-foreground">Goes {inLabel(r.dropoff_due_at!)}</span>
                          ) : r.email || r.phone ? (
                            <Button variant="outline" size="sm" className="h-7 gap-1.5" disabled={sending !== null} onClick={() => void sendNow(r)}>
                              {sending === r.lead_id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                              Send now
                            </Button>
                          ) : (
                            <span className="text-xs text-muted-foreground">No email or phone</span>
                          )}
                        </TableCell>
                      </>
                    ) : (
                      <>
                        <TableCell className="whitespace-nowrap text-sm">
                          {r.last_contact_at ? (
                            <>
                              {CONTACT_KIND[r.last_contact_kind ?? ''] ?? 'Contacted'}{' '}
                              <span className="text-muted-foreground">{ago(r.last_contact_at)}</span>
                            </>
                          ) : (
                            <span className="text-muted-foreground">Moved here {ago(r.contacted_at!)}</span>
                          )}
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          {r.offer_code ? (
                            <Pill className="border-primary/30 bg-primary/10 font-mono text-primary" >{r.offer_code}</Pill>
                          ) : (
                            <span className="text-xs text-muted-foreground">—</span>
                          )}
                        </TableCell>
                      </>
                    )}
                    <TableCell className="whitespace-nowrap">
                      {rec ? (
                        <a href={rec} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
                          <PlayCircle className="h-3.5 w-3.5" /> Watch
                        </a>
                      ) : (
                        <span className="text-xs text-muted-foreground" title="This visit is not in PostHog">None</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button variant="ghost" size="sm" className="h-7 gap-1.5" onClick={() => setLogFor(r)}>
                        <ScrollText className="h-3.5 w-3.5" />
                        {r.event_count ? r.event_count : ''}
                      </Button>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button size="sm" className="h-7" onClick={() => setContactFor(r)}>
                        Contact
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </Card>

      <LeadInfoDialog lead={infoFor} onOpenChange={(o) => !o && setInfoFor(null)} />
      <LeadLogDialog lead={logFor} onOpenChange={(o) => !o && setLogFor(null)} />
      <LeadContactDialog lead={contactFor} onOpenChange={(o) => !o && setContactFor(null)} onChanged={() => void load()} />
      <LeadSettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} onSaved={() => void load()} />
      <AddLeadDialog open={addOpen} onOpenChange={setAddOpen} onAdded={() => void load()} />
    </div>
  );
}

function inLabel(iso: string): string {
  const mins = Math.max(1, Math.round((new Date(iso).getTime() - Date.now()) / 60000));
  if (mins < 60) return `in ${mins} min`;
  const h = Math.round(mins / 60);
  return `in ${h} hour${h === 1 ? '' : 's'}`;
}
