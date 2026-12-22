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
import { Check, Download, Footprints, Info, Loader2, Mail, Megaphone, MessageSquare, Pencil, Phone, ScrollText, Settings, Trash2, UserCheck, UserPlus } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { FilterChip, FilterSearch, FilterSection, FilterShell } from '@/components/admin/filter-primitives';
import { FilterReveal } from '@/components/admin/overview-flip';
import { HEADER_ACTIONS, HEADER_PRIMARY, HeaderIconButton, PAGE_DESCRIPTION, PAGE_HEADER, PAGE_HEADER_TEXT, PAGE_TITLE } from '@/components/admin/header-buttons';
import { NoMatchState } from '@/components/admin/empty-state';
import { toast } from '@/components/ui/sonner';
import { LeadInfoDialog, LeadLogDialog, LeadSettingsDialog } from './lead-dialogs';
import { AddLeadDialog, DeleteLeadDialog, EditLeadDialog } from './lead-contact';
import { PostHogLogo } from './posthog-logo';
import { STEP, dayDate, dayTime, posthogRecordingUrl, sourceOf, type LeadRow } from './lead-model';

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
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [editFor, setEditFor] = useState<LeadRow | null>(null);
  const [deleteFor, setDeleteFor] = useState<LeadRow | null>(null);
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
  const clear = () => {
    setStep('any');
    setSource('any');
    setStatus('any');
    setSearch('');
  };

  const activeCount = (step !== 'any' ? 1 : 0) + (source !== 'any' ? 1 : 0) + (status !== 'any' ? 1 : 0);

  /** The list as it stands (search and filters applied), for a spreadsheet. */
  const downloadCsv = () => {
    const cols: Array<[string, (r: LeadRow) => string]> = [
      ['Name', (r) => r.full_name ?? ''],
      ['Email', (r) => r.email ?? ''],
      ['Phone', (r) => r.phone ?? ''],
      ['City', (r) => r.city_state ?? ''],
      ['Fleet size', (r) => r.fleet_size ?? ''],
      ['Source', (r) => sourceOf(r).label],
      ['Stopped at', (r) => (STEP[r.last_step ?? 'details'] ?? STEP.details).label],
      ['Dropped off', (r) => dayDate(r.updated_at)],
      ['Email sent', (r) => (r.dropoff_email_at ? dayDate(r.dropoff_email_at) : '')],
      ['SMS sent', (r) => (r.dropoff_sms_at ? dayDate(r.dropoff_sms_at) : '')],
      ['Contacted', (r) => (r.last_contact_at ? dayDate(r.last_contact_at) : '')],
      ['Offer', (r) => r.offer_code ?? ''],
    ];
    const cell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
    const csv = [cols.map(([h]) => h).join(','), ...visible.map((r) => cols.map(([, f]) => cell(f(r))).join(','))].join('\r\n');
    const url = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `leads-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className={cn('flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between', PAGE_HEADER)}>
        <div className={PAGE_HEADER_TEXT}>
          <h1 className={cn('text-2xl sm:text-3xl font-bold tracking-tight', PAGE_TITLE)}>Leads</h1>
          <p className={cn('text-sm text-muted-foreground', PAGE_DESCRIPTION)}>People who started signing up and have no portal yet.</p>
        </div>
        <div className={HEADER_ACTIONS}>
          <HeaderIconButton label="Download CSV" onClick={downloadCsv}>
            <Download />
          </HeaderIconButton>
          <HeaderIconButton label="Automatic messages" onClick={() => setSettingsOpen(true)}>
            <Settings />
          </HeaderIconButton>
          <Button className={HEADER_PRIMARY} onClick={() => setAddOpen(true)}>
            <UserPlus className="h-4 w-4" /> Add a lead
          </Button>
        </div>
      </div>

      {/* The filter toggle sits inside the search field; the filters are the
          card that turns over, as on every other list here. */}
      <FilterSearch
        scopeLabel="Leads"
        value={search}
        onChange={setSearch}
        placeholder="Search by name, email, phone or city..."
        open={filtersOpen}
        onOpenChange={setFiltersOpen}
        activeCount={activeCount}
      />

      <FilterReveal open={filtersOpen}>
        <FilterShell activeCount={activeCount} onClear={clear} onClose={() => setFiltersOpen(false)}>
          <FilterSection icon={<Footprints className="size-3 text-primary" />} tint="bg-primary/10" title="Stopped at">
            <div className="flex flex-wrap gap-1.5">
              <FilterChip active={step === 'any'} onClick={() => setStep('any')}>Any step</FilterChip>
              {Object.entries(STEP).map(([k, v]) => (
                <FilterChip key={k} active={step === k} onClick={() => setStep(k)}>{v.label}</FilterChip>
              ))}
            </div>
          </FilterSection>
          <FilterSection icon={<Megaphone className="size-3 text-primary" />} tint="bg-primary/10" title="Source">
            <div className="flex flex-wrap gap-1.5">
              <FilterChip active={source === 'any'} onClick={() => setSource('any')}>Any source</FilterChip>
              {sources.map((k) => (
                <FilterChip key={k} active={source === k} onClick={() => setSource(k)}>{sourceOf({ source: k }).label}</FilterChip>
              ))}
            </div>
          </FilterSection>
          <FilterSection icon={<UserCheck className="size-3 text-primary" />} tint="bg-primary/10" title="Status" className="lg:col-span-2">
            <div className="flex flex-wrap gap-1.5">
              {STATUSES.map((s) => (
                <FilterChip key={s.value} active={status === s.value} onClick={() => setStatus(s.value)}>{s.label}</FilterChip>
              ))}
            </div>
          </FilterSection>
        </FilterShell>
      </FilterReveal>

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
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visible.map((r) => {
                const rec = posthogRecordingUrl(r);
                const manual = !!r.added_by;
                const who = r.full_name || r.email || 'No name';
                return (
                  <TableRow key={r.lead_id}>
                    <TableCell className="font-medium">
                      <div className="flex items-center gap-1.5">
                        <Link href={`/admin/leads/${r.lead_id}`} className="hover:underline">{who}</Link>
                        <button
                          type="button"
                          onClick={() => setInfoFor(r)}
                          aria-label={`Info about ${who}`}
                          title="Info"
                          className="inline-flex size-5 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-primary/10 hover:text-primary"
                        >
                          <Info className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-sm text-muted-foreground">{sourceOf(r).label}</TableCell>
                    <TableCell className="whitespace-nowrap text-sm text-muted-foreground">{(STEP[r.last_step ?? 'details'] ?? STEP.details).label}</TableCell>
                    <TableCell className="whitespace-nowrap text-sm" title={dayTime(r.updated_at)}>{dayDate(r.updated_at)}</TableCell>
                    <TableCell>
                      <div className="flex gap-1.5">
                        <MsgPill
                          icon={<Mail className="h-3 w-3" />}
                          label="Email"
                          sentAt={r.dropoff_email_at}
                          busy={sending === `${r.lead_id}:email`}
                          disabled={manual || !r.email || sending !== null}
                          why={manual ? 'Added by hand: no automatic messages' : !r.email ? 'No email' : undefined}
                          onSend={() => void sendOne(r, 'email')}
                        />
                        <MsgPill
                          icon={<MessageSquare className="h-3 w-3" />}
                          label="SMS"
                          sentAt={r.dropoff_sms_at}
                          busy={sending === `${r.lead_id}:sms`}
                          disabled={manual || !r.phone || !smsOn || sending !== null}
                          why={manual ? 'Added by hand: no automatic messages' : !r.phone ? 'No phone number' : !smsOn ? 'Texts are turned off in Automatic messages' : undefined}
                          onSend={() => void sendOne(r, 'sms')}
                        />
                      </div>
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                      {r.next_call_at ? (
                        <span className="text-foreground">Call {dayDate(r.next_call_at)}</span>
                      ) : r.last_contact_at ? (
                        <>{CONTACT_WORD[r.last_contact_kind ?? ''] ?? 'Contacted'} · {dayDate(r.last_contact_at)}</>
                      ) : (
                        '—'
                      )}
                    </TableCell>
                    <TableCell className="whitespace-nowrap py-2 text-right">
                      <div className="inline-flex items-center gap-0.5">
                        <RowAction label="Contact" onClick={() => router.push(`/admin/leads/${r.lead_id}`)}>
                          <Phone className="h-4 w-4" />
                        </RowAction>
                        <RowAction label={rec ? 'Watch recording in PostHog' : 'No PostHog recording'} disabled={!rec} onClick={() => rec && window.open(rec, '_blank', 'noopener')}>
                          <PostHogLogo className={cn('h-[11px] w-5', !rec && 'grayscale')} />
                        </RowAction>
                        <RowAction label="Log" onClick={() => setLogFor(r)}>
                          <ScrollText className="h-4 w-4" />
                        </RowAction>
                        <RowAction label="Edit" onClick={() => setEditFor(r)}>
                          <Pencil className="h-4 w-4" />
                        </RowAction>
                        <RowAction label="Delete" danger onClick={() => setDeleteFor(r)}>
                          <Trash2 className="h-4 w-4" />
                        </RowAction>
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
      <EditLeadDialog lead={editFor} onOpenChange={(o) => !o && setEditFor(null)} onSaved={() => void load()} />
      <DeleteLeadDialog
        lead={deleteFor}
        onOpenChange={(o) => !o && setDeleteFor(null)}
        onDeleted={() => {
          const gone = deleteFor?.lead_id;
          setRows((rs) => rs?.filter((x) => x.lead_id !== gone) ?? rs);
          void load();
        }}
      />
      <LeadSettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} onSaved={() => void load()} />
      <AddLeadDialog open={addOpen} onOpenChange={setAddOpen} onAdded={(id) => router.push(`/admin/leads/${id}`)} />
    </div>
  );
}

/** One round icon in the Actions column, with its name on hover. */
function RowAction({ label, onClick, disabled, danger, children }: { label: string; onClick: () => void; disabled?: boolean; danger?: boolean; children: ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className="inline-flex">
          <button
            type="button"
            aria-label={label}
            onClick={onClick}
            disabled={disabled}
            className={cn(
              'inline-flex size-8 items-center justify-center rounded-full text-muted-foreground transition-colors disabled:cursor-not-allowed disabled:opacity-40',
              danger ? 'enabled:hover:bg-destructive/10 enabled:hover:text-destructive' : 'enabled:hover:bg-primary/10 enabled:hover:text-primary',
            )}
          >
            {children}
          </button>
        </span>
      </TooltipTrigger>
      <TooltipContent side="bottom" sideOffset={4}>{label}</TooltipContent>
    </Tooltip>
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
