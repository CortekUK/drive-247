'use client';

/**
 * One lead, on its own page: /admin/leads/<id>.
 *
 *   middle  the conversation (Ghulam, 22 Dec 2026): everything sent and said,
 *           oldest first, and one composer at the foot: SMS, Email or Call,
 *           a paperclip, send. A call is logged with how it went, notes and,
 *           when there is one, the recording, which becomes a transcript.
 *   right   the offer, then three tabs: Activity, Details and Summary. The
 *           summary is written by AI from the log and rewritten by itself
 *           after every email, text and call (lead-contact `summary`).
 */

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRegisterSidebarSections } from '@/components/admin/sidebar-sections';
import {
  ArrowLeft,
  BadgePercent,
  Bot,
  Check,
  ChevronDown,
  Copy,
  FileAudio,
  Loader2,
  Mail,
  Mic,
  MicOff,
  PhoneOff,
  MessageCircle,
  MessageSquare,
  Paperclip,
  Phone,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { toast } from '@/components/ui/sonner';
import { Segmented } from '@/components/admin/form-grid';
import { LeadFacts, LeadTimeline, leadAction, useLeadEvents } from './lead-dialogs';
import { CALL_OUTCOMES } from './lead-contact';
import { clock, useLeadLine, type LineMode } from './lead-phone';
import { OFFERS, dayTime, type LeadEvent, type LeadRow } from './lead-model';

function first(name: string | null) {
  const f = (name ?? '').trim().split(/\s+/)[0] ?? '';
  return f ? f.charAt(0).toUpperCase() + f.slice(1).toLowerCase() : 'there';
}

type Channel = 'sms' | 'email' | 'call';
type Attachment = { filename: string; content: string; contentType: string; size: number };
type Summary = { summary: string; points: string[]; next: string; generated_at: string } | null;

/** The portal Messages composer: a white slab with an indigo rim and layered indigo shadow. */
const COMPOSER =
  'rounded-3xl border border-primary/30 border-b-primary/45 bg-card focus-within:border-primary/55 ' +
  'shadow-[inset_0_1px_0_hsl(0_0%_100%/0.9),0_1px_2px_hsl(var(--foreground)/0.08),0_4px_8px_-2px_hsl(var(--primary)/0.14),0_16px_32px_-12px_hsl(var(--primary)/0.38),0_28px_56px_-28px_hsl(var(--primary)/0.3)] ' +
  'dark:shadow-[inset_0_1px_0_hsl(0_0%_100%/0.06),0_1px_2px_hsl(0_0%_0%/0.4),0_16px_32px_-12px_hsl(0_0%_0%/0.6)] ' +
  'transition-[box-shadow,border-color] duration-200 ease-out';

const RAIL = [
  { id: 'default', label: 'All companies' },
  { id: 'subscriptions', label: 'Subscriptions' },
  { id: 'cancel-requests', label: 'Cancel requests' },
  { id: 'leads', label: 'Leads' },
];

const MAX_ATTACH = 7 * 1024 * 1024;
const MAX_RECORDING = 24 * 1024 * 1024;

/** The events that belong in the conversation, as opposed to the full log. */
const THREAD_KINDS = new Set(['contact_email', 'contact_sms', 'contact_call', 'dropoff_email', 'dropoff_sms', 'call_booked', 'offer_created', 'offer_removed', 'lead_added', 'reply_sms']);

function toBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1] ?? '');
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });
}

function kb(n: number) {
  return n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
}

export function LeadDetailPage({ leadId }: { leadId: string }) {
  const [lead, setLead] = useState<LeadRow | null | undefined>(undefined);
  const [reload, setReload] = useState(0);
  const events = useLeadEvents(lead ? leadId : null, reload);
  const [busy, setBusy] = useState<string | null>(null);
  const [tab, setTab] = useState<'offer' | 'activity' | 'details' | 'summary'>('offer');
  const router = useRouter();

  // The Rental Companies rail (All companies · Subscriptions · Leads), with
  // Leads lit, as on the list this page opens from.
  const goView = useCallback(
    (id: string) => router.push(id === 'default' ? '/admin/rentals' : `/admin/rentals?view=${id}`),
    [router],
  );
  useRegisterSidebarSections('/admin/rentals', RAIL, 'leads', goView);

  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('admin_leads');
    if (error) {
      toast.error('Could not load the lead');
      setLead(null);
      return;
    }
    setLead(((data ?? []) as LeadRow[]).find((r) => r.lead_id === leadId) ?? null);
  }, [leadId]);

  useEffect(() => {
    void load();
  }, [load]);

  const changed = () => {
    setReload((n) => n + 1);
    void load();
  };

  const run = async (key: string, body: Record<string, unknown>, ok: string) => {
    setBusy(key);
    const r = await leadAction(body);
    setBusy(null);
    if (!r.ok) {
      toast.error(r.data.error ?? 'That did not work');
      return false;
    }
    toast.success(ok);
    changed();
    return true;
  };

  if (lead === undefined) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-72" />
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
          <Skeleton className="h-[560px] rounded-3xl" />
          <Skeleton className="h-[560px] rounded-3xl" />
        </div>
      </div>
    );
  }
  if (lead === null) {
    return (
      <div className="space-y-4">
        <BackLink />
        <p className="text-sm text-muted-foreground">This lead is not on the list any more. They may have made their portal, so they are a customer now.</p>
      </div>
    );
  }

  const offer = lead.offer_code ? { code: lead.offer_code, label: lead.offer_label ?? '', link: `https://www.drive-247.com/r/${lead.offer_code}` } : null;

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
      <div className="min-w-0 space-y-4">
        <div className="min-w-0">
          <h1 className="truncate text-3xl font-semibold tracking-tight">{lead.full_name || lead.email || 'Lead'}</h1>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
            {lead.email && <CopyText value={lead.email} />}
            {lead.phone && <CopyText value={lead.phone} />}
            {lead.contacted_at && <span>Contacted</span>}
          </div>
        </div>
        <Conversation lead={lead} events={events} offer={offer} onSent={changed} />
      </div>

      <section className="rounded-3xl border border-foreground/10 bg-card p-5 lg:sticky lg:top-4">
        <Segmented
          value={tab}
          options={[
            { value: 'offer', label: 'Offer' },
            { value: 'activity', label: 'Activity' },
            { value: 'details', label: 'Details' },
            { value: 'summary', label: 'Summary' },
          ] as const}
          onChange={setTab}
        />
        <div className="mt-5 max-h-[calc(100vh-180px)] overflow-y-auto pr-1">
          {tab === 'offer' && <OfferBody leadId={leadId} offer={offer} busy={busy} run={run} />}
          {tab === 'activity' && <LeadTimeline events={events ? [...events].reverse() : null} />}
          {tab === 'details' && <LeadFacts lead={lead} compact />}
          {tab === 'summary' && <SummaryTab leadId={leadId} events={events} reloadKey={reload} />}
        </div>
      </section>
    </div>
  );
}

/** An email or phone number with a small copy button after it. */
function CopyText({ value }: { value: string }) {
  const [done, setDone] = useState(false);
  return (
    <span className="inline-flex items-center gap-1">
      {value}
      <button
        type="button"
        aria-label={`Copy ${value}`}
        title="Copy"
        onClick={() =>
          void navigator.clipboard.writeText(value).then(() => {
            setDone(true);
            setTimeout(() => setDone(false), 1500);
          })
        }
        className="inline-flex size-6 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-primary/10 hover:text-primary"
      >
        {done ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
      </button>
    </span>
  );
}

// ── The conversation ────────────────────────────────────────────────────────

function Conversation({
  lead,
  events,
  offer,
  onSent,
}: {
  lead: LeadRow;
  events: LeadEvent[] | null;
  offer: { code: string; label: string; link: string } | null;
  onSent: () => void;
}) {
  const name = first(lead.full_name);
  const [channel, setChannel] = useState<Channel>(lead.email ? 'email' : 'sms');
  const [subject, setSubject] = useState('Finishing your Drive247 setup');
  const [text, setText] = useState('');
  const [files, setFiles] = useState<Attachment[]>([]);
  const [outcome, setOutcome] = useState<string>('talked');
  const [recording, setRecording] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  // The lead line: call from this computer, or ring Bryan's mobile first.
  const line = useLeadLine(name);
  const live = line.call.phase === 'starting' || line.call.phase === 'ringing' || line.call.phase === 'connected';
  const [talkOn, setTalkOn] = useState<LineMode>('computer');
  const [mobile, setMobile] = useState('');
  useEffect(() => {
    try {
      const saved = localStorage.getItem('lead_line_talk_on');
      if (saved === 'mobile' || saved === 'computer') setTalkOn(saved);
      setMobile(localStorage.getItem('lead_line_mobile') ?? '');
    } catch {
      /* private mode */
    }
  }, []);
  useEffect(() => {
    if (line.call.phase === 'ended') setOutcome(line.call.answered ? 'talked' : 'no_answer');
  }, [line.call.phase, line.call.answered]);

  const startCall = async () => {
    try {
      localStorage.setItem('lead_line_talk_on', talkOn);
      if (talkOn === 'mobile') localStorage.setItem('lead_line_mobile', mobile);
    } catch {
      /* private mode */
    }
    const err = await line.start(lead.lead_id, talkOn, mobile);
    if (err) toast.error(err);
  };
  const scrollRef = useRef<HTMLDivElement>(null);

  const thread = useMemo(() => (events ?? []).filter((e) => THREAD_KINDS.has(e.kind)), [events]);

  useEffect(() => {
    // The thread only: scrollIntoView would also move the page.
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [thread.length]);

  const canSend =
    !busy &&
    (channel === 'call' ? !live && (line.call.phase === 'ended' || text.trim().length > 0 || !!recording) : text.trim().length > 0) &&
    (channel !== 'email' || (!!lead.email && subject.trim().length > 0)) &&
    (channel !== 'sms' || !!lead.phone);

  const pick = async (list: FileList | null) => {
    if (!list?.length) return;
    if (channel === 'call') {
      const f = list[0];
      if (f.size > MAX_RECORDING) return toast.error('The recording is over 24 MB');
      setRecording(f);
      return;
    }
    const next = [...files];
    for (const f of Array.from(list)) {
      if (next.length >= 5) break;
      next.push({ filename: f.name, content: await toBase64(f), contentType: f.type || 'application/octet-stream', size: f.size });
    }
    if (next.reduce((n, f) => n + f.size, 0) > MAX_ATTACH) return toast.error('Attachments are over 7 MB together');
    setFiles(next);
  };

  const send = async () => {
    setBusy(true);
    let r: Awaited<ReturnType<typeof leadAction>>;
    if (channel === 'email') {
      r = await leadAction({
        action: 'email',
        leadId: lead.lead_id,
        subject,
        body: text,
        attachments: files.map(({ filename, content, contentType }) => ({ filename, content, contentType })),
      });
    } else if (channel === 'sms') {
      r = await leadAction({ action: 'sms', leadId: lead.lead_id, text });
    } else {
      const form = new FormData();
      form.append('action', 'call');
      form.append('leadId', lead.lead_id);
      form.append('outcome', outcome);
      form.append('notes', text);
      if (line.call.callId) form.append('callId', line.call.callId);
      if (recording) form.append('recording', recording, recording.name);
      r = await leadAction(form);
    }
    setBusy(false);
    if (!r.ok) return toast.error(r.data.error ?? 'That did not work');
    toast.success(
      channel === 'email'
        ? 'Email sent'
        : channel === 'sms'
          ? 'Text sent'
          : recording
            ? 'Call saved with its transcript'
            : line.call.callId && line.call.answered
              ? 'Call saved. The transcript appears in a minute.'
              : 'Call saved',
    );
    line.reset();
    setText('');
    setFiles([]);
    setRecording(null);
    onSent();
  };

  return (
    <section className="-mb-4 flex h-[calc(100vh-160px)] min-h-[520px] flex-col">

      <div ref={scrollRef} className="min-h-0 flex-1 space-y-4 overflow-y-auto px-2 pb-4 pt-2 sm:px-6">
        {events === null ? (
          <div className="space-y-3">
            <Skeleton className="ml-auto h-20 w-2/3 rounded-2xl" />
            <Skeleton className="ml-auto h-16 w-1/2 rounded-2xl" />
          </div>
        ) : thread.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center px-4 text-center">
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
              <MessageCircle className="h-5 w-5" />
            </div>
            <h3 className="text-[15px] font-semibold tracking-tight">No messages yet</h3>
            <p className="mt-1 max-w-sm text-[13px] leading-relaxed text-muted-foreground">
              Say hello to {name}. Pick a channel below — they will get it wherever they are.
            </p>
          </div>
        ) : (
          thread.map((e) => <ThreadItem key={e.id} e={e} />)
        )}
      </div>

      {/* ONE raised surface: what you write on top, how it is sent along its
          bottom edge (the portal's Messages composer). */}
      <div className="shrink-0 px-0 pb-2 pt-2 sm:px-2">
        <div className={COMPOSER}>
          {channel === 'email' ? (
            <div className="space-y-1 px-5 pt-4">
              <div className="flex items-center gap-3 text-[13px]">
                <span className="w-14 shrink-0 text-muted-foreground">To</span>
                <span className="truncate font-medium">{lead.email}</span>
              </div>
              <div className="flex items-center gap-3">
                <span className="w-14 shrink-0 text-[13px] text-muted-foreground">Subject</span>
                <input
                  aria-label="Subject"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="What is this about?"
                  className="h-9 w-full bg-transparent text-[14px] font-medium outline-none placeholder:text-muted-foreground/70"
                />
              </div>
              <textarea
                aria-label="Message"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={`Write to ${name}…`}
                className="block min-h-[140px] w-full resize-y bg-transparent py-2 text-[14px] leading-relaxed outline-none placeholder:text-muted-foreground/70"
              />
            </div>
          ) : channel === 'call' ? (
            <div className="px-5 pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-[14px] font-medium">Call {name}</p>
                  <p className="mt-0.5 text-[12.5px] text-muted-foreground">
                    {lead.phone ?? 'No phone number'} · from the Drive247 line, recorded
                  </p>
                </div>
                {line.call.phase === 'idle' && (
                  <div className="flex items-center gap-0.5 rounded-full bg-muted/70 p-0.5 text-[12px] font-medium">
                    {(['computer', 'mobile'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        aria-pressed={talkOn === m}
                        onClick={() => setTalkOn(m)}
                        className={cn(
                          'h-7 rounded-full px-3 transition-colors',
                          talkOn === m ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
                        )}
                      >
                        {m === 'computer' ? 'On this computer' : 'On my mobile'}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {line.call.phase === 'idle' && talkOn === 'mobile' && (
                <div className="mt-3 flex items-center gap-3">
                  <span className="w-24 shrink-0 text-[13px] text-muted-foreground">Your mobile</span>
                  <input
                    aria-label="Your mobile"
                    type="tel"
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value)}
                    placeholder="+1 555 123 4567"
                    className="h-9 w-full max-w-[220px] rounded-full border border-foreground/10 bg-transparent px-3 text-[13px] outline-none focus:border-primary/40"
                  />
                  <span className="text-[12px] text-muted-foreground">We ring you first, then {name}.</span>
                </div>
              )}

              {live && (
                <div className="mt-3 flex items-center justify-between gap-3 rounded-2xl bg-primary/[0.06] px-4 py-3">
                  <div className="flex items-center gap-3">
                    <span className="relative flex size-2.5">
                      <span className={cn('absolute inline-flex size-full rounded-full bg-emerald-500 opacity-70', line.call.phase !== 'connected' && 'animate-ping')} />
                      <span className="relative inline-flex size-2.5 rounded-full bg-emerald-500" />
                    </span>
                    <span className="text-[13.5px] font-medium">{line.call.label}</span>
                    {line.call.phase === 'connected' && <span className="font-mono text-[13px] text-muted-foreground">{clock(line.call.seconds)}</span>}
                  </div>
                  <div className="flex items-center gap-1.5">
                    {line.call.mode === 'computer' && line.call.phase === 'connected' && (
                      <button
                        type="button"
                        aria-label={line.call.muted ? 'Unmute' : 'Mute'}
                        title={line.call.muted ? 'Unmute' : 'Mute'}
                        onClick={line.toggleMute}
                        className={cn(
                          'inline-flex size-9 items-center justify-center rounded-full transition-colors',
                          line.call.muted ? 'bg-foreground text-background' : 'bg-card text-foreground hover:bg-muted',
                        )}
                      >
                        {line.call.muted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                      </button>
                    )}
                    {line.call.mode === 'computer' ? (
                      <button
                        type="button"
                        aria-label="Hang up"
                        title="Hang up"
                        onClick={line.hangUp}
                        className="inline-flex h-9 items-center gap-1.5 rounded-full bg-red-600 px-4 text-[13px] font-medium text-white hover:bg-red-700"
                      >
                        <PhoneOff className="h-4 w-4" /> Hang up
                      </button>
                    ) : (
                      <span className="text-[12px] text-muted-foreground">Hang up on your mobile</span>
                    )}
                  </div>
                </div>
              )}

              {!live && (line.call.phase === 'ended' || recording || text) ? (
                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  {line.call.phase === 'ended' && <span className="mr-1 text-[12.5px] text-muted-foreground">{line.call.label}{line.call.seconds ? ` · ${clock(line.call.seconds)}` : ''} · How did it go?</span>}
                  {CALL_OUTCOMES.map((o) => (
                    <button
                      key={o.value}
                      type="button"
                      onClick={() => setOutcome(o.value)}
                      className={cn(
                        'h-7 rounded-full px-3 text-[12px] font-medium transition-colors',
                        outcome === o.value ? 'bg-primary/10 text-primary' : 'text-muted-foreground hover:text-foreground',
                      )}
                    >
                      {o.label}
                    </button>
                  ))}
                </div>
              ) : null}
              <textarea
                aria-label="Call notes"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={
                  live
                    ? 'Notes while you talk…'
                    : line.call.phase === 'ended'
                      ? 'Notes for later. The transcript is written for you…'
                      : 'Press Call. Or, for a call made elsewhere, write notes and add its recording with the paperclip…'
                }
                className="mt-2 block min-h-[56px] w-full resize-none bg-transparent py-1 text-[14px] leading-5 outline-none placeholder:text-muted-foreground/70"
              />
            </div>
          ) : (
            <div className="relative">
              <span aria-hidden className="pointer-events-none absolute left-5 top-4 flex size-5 items-center justify-center rounded-full bg-primary/15 text-primary">
                <Sparkles className="h-3 w-3" />
              </span>
              <textarea
                aria-label="Message"
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey && canSend) {
                    e.preventDefault();
                    void send();
                  }
                }}
                placeholder={`Hi ${name}, it's Bryan from Drive247…`}
                className="block max-h-48 min-h-[76px] w-full resize-none bg-transparent pb-1 pl-[50px] pr-5 pt-4 text-[14px] leading-5 outline-none placeholder:text-muted-foreground/70"
              />
            </div>
          )}

          {(files.length > 0 || recording) && (
            <div className="flex flex-wrap gap-1.5 px-5 pb-1">
              {files.map((f, i) => (
                <FileChip key={f.filename + i} name={f.filename} size={f.size} onRemove={() => setFiles(files.filter((_, j) => j !== i))} />
              ))}
              {recording && <FileChip audio name={recording.name} size={recording.size} onRemove={() => setRecording(null)} />}
            </div>
          )}

          <div className="flex items-center justify-between gap-2 px-2.5 pb-2.5 pt-1.5">
            <div className="flex min-w-0 items-center gap-0.5">
              <ChannelPill icon={<MessageSquare />} label="SMS" active={channel === 'sms'} disabled={live || !lead.phone} why={live ? 'On a call' : 'No phone number'} onClick={() => setChannel('sms')} />
              <ChannelPill icon={<Mail />} label="Email" active={channel === 'email'} disabled={live || !lead.email} why={live ? 'On a call' : 'No email'} onClick={() => setChannel('email')} />
              <ChannelPill icon={<Phone />} label="Call" active={channel === 'call'} onClick={() => setChannel('call')} />
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              {offer && channel !== 'call' && !text.includes(offer.link) && (
                <button
                  type="button"
                  title={`Add ${offer.label.toLowerCase()} (${offer.code})`}
                  onClick={() => setText((t) => `${t}${t && !t.endsWith('\n') ? '\n\n' : ''}${offer.label}, just for you: ${offer.link}`)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-[12.5px] font-medium text-muted-foreground hover:text-foreground"
                >
                  <BadgePercent className="h-4 w-4" /> Offer
                </button>
              )}
              {channel !== 'sms' && (
                <>
                  <input
                    ref={fileRef}
                    type="file"
                    multiple={channel === 'email'}
                    accept={channel === 'call' ? 'audio/*,.mp3,.m4a,.wav,.webm,.ogg,.mp4' : undefined}
                    className="hidden"
                    onChange={(e) => {
                      void pick(e.target.files);
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    aria-label={channel === 'call' ? 'Add the call recording' : 'Attach files'}
                    title={channel === 'call' ? 'Add the call recording: the transcript is written for you' : 'Attach files (up to 7 MB)'}
                    onClick={() => fileRef.current?.click()}
                    className="inline-flex size-9 items-center justify-center rounded-full text-muted-foreground hover:text-foreground"
                  >
                    <Paperclip className="h-4 w-4" />
                  </button>
                </>
              )}
              {channel === 'call' && line.call.phase === 'idle' && (
                <button
                  type="button"
                  disabled={!lead.phone || (talkOn === 'mobile' && mobile.replace(/\D/g, '').length < 10)}
                  onClick={() => void startCall()}
                  className="inline-flex h-9 items-center gap-2 rounded-full bg-emerald-600 px-4 text-[13px] font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50"
                >
                  <Phone className="h-4 w-4" /> Call
                </button>
              )}
              <button
                type="button"
                aria-label={channel === 'call' ? 'Save call' : channel === 'email' ? 'Send email' : 'Send'}
                title={channel === 'call' ? 'Save call' : 'Send'}
                disabled={!canSend}
                onClick={() => void send()}
                className="inline-flex size-9 items-center justify-center rounded-full bg-primary text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : channel === 'call' ? <Check className="h-4 w-4" /> : <Send className="h-4 w-4" />}
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function ChannelPill({ icon, label, active, disabled, why, onClick }: { icon: ReactNode; label: string; active: boolean; disabled?: boolean; why?: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={active}
      title={disabled ? why : undefined}
      className={cn(
        'flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium outline-none transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-ring/40 [&_svg]:size-4',
        active ? 'bg-primary/10 text-primary' : disabled ? 'cursor-not-allowed text-muted-foreground/40' : 'text-muted-foreground hover:text-foreground',
      )}
    >
      {icon}
      {label}
    </button>
  );
}

function FileChip({ name, size, audio, onRemove }: { name: string; size: number; audio?: boolean; onRemove: () => void }) {
  return (
    <span className="inline-flex max-w-[240px] items-center gap-1.5 rounded-full bg-foreground/[0.06] py-1 pl-2.5 pr-1 text-xs">
      {audio ? <FileAudio className="h-3.5 w-3.5 shrink-0" /> : <Paperclip className="h-3.5 w-3.5 shrink-0" />}
      <span className="truncate">{name}</span>
      <span className="shrink-0 text-muted-foreground">{kb(size)}</span>
      <button type="button" aria-label={`Remove ${name}`} onClick={onRemove} className="rounded-full p-0.5 text-muted-foreground hover:bg-foreground/10 hover:text-foreground">
        <X className="h-3 w-3" />
      </button>
    </span>
  );
}

/** One thing in the conversation: a message bubble, a call card or a quiet line. */
function ThreadItem({ e }: { e: LeadEvent }) {
  const d = (e.detail ?? {}) as Record<string, unknown>;
  const when = dayTime(e.created_at);
  const failed = e.status === 'failed';
  const skipped = e.status === 'skipped';

  if (e.kind === 'contact_call') {
    return <CallCard e={e} />;
  }

  // A text the lead sent back to the line: on the left, like a chat.
  if (e.kind === 'reply_sms') {
    return (
      <div className="flex justify-start">
        <div className="max-w-[80%]">
          <div className="rounded-2xl rounded-bl-md border border-foreground/10 bg-card px-4 py-3 text-sm">
            <div className="mb-1 flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              <MessageSquare className="h-3 w-3" /> SMS reply
            </div>
            <div className="whitespace-pre-wrap leading-relaxed">{String(d.text ?? '')}</div>
          </div>
          <div className="mt-1 px-1 text-[11px] text-muted-foreground">{when}</div>
        </div>
      </div>
    );
  }

  if (e.kind === 'offer_created' || e.kind === 'offer_removed' || e.kind === 'call_booked' || e.kind === 'lead_added') {
    return (
      <div className="flex items-center justify-center gap-2 py-1 text-xs text-muted-foreground">
        {e.kind.startsWith('offer') ? <BadgePercent className="h-3.5 w-3.5" /> : <Check className="h-3.5 w-3.5" />}
        <span>{e.kind === 'call_booked' ? 'They booked a call' : e.summary}</span>
        <span>·</span>
        <span>{when}</span>
      </div>
    );
  }

  const auto = e.kind.startsWith('dropoff_');
  const isEmail = e.channel === 'email';
  const body = String(d.text ?? '');
  const files = (d.attachments as string[] | undefined) ?? [];

  return (
    <div className="flex justify-end">
      <div className="max-w-[80%]">
        <div
          className={cn(
            'rounded-2xl rounded-br-md px-4 py-3 text-sm',
            failed || skipped ? 'border border-dashed border-foreground/20 bg-transparent text-muted-foreground' : 'bg-primary/[0.08]',
          )}
        >
          <div className="mb-1 flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            {isEmail ? <Mail className="h-3 w-3" /> : <MessageSquare className="h-3 w-3" />}
            {isEmail ? 'Email' : 'SMS'}
            {auto && (
              <span className="inline-flex items-center gap-1 normal-case tracking-normal">
                · <Bot className="h-3 w-3" /> automatic
              </span>
            )}
          </div>
          {isEmail && d.subject ? <div className="font-semibold">{String(d.subject)}</div> : null}
          {body ? <div className="mt-1 whitespace-pre-wrap leading-relaxed">{body}</div> : !d.subject && <div>{e.summary}</div>}
          {files.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {files.map((f) => (
                <span key={f} className="inline-flex items-center gap-1 rounded-full bg-background/70 px-2 py-0.5 text-xs">
                  <Paperclip className="h-3 w-3" /> {f}
                </span>
              ))}
            </div>
          )}
        </div>
        <div className="mt-1 px-1 text-right text-[11px] text-muted-foreground">
          {failed ? 'Failed · ' : skipped ? 'Not sent · ' : ''}
          {when}
        </div>
      </div>
    </div>
  );
}

function CallCard({ e }: { e: LeadEvent }) {
  const d = (e.detail ?? {}) as Record<string, unknown>;
  const [open, setOpen] = useState(false);
  const transcript = d.transcript ? String(d.transcript) : '';
  return (
    <div className="rounded-2xl border border-foreground/10 bg-background/60 px-4 py-3 text-sm">
      <div className="flex items-center justify-between gap-3">
        <span className="flex items-center gap-2 font-medium">
          <span className="flex size-7 items-center justify-center rounded-full bg-primary/10 text-primary">
            <Phone className="h-3.5 w-3.5" />
          </span>
          {e.summary}
        </span>
        <span className="text-[11px] text-muted-foreground">{dayTime(e.created_at)}</span>
      </div>
      {d.notes ? <p className="mt-2 whitespace-pre-wrap text-muted-foreground">{String(d.notes)}</p> : null}
      {transcript && (
        <div className="mt-2">
          <button type="button" onClick={() => setOpen(!open)} className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
            <FileAudio className="h-3.5 w-3.5" /> {open ? 'Hide transcript' : 'Show transcript'}
          </button>
          {open && <p className="mt-2 max-h-64 overflow-y-auto whitespace-pre-wrap rounded-xl bg-muted/50 p-3 text-xs leading-relaxed">{transcript}</p>}
        </div>
      )}
    </div>
  );
}

// ── Summary ─────────────────────────────────────────────────────────────────

function SummaryTab({ leadId, events, reloadKey }: { leadId: string; events: LeadEvent[] | null; reloadKey: number }) {
  const [sum, setSum] = useState<Summary | undefined>(undefined);
  const [busy, setBusy] = useState(false);

  const fetchSummary = useCallback(
    async (force: boolean) => {
      setBusy(true);
      const r = await leadAction<{ summary: Summary }>({ action: 'summary', leadId, force });
      setBusy(false);
      if (!r.ok) {
        toast.error(r.data.error ?? 'Could not write the summary');
        setSum((s) => s ?? null);
        return;
      }
      setSum(r.data.summary);
    },
    [leadId],
  );

  // On open, and again after anything new is sent (the server rewrites it only
  // when the log has moved on, so this is cheap when nothing changed).
  useEffect(() => {
    const t = setTimeout(() => void fetchSummary(false), reloadKey ? 2500 : 0);
    return () => clearTimeout(t);
  }, [fetchSummary, reloadKey]);

  const calls = (events ?? []).filter((e) => e.kind === 'contact_call');

  return (
    <div className="space-y-5">
      {sum === undefined || (busy && !sum) ? (
        <div className="space-y-2">
          <p className="flex items-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Writing the summary...
          </p>
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-5/6" />
          <Skeleton className="h-4 w-2/3" />
        </div>
      ) : sum === null ? (
        <p className="text-sm text-muted-foreground">No summary yet.</p>
      ) : (
        <div className="space-y-4">
          <p className="text-sm leading-relaxed">{sum.summary}</p>
          {sum.points.length > 0 && (
            <ul className="space-y-1.5 text-sm">
              {sum.points.map((p) => (
                <li key={p} className="flex gap-2">
                  <span className="mt-2 size-1.5 shrink-0 rounded-full bg-primary/60" />
                  <span>{p}</span>
                </li>
              ))}
            </ul>
          )}
          {sum.next && (
            <div className="rounded-2xl bg-primary/[0.07] px-4 py-3 text-sm">
              <div className="mb-0.5 text-[11px] font-semibold uppercase tracking-wide text-primary">Next step</div>
              {sum.next}
            </div>
          )}
          <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
            <span className="flex items-center gap-1">
              <Sparkles className="h-3 w-3" /> Written by AI · {dayTime(sum.generated_at)}
            </span>
            <button type="button" onClick={() => void fetchSummary(true)} disabled={busy} className="inline-flex items-center gap-1 hover:text-foreground disabled:opacity-50">
              <RefreshCw className={cn('h-3 w-3', busy && 'animate-spin')} /> Rewrite
            </button>
          </div>
        </div>
      )}

      <div>
        <div className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Call transcripts</div>
        {calls.length === 0 ? (
          <p className="text-sm text-muted-foreground">No calls yet.</p>
        ) : (
          <div className="space-y-2">
            {[...calls].reverse().map((e) => (
              <CallCard key={e.id} e={e} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ── Offer ───────────────────────────────────────────────────────────────────

function OfferBody({
  leadId,
  offer,
  busy,
  run,
}: {
  leadId: string;
  offer: { code: string; label: string; link: string } | null;
  busy: string | null;
  run: (key: string, body: Record<string, unknown>, ok: string) => Promise<boolean>;
}) {
  return (
    <>
      {offer ? (
        <div className="space-y-4">
          <div>
            <div className="font-mono text-lg font-semibold tracking-wide">{offer.code}</div>
            <div className="text-sm text-muted-foreground">{offer.label}</div>
          </div>
          <button
            type="button"
            onClick={() => void navigator.clipboard.writeText(offer.link).then(() => toast.success('Link copied'))}
            className="flex w-full items-center justify-between gap-2 rounded-xl bg-muted/60 px-3.5 py-2.5 text-left text-xs text-muted-foreground hover:bg-muted"
          >
            <span className="truncate">{offer.link.replace('https://', '')}</span>
            <Copy className="h-3.5 w-3.5 shrink-0" />
          </button>
          <div className="flex gap-2">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm" className="gap-1.5" disabled={!!busy}>
                  Change <ChevronDown className="h-3.5 w-3.5" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-56">
                {OFFERS.map((o) => (
                  <DropdownMenuItem
                    key={o.key}
                    disabled={o.given === offer.label}
                    className="cursor-pointer"
                    onClick={() => void run('offer', { action: 'offer', leadId, offer: o.key }, `Changed. ${offer.code} no longer works`)}
                  >
                    <Check className={cn('h-4 w-4', o.given === offer.label ? 'opacity-100' : 'opacity-0')} />
                    {o.label}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
            <Button
              variant="ghost"
              size="sm"
              className="gap-1.5 text-muted-foreground hover:text-destructive"
              disabled={!!busy}
              onClick={() => {
                if (window.confirm(`Remove ${offer.code}? The code stops working.`)) void run('remove', { action: 'remove_offer', leadId }, `${offer.code} removed`);
              }}
            >
              <Trash2 className="h-3.5 w-3.5" /> Remove
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          {OFFERS.map((o) => (
            <button
              key={o.key}
              type="button"
              disabled={!!busy}
              onClick={() => void run('offer', { action: 'offer', leadId, offer: o.key }, 'Code made')}
              className="flex h-11 w-full items-center justify-between rounded-xl border border-foreground/15 px-3.5 text-sm transition-colors hover:border-primary/40 hover:bg-primary/[0.04] disabled:opacity-50"
            >
              {o.label}
              {busy === 'offer' ? <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" /> : <span className="text-xs text-muted-foreground">Give</span>}
            </button>
          ))}
          <p className="pt-1 text-xs text-muted-foreground">A code just for them. One use, 30 days.</p>
        </div>
      )}
    </>
  );
}

function BackLink() {
  return (
    <Link href="/admin/rentals?view=leads" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
      <ArrowLeft className="h-4 w-4" /> Leads
    </Link>
  );
}
