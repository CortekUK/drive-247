'use client';

/**
 * Leads — a tab of Rental Companies (Ghulam, 21–22 Dec 2026).
 *
 * A LEAD started the drive-247.com signup and has no portal yet, card or not.
 * Once their portal exists they are a customer and leave this list for good:
 * public.admin_leads() checks for the company every time.
 *
 * The table is kept quiet (Ghulam, 22 Dec): the name, where they came from,
 * the step they stopped at, the day and time they dropped off, the automatic
 * message as two pills (Email, SMS: grey until sent, press one to send it), when
 * Bryan last got in touch, and Contact, which opens the lead's own page
 * (/admin/leads/<id>). Info, the PostHog recording and the log sit in the ⋯
 * menu. Filters are dropdowns in one bar, so more can join without clutter.
 *
 * Data: admin_leads(). Sending: lead-dropoff-run (send_now, one channel).
 */

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowUpRight, Check, Info, Loader2, Mail, MessageSquare, MoreHorizontal, RefreshCw, ScrollText, Settings2, SlidersHorizontal, UserPlus } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { FilterSearch } from '@/components/admin/filter-primitives';
import { HEADER_ACTIONS, PAGE_DESCRIPTION, PAGE_HEADER, PAGE_HEADER_TEXT, PAGE_TITLE } from '@/components/admin/header-buttons';
import { NoMatchState } from '@/components/admin/empty-state';
import { toast } from '@/components/ui/sonner';
import { LeadInfoDialog, LeadLogDialog, LeadSettingsDialog } from './lead-dialogs';
import { AddLeadDialog } from './lead-contact';
import { PostHogLogo } from './posthog-logo';
import { STEP, dayTime, posthogRecordingUrl, sourceOf, type LeadRow } from './lead-model';

type Status = 'any' | 'new' | 'contacted' | 'call' | 'offer';
const STATUSES: Array<{ value: Status; label: string }> = [
  { value: 'any', label: 'Anyone' },
  { value: 'new', label: 'Not contacted yet' },
  { value: 'contacted', label: 'Contacted' },
  { value: 'call', label: 'Call booked' },
  { value: 'offer', label: 'Given an offer' },
];

function inStatus(r: LeadRow, s: Status) {
  switch (s) {
    case 'new':
      return !r.contacted_at;
    case 'contacted':
      return !!r.contacted_at;
    case 'call':
      return !!r.next_call_at;
    case 'offer':
      return !!r.offer_code;
    default:
      return true;
  }
}

const CONTACT_WORD: Record<string, string> = { contact_email: 'Emailed', contact_sms: 'Texted', contact_call: 'Called' };

export function LeadsPage() {
  const router = useRouter();
  const [rows, setRows] = useState<LeadRow[] | null>(null);
  const [search, setSearch] = useState('');
  const [step, setStep] = useState('any');
  const [source, setSource] = useState('any');
  const [status, setStatus] = useState<Status>('any');
  const [refreshing, setRefreshing] = useState(false);
  const [infoFor, setInfoFor] = useState<LeadRow | null>(null);
  const [logFor, setLogFor] = useState<LeadRow | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [sending, setSending] = useState<string | null>(null);
  const [smsOn, setSmsOn] = useState(true);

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
    void supabase
      .from('lead_outreach_settings')
      .select('sms_enabled')
      .eq('id', true)
      .maybeSingle()
      .then(({ data }) => setSmsOn((data as { sms_enabled?: boolean } | null)?.sms_enabled !== false));
  }, [load]);

  // ?lead=<id> (older team emails) opens that lead's page.
  useEffect(() => {
    const wanted = new URL(window.location.href).searchParams.get('lead');
    if (wanted) router.replace(`/admin/leads/${encodeURIComponent(wanted)}`);
  }, [router]);

  const refresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  /** One pill: the drop-off email or text, sent now by hand. */
  const sendOne = async (r: LeadRow, only: 'email' | 'sms') => {
    const what = only === 'email' ? 'drop-off email' : 'drop-off text';
    if (!window.confirm(`Send the ${what} to ${r.full_name || r.email} now?`)) return;
    setSending(`${r.lead_id}:${only}`);
    const { data, error } = await supabase.functions.invoke('lead-dropoff-run', { body: { action: 'send_now', leadId: r.lead_id, only } });
    setSending(null);
    const outcome = only === 'email' ? data?.result?.email : data?.result?.sms;
    if (error || !data?.success) return toast.error(data?.error ?? `Could not send the ${what}`);
    if (outcome === 'Sent') {
      toast.success(`${only === 'email' ? 'Email' : 'Text'} sent`);
      // Show the pill as sent at once; the reload below confirms it.
      const now = new Date().toISOString();
      setRows((rs) => rs?.map((x) => (x.lead_id === r.lead_id ? { ...x, [only === 'email' ? 'dropoff_email_at' : 'dropoff_sms_at']: now } : x)) ?? rs);
    }
    else toast.error(String(outcome ?? 'Not sent'));
    void load();
  };

  const q = search.trim().toLowerCase();
  const visible = useMemo(
    () =>
      (rows ?? []).filter(
        (r) =>
          (step === 'any' || (r.last_step ?? 'details') === step) &&
          (source === 'any' || (r.source ?? 'direct') === source) &&
          inStatus(r, status) &&
          (!q || [r.full_name, r.email, r.phone, r.city_state].some((v) => (v ?? '').toLowerCase().includes(q))),
      ),
    [rows, q, step, source, status],
  );
  const sources = useMemo(() => Array.from(new Set((rows ?? []).map((r) => r.source ?? 'direct'))).sort(), [rows]);
  const filtered = step !== 'any' || source !== 'any' || status !== 'any';
  const clear = () => {
    setStep('any');
    setSource('any');
    setStatus('any');
    setSearch('');
  };

  return (
    <div className="space-y-6">
      <div className={cn('flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between', PAGE_HEADER)}>
        <div className={PAGE_HEADER_TEXT}>
          <div className="flex items-center gap-2">
            <h1 className={cn('text-2xl sm:text-3xl font-bold tracking-tight', PAGE_TITLE)}>Leads</h1>
            <Button variant="ghost" size="sm" className="h-8 w-8 rounded-full p-0 text-muted-foreground" onClick={() => void refresh()} disabled={refreshing} aria-label="Refresh">
              <RefreshCw className={cn('h-4 w-4', refreshing && 'animate-spin')} />
            </Button>
          </div>
          <p className={cn('text-sm text-muted-foreground', PAGE_DESCRIPTION)}>People who started signing up and have no portal yet.</p>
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

      <FilterSearch scopeLabel="Leads" value={search} onChange={setSearch} placeholder="Search by name, email, phone or city..." />

      {/* One filter bar of dropdowns: a new filter is one more dropdown here. */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-foreground/10 bg-card px-3 py-2">
        <span className="flex items-center gap-1.5 px-1 text-xs font-medium text-muted-foreground">
          <SlidersHorizontal className="h-3.5 w-3.5" /> Filter
        </span>
        <FilterSelect
          value={step}
          onChange={setStep}
          label="Stopped at"
          options={[{ value: 'any', label: 'Any step' }, ...Object.entries(STEP).map(([k, v]) => ({ value: k, label: `Stopped at ${v.label}` }))]}
        />
        <FilterSelect
          value={source}
          onChange={setSource}
          label="Source"
          options={[{ value: 'any', label: 'Any source' }, ...sources.map((k) => ({ value: k, label: sourceOf({ source: k }).label }))]}
        />
        <FilterSelect value={status} onChange={(v) => setStatus(v as Status)} label="Status" options={STATUSES} />
        {filtered && (
          <button type="button" onClick={clear} className="ml-auto px-2 text-xs text-muted-foreground hover:text-foreground">
            Clear
          </button>
        )}
      </div>

      <Card className="overflow-hidden">
        {!rows ? (
          <div className="space-y-3 p-4">
            {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-6 w-full" />)}
          </div>
        ) : visible.length === 0 ? (
          <div className="p-6">
            <NoMatchState noun="leads" onClear={clear} />
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Source</TableHead>
                <TableHead>Stopped at</TableHead>
                <TableHead>Dropped off</TableHead>
                <TableHead>Automatic message</TableHead>
                <TableHead>Contacted</TableHead>
                <TableHead className="w-px"><span className="sr-only">Actions</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visible.map((r) => {
                const rec = posthogRecordingUrl(r);
                const manual = !!r.added_by;
                const busyEmail = sending === `${r.lead_id}:email`;
                const busySms = sending === `${r.lead_id}:sms`;
                return (
                  <TableRow key={r.lead_id}>
                    <TableCell className="font-medium">
                      <Link href={`/admin/leads/${r.lead_id}`} className="hover:underline">
                        {r.full_name || r.email || 'No name'}
                      </Link>
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-sm text-muted-foreground">{sourceOf(r).label}</TableCell>
                    <TableCell className="whitespace-nowrap text-sm text-muted-foreground">{(STEP[r.last_step ?? 'details'] ?? STEP.details).label}</TableCell>
                    <TableCell className="whitespace-nowrap text-sm">{dayTime(r.updated_at)}</TableCell>
                    <TableCell>
                      <div className="flex gap-1.5">
                        <MsgPill
                          icon={<Mail className="h-3 w-3" />}
                          label="Email"
                          sentAt={r.dropoff_email_at}
                          busy={busyEmail}
                          disabled={manual || !r.email || sending !== null}
                          why={manual ? 'Added by hand: no automatic messages' : !r.email ? 'No email' : undefined}
                          onSend={() => void sendOne(r, 'email')}
                        />
                        <MsgPill
                          icon={<MessageSquare className="h-3 w-3" />}
                          label="SMS"
                          sentAt={r.dropoff_sms_at}
                          busy={busySms}
                          disabled={manual || !r.phone || !smsOn || sending !== null}
                          why={manual ? 'Added by hand: no automatic messages' : !r.phone ? 'No phone number' : !smsOn ? 'Texts are turned off in Automatic messages' : undefined}
                          onSend={() => void sendOne(r, 'sms')}
                        />
                      </div>
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                      {r.next_call_at ? (
                        <span className="text-foreground">Call {dayTime(r.next_call_at)}</span>
                      ) : r.last_contact_at ? (
                        <>
                          {CONTACT_WORD[r.last_contact_kind ?? ''] ?? 'Contacted'} · {dayTime(r.last_contact_at).split(' · ')[0]}
                        </>
                      ) : (
                        '—'
                      )}
                    </TableCell>
                    <TableCell className="whitespace-nowrap pl-0 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Button size="sm" variant="outline" className="h-8" asChild>
                          <Link href={`/admin/leads/${r.lead_id}`}>Contact</Link>
                        </Button>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <button
                              type="button"
                              aria-label={`More for ${r.full_name || r.email}`}
                              className="inline-flex size-8 items-center justify-center rounded-full text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/30"
                            >
                              <MoreHorizontal className="h-4 w-4" />
                            </button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-52">
                            <DropdownMenuItem className="cursor-pointer gap-2.5" onClick={() => setInfoFor(r)}>
                              <MenuIcon><Info className="h-4 w-4" /></MenuIcon> Info
                            </DropdownMenuItem>
                            <DropdownMenuItem className="cursor-pointer gap-2.5" disabled={!rec} onClick={() => rec && window.open(rec, '_blank', 'noopener')}>
                              <MenuIcon><PostHogLogo className="h-[11px] w-5" /></MenuIcon> {rec ? 'Watch recording' : 'No recording'}
                            </DropdownMenuItem>
                            <DropdownMenuItem className="cursor-pointer gap-2.5" onClick={() => setLogFor(r)}>
                              <MenuIcon><ScrollText className="h-4 w-4" /></MenuIcon> Log
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem className="cursor-pointer gap-2.5" onClick={() => router.push(`/admin/leads/${r.lead_id}`)}>
                              <MenuIcon><ArrowUpRight className="h-4 w-4" /></MenuIcon> Open their page
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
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
      <LeadSettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} onSaved={() => void load()} />
      <AddLeadDialog open={addOpen} onOpenChange={setAddOpen} onAdded={(id) => router.push(`/admin/leads/${id}`)} />
    </div>
  );
}

/** A fixed slot so menu words line up whatever the icon's width. */
function MenuIcon({ children }: { children: ReactNode }) {
  return <span className="flex w-5 shrink-0 items-center justify-center text-muted-foreground">{children}</span>;
}

/** One filter: a small pill-shaped dropdown. Options are data, so the items are drawn here. */
function FilterSelect({ value, onChange, label, options }: { value: string; onChange: (v: string) => void; label: string; options: Array<{ value: string; label: string }> }) {
  const active = value !== 'any';
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger
        aria-label={label}
        className={cn(
          'h-8 w-auto gap-1.5 rounded-full border px-3 text-xs',
          active ? 'border-primary/40 bg-primary/[0.06] text-foreground' : 'border-foreground/15 bg-transparent text-muted-foreground',
        )}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/**
 * The automatic email or text for one lead. Sent: a filled pill with a tick.
 * Not sent: a grey dashed pill; press it to send now. No phone (or no email):
 * faded and not pressable.
 */
function MsgPill({
  icon,
  label,
  sentAt,
  busy,
  disabled,
  why,
  onSend,
}: {
  icon: ReactNode;
  label: string;
  sentAt: string | null;
  busy: boolean;
  disabled: boolean;
  why?: string;
  onSend: () => void;
}) {
  if (sentAt) {
    return (
      <span title={`Sent ${dayTime(sentAt)}`} className="inline-flex h-6 items-center gap-1 rounded-full bg-foreground/[0.08] px-2.5 text-[11px] font-medium text-foreground">
        <Check className="h-3 w-3" /> {label}
      </span>
    );
  }
  return (
    <button
      type="button"
      title={why ?? `Not sent. Press to send the ${label === 'SMS' ? 'text' : 'email'} now`}
      disabled={disabled}
      onClick={onSend}
      className={cn(
        'inline-flex h-6 items-center gap-1 rounded-full border border-dashed border-foreground/20 px-2.5 text-[11px] font-medium text-muted-foreground transition-colors',
        'enabled:hover:border-primary/50 enabled:hover:text-primary disabled:cursor-not-allowed',
        disabled && !busy && 'opacity-40',
      )}
    >
      {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : icon} {label}
    </button>
  );
}
