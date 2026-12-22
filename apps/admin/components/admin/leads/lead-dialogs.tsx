'use client';

/**
 * Leads (Ghulam, 21–22 Dec 2026): the dialogs, drawn like Northwind's (the
 * brand wash across the top, 44px fields, little text).
 *
 * LeadInfoDialog      what the lead told us, where they came from, the recording
 * LeadLogDialog       everything that happened to them, in order
 * LeadSettingsDialog  "Automatic messages": the drop-off email, the text, who
 *                     on our team hears about it
 *
 * Also the pieces the lead page shares: useLeadEvents, LeadTimeline, the email
 * and text previews, leadAction (calls the lead-contact edge function).
 */

import { useEffect, useState, type ReactNode } from 'react';
import { AlertTriangle, BadgePercent, Bell, CalendarCheck, CircleDot, Loader2, Mail, MessageSquare, Pencil, Phone, Plus, Send, UserPlus, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toast } from '@/components/ui/sonner';
import { CONTROL, FORM_DIALOG_WASH, Segmented, ToggleTile } from '@/components/admin/form-grid';
import { PostHogLogo } from './posthog-logo';
import {
  STEP,
  dayTime,
  fromWords,
  posthogRecordingUrl,
  sampleFill,
  sourceOf,
  toWords,
  type LeadEvent,
  type LeadRow,
  type LeadSettings,
} from './lead-model';

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** The 44px control, as a textarea. */
export const AREA = CONTROL.replace('h-11', 'min-h-[7rem] py-3 leading-relaxed') + ' resize-y';

/** One call to lead-contact. A 4xx/5xx still carries our { error } body. */
export async function leadAction<T = Record<string, unknown>>(body: Record<string, unknown> | FormData): Promise<{ ok: boolean; data: T & { error?: string } }> {
  const { data, error } = await supabase.functions.invoke('lead-contact', { body });
  if (error) {
    let msg = 'Something went wrong';
    try {
      const j = await (error as { context?: Response }).context?.json();
      if (j?.error) msg = j.error;
    } catch {
      /* keep the generic message */
    }
    return { ok: false, data: { error: msg } as T & { error?: string } };
  }
  return { ok: !!data?.success, data };
}

// ── The dialog shell ────────────────────────────────────────────────────────

/** Northwind's dialog: the wash across the top, a title, one short line, the body, a footer. */
export function LeadDialog({
  open,
  onOpenChange,
  title,
  line,
  width = 'max-w-[560px]',
  footer,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  line?: string;
  width?: string;
  footer?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={cn('flex max-h-[88vh] flex-col gap-0 overflow-hidden p-0 max-sm:p-0', width)} style={FORM_DIALOG_WASH}>
        <div className="shrink-0 px-6 pb-4 pt-6 sm:px-8 sm:pt-7">
          <DialogTitle className="pr-8 text-xl font-semibold tracking-tight">{title}</DialogTitle>
          {line ? <DialogDescription className="mt-1 text-sm text-muted-foreground">{line}</DialogDescription> : <DialogDescription className="sr-only">{title}</DialogDescription>}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-6 sm:px-8">{children}</div>
        {footer && <div className="flex shrink-0 items-center gap-2 border-t border-foreground/10 bg-background/60 px-6 py-4 backdrop-blur sm:px-8">{footer}</div>}
      </DialogContent>
    </Dialog>
  );
}

// ── Info ────────────────────────────────────────────────────────────────────

/** The facts about a lead, as label / value rows. Shared by the dialog and the lead page. */
export function LeadFacts({ lead, compact = false }: { lead: LeadRow; compact?: boolean }) {
  const rec = posthogRecordingUrl(lead);
  const rows: Array<[string, ReactNode]> = [
    ...(compact ? [] : ([['Email', lead.email], ['Phone', lead.phone]] as Array<[string, ReactNode]>)),
    ['Source', sourceOf(lead).label + (lead.utm?.utm_campaign ? ` · ${lead.utm.utm_campaign}` : '')],
    ['Stopped at', (STEP[lead.last_step ?? 'details'] ?? STEP.details).label],
    ['Started', dayTime(lead.created_at)],
    ['Dropped off', dayTime(lead.updated_at)],
    ['Fleet size', lead.fleet_size && `${lead.fleet_size} cars`],
    ['City', lead.city_state],
    ['Heard about us', lead.heard_about === 'other' && lead.heard_about_other ? lead.heard_about_other : lead.heard_about],
    ['Plan', lead.plan_id],
    ['Promo code used', lead.promo_code],
    ['Call booked', lead.next_call_at && dayTime(lead.next_call_at)],
    ['Opened in', lead.in_app_browser ? `${lead.in_app_browser} app` : null],
    ['Added by', lead.added_by],
  ];
  return (
    <dl className="space-y-2.5 text-sm">
      {rows
        .filter(([, v]) => v)
        .map(([k, v]) => (
          <div key={k} className="flex gap-4">
            <dt className="w-28 shrink-0 text-muted-foreground">{k}</dt>
            <dd className="min-w-0 break-words text-foreground">{v}</dd>
          </div>
        ))}
      <div className="flex gap-4">
        <dt className="w-28 shrink-0 text-muted-foreground">Recording</dt>
        <dd>
          {rec ? (
            <a href={rec} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 font-medium text-foreground hover:underline">
              <PostHogLogo className="h-3 w-[22px] shrink-0" /> Watch in PostHog
            </a>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-muted-foreground">
              <PostHogLogo className="h-3 w-[22px] shrink-0 opacity-40 grayscale" /> Not in PostHog
            </span>
          )}
        </dd>
      </div>
    </dl>
  );
}

export function LeadInfoDialog({ lead, onOpenChange }: { lead: LeadRow | null; onOpenChange: (open: boolean) => void }) {
  return (
    <LeadDialog open={!!lead} onOpenChange={onOpenChange} title={lead?.full_name || lead?.email || 'Lead'} line="What they told us and where they came from.">
      {lead && <LeadFacts lead={lead} />}
    </LeadDialog>
  );
}

// ── The log ─────────────────────────────────────────────────────────────────

export function LeadLogDialog({ lead, onOpenChange }: { lead: LeadRow | null; onOpenChange: (open: boolean) => void }) {
  const events = useLeadEvents(lead?.lead_id ?? null);
  return (
    <LeadDialog open={!!lead} onOpenChange={onOpenChange} title={`${lead?.full_name || lead?.email || 'Lead'}`} line="Everything that happened, newest first." width="max-w-[620px]">
      <LeadTimeline events={events ? [...events].reverse() : null} />
    </LeadDialog>
  );
}

export function useLeadEvents(leadId: string | null, reloadKey = 0): LeadEvent[] | null {
  const [events, setEvents] = useState<LeadEvent[] | null>(null);
  useEffect(() => {
    if (!leadId) return;
    let live = true;
    setEvents(null);
    void supabase.rpc('admin_lead_events', { p_lead: leadId }).then(({ data, error }) => {
      if (!live) return;
      if (error) {
        console.error('[leads] admin_lead_events failed', error);
        toast.error('Could not load the log');
        setEvents([]);
        return;
      }
      // The AI summary is kept as a hidden event; it has its own tab.
      setEvents(Array.isArray(data) ? (data as LeadEvent[]).filter((e) => e.kind !== 'ai_summary') : []);
    });
    return () => {
      live = false;
    };
  }, [leadId, reloadKey]);
  return events;
}

function eventIcon(e: LeadEvent) {
  const cls = 'h-3.5 w-3.5';
  if (e.kind.startsWith('offer_')) return <BadgePercent className={cls} />;
  if (e.kind === 'contact_call') return <Phone className={cls} />;
  if (e.kind === 'lead_added') return <UserPlus className={cls} />;
  if (e.kind === 'lead_edited') return <Pencil className={cls} />;
  if (e.kind === 'call_booked') return <CalendarCheck className={cls} />;
  switch (e.channel) {
    case 'email':
      return <Mail className={cls} />;
    case 'sms':
      return <MessageSquare className={cls} />;
    case 'push':
      return <Bell className={cls} />;
    default:
      return <CircleDot className={cls} />;
  }
}

const STATUS_WORD: Partial<Record<LeadEvent['status'], string>> = { failed: 'Failed', skipped: 'Not sent' };

/** A quiet vertical timeline: icon, what happened, one muted line, the time. */
export function LeadTimeline({ events }: { events: LeadEvent[] | null }) {
  if (!events) {
    return (
      <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading…
      </div>
    );
  }
  if (events.length === 0) return <p className="py-6 text-sm text-muted-foreground">Nothing yet.</p>;
  return (
    <ol className="relative space-y-5 before:absolute before:bottom-2 before:left-[13px] before:top-2 before:w-px before:bg-foreground/10">
      {events.map((e) => {
        const d = e.detail ?? {};
        const quote = typeof d.notes === 'string' && d.notes ? d.notes : typeof d.text === 'string' ? d.text : null;
        const reason = typeof d.reason === 'string' ? d.reason : typeof d.error === 'string' ? d.error : null;
        const by = typeof d.by === 'string' ? d.by.split('@')[0] : null;
        const word = STATUS_WORD[e.status];
        return (
          <li key={e.id} className="relative flex gap-3">
            <span className="relative z-[1] mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-background text-muted-foreground ring-1 ring-foreground/10">
              {eventIcon(e)}
            </span>
            <div className="min-w-0 flex-1 pt-1">
              <div className="flex items-baseline justify-between gap-3">
                <p className="text-sm text-foreground">
                  {e.summary}
                  {word && <span className="ml-2 text-xs font-medium text-muted-foreground">· {word}</span>}
                </p>
                <span className="shrink-0 text-xs text-muted-foreground">{dayTime(e.created_at)}</span>
              </div>
              {(e.recipient || by) && <p className="text-xs text-muted-foreground">{[e.recipient, by && `by ${by}`].filter(Boolean).join(' · ')}</p>}
              {quote && <p className="mt-1.5 line-clamp-3 whitespace-pre-wrap text-xs text-muted-foreground">{quote}</p>}
              {reason && word && <p className="mt-1 text-xs text-muted-foreground">{reason}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

// ── Previews ────────────────────────────────────────────────────────────────

/** A phone-style text bubble. */
export function SmsPreview({ text }: { text: string }) {
  return (
    <div className="rounded-2xl bg-muted/50 p-5">
      <div className="max-w-[85%] whitespace-pre-wrap break-words rounded-2xl rounded-bl-md bg-background px-4 py-3 text-sm leading-relaxed shadow-sm ring-1 ring-foreground/5">
        {text || <span className="text-muted-foreground">Your text appears here</span>}
      </div>
    </div>
  );
}

/** The email as it lands: a plain letter with the logo, the button above the sign-off. */
export function EmailPreview({ subject, body, button }: { subject: string; body: string; button?: string }) {
  const paras = body.split(/\n{2,}/).filter((p) => p.trim());
  const signoff = button && paras.length > 1 && /^(thanks|thank you|best|cheers|regards|kind regards|all the best)\b/i.test(paras[paras.length - 1].trim()) ? 1 : 0;
  const para = (p: string, i: number) => <p key={i} className="whitespace-pre-wrap">{p}</p>;
  return (
    <div className="overflow-hidden rounded-2xl bg-white ring-1 ring-foreground/10">
      <div className="border-b border-black/5 px-5 py-3 text-sm font-medium text-[#0b0b1a]">{subject || 'No subject'}</div>
      <div className="space-y-3 px-5 py-5 text-sm leading-relaxed text-[#2b2b38]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="https://www.drive-247.com/logo-light.png" alt="Drive247" className="h-auto w-[88px]" />
        {paras.slice(0, paras.length - signoff).map(para)}
        {button && <span className="inline-block rounded-md bg-[#4f46e5] px-4 py-2 text-sm font-semibold text-white">{button}</span>}
        {paras.slice(paras.length - signoff).map((p, i) => para(p, 1000 + i))}
      </div>
    </div>
  );
}

// ── Automatic messages ──────────────────────────────────────────────────────

const DELAYS = [
  { v: 30, label: '30 minutes' },
  { v: 60, label: '1 hour' },
  { v: 120, label: '2 hours' },
  { v: 360, label: '6 hours' },
  { v: 1440, label: '1 day' },
];

type Part = 'email' | 'sms' | 'team';
const PARTS = [
  { value: 'email', label: 'Email' },
  { value: 'sms', label: 'Text' },
  { value: 'team', label: 'Our team' },
] as const;

export function LeadSettingsDialog({ open, onOpenChange, onSaved }: { open: boolean; onOpenChange: (open: boolean) => void; onSaved: () => void }) {
  const [s, setS] = useState<LeadSettings | null>(null);
  const [part, setPart] = useState<Part>('email');
  const [preview, setPreview] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [testEmail, setTestEmail] = useState('');
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setS(null);
    setPart('email');
    setPreview(false);
    void supabase
      .from('lead_outreach_settings')
      .select('*')
      .eq('id', true)
      .maybeSingle()
      .then(({ data, error }) => {
        if (error || !data) return toast.error('Could not load the messages');
        const row = data as LeadSettings;
        setS({ ...row, email_subject: toWords(row.email_subject), email_body: toWords(row.email_body), sms_body: toWords(row.sms_body) });
      });
  }, [open]);

  const set = <K extends keyof LeadSettings>(k: K, v: LeadSettings[K]) => setS((p) => (p ? { ...p, [k]: v } : p));
  const placeholderLine = !!s && /^\+?1?555/.test(s.lead_line_number.replace(/[^\d+]/g, ''));

  const addEmail = () => {
    const e = newEmail.trim().toLowerCase();
    if (!s || !EMAIL_RE.test(e)) return toast.error('That is not an email address');
    if (!s.alert_emails.includes(e)) set('alert_emails', [...s.alert_emails, e]);
    setNewEmail('');
  };

  const save = async (close = true) => {
    if (!s) return false;
    setSaving(true);
    const { data: auth } = await supabase.auth.getUser();
    const { error } = await supabase
      .from('lead_outreach_settings')
      .update({
        is_enabled: s.is_enabled,
        delay_minutes: s.delay_minutes,
        email_subject: fromWords(s.email_subject.trim()),
        email_body: fromWords(s.email_body.trim()),
        sms_enabled: s.sms_enabled,
        sms_body: fromWords(s.sms_body.trim()),
        alert_emails: s.alert_emails,
        lead_line_number: s.lead_line_number.trim(),
        updated_at: new Date().toISOString(),
        updated_by: auth.user?.id ?? null,
      })
      .eq('id', true);
    setSaving(false);
    if (error) {
      toast.error(`Could not save: ${error.message}`);
      return false;
    }
    onSaved();
    if (close) {
      toast.success('Saved');
      onOpenChange(false);
    }
    return true;
  };

  /** Saves, then sends the saved email (and text) with sample answers. */
  const sendTest = async () => {
    const to = testEmail.trim();
    if (to && !EMAIL_RE.test(to)) return toast.error('That is not an email address');
    if (!(await save(false))) return;
    setTesting(true);
    const { data, error } = await supabase.functions.invoke('lead-dropoff-run', { body: { action: 'test', ...(to ? { email: to } : {}) } });
    setTesting(false);
    if (error || !data?.success) return toast.error(data?.error ?? 'Could not send the test');
    toast.success(data.test?.email ? `Test sent to ${data.test.email.to}` : 'Nothing to send');
  };

  return (
    <LeadDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Automatic messages"
      line="Sent when someone stops signing up."
      width="max-w-[600px]"
      footer={
        <>
          <div className="relative mr-auto hidden w-56 sm:block">
            <input
              type="email"
              value={testEmail}
              onChange={(e) => setTestEmail(e.target.value)}
              placeholder="Send a test to…"
              className={cn(CONTROL, 'h-9 pr-9 text-xs')}
            />
            <button
              type="button"
              aria-label="Save and send a test"
              disabled={!s || testing || saving}
              onClick={() => void sendTest()}
              className="absolute right-1 top-1/2 flex size-7 -translate-y-1/2 items-center justify-center rounded-lg text-primary hover:bg-primary/10 disabled:opacity-40"
            >
              {testing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
            </button>
          </div>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={() => void save()} disabled={!s || saving}>
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            Save
          </Button>
        </>
      }
    >
      {!s ? (
        <div className="flex items-center gap-2 py-10 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading…
        </div>
      ) : (
        <div className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-2">
            <ToggleTile label="Automatic messages" checked={s.is_enabled} onChange={(v) => set('is_enabled', v)} on="On" off="Off" />
            <Select value={String(s.delay_minutes)} onValueChange={(v) => set('delay_minutes', Number(v))} disabled={!s.is_enabled}>
              <SelectTrigger className={cn(CONTROL, 'justify-between')}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {!DELAYS.some((d) => d.v === s.delay_minutes) && <SelectItem value={String(s.delay_minutes)}>{s.delay_minutes} minutes after they stop</SelectItem>}
                {DELAYS.map((d) => (
                  <SelectItem key={d.v} value={String(d.v)}>
                    {d.label} after they stop
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <Segmented value={part} options={PARTS} onChange={(v) => { setPart(v); setPreview(false); }} />

          {part === 'email' && (
            <div className="space-y-3">
              <PreviewSwitch preview={preview} onChange={setPreview} />
              {preview ? (
                <EmailPreview subject={sampleFill(s.email_subject)} body={sampleFill(s.email_body)} button="Book a call with Bryan" />
              ) : (
                <>
                  <input aria-label="Subject" maxLength={200} value={s.email_subject} onChange={(e) => set('email_subject', e.target.value)} className={CONTROL} />
                  <textarea aria-label="Message" rows={10} maxLength={5000} value={s.email_body} onChange={(e) => set('email_body', e.target.value)} className={AREA} />
                  <p className="text-xs text-muted-foreground">Words in [brackets] are filled in for each person. A “Book a call with Bryan” button is added.</p>
                </>
              )}
            </div>
          )}

          {part === 'sms' && (
            <div className="space-y-3">
              <ToggleTile label="Send a text" checked={s.sms_enabled} onChange={(v) => set('sms_enabled', v)} on="Send a text too" off="No text" />
              {s.sms_enabled && (
                <>
                  <PreviewSwitch preview={preview} onChange={setPreview} />
                  {preview ? (
                    <SmsPreview text={sampleFill(s.sms_body)} />
                  ) : (
                    <textarea aria-label="Text" rows={4} maxLength={640} value={s.sms_body} onChange={(e) => set('sms_body', e.target.value)} className={AREA} />
                  )}
                  <div>
                    <input aria-label="Our US number" maxLength={20} value={s.lead_line_number} onChange={(e) => set('lead_line_number', e.target.value)} className={CONTROL} />
                    {placeholderLine && (
                      <p className="mt-1.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" /> Placeholder number: texts wait for our real one.
                      </p>
                    )}
                  </div>
                </>
              )}
            </div>
          )}

          {part === 'team' && (
            <div className="space-y-3">
              <p className="text-sm text-muted-foreground">Emailed when a lead stops or books a call.</p>
              <div className="relative">
                <input
                  type="email"
                  placeholder="name@drive-247.com"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addEmail();
                    }
                  }}
                  className={cn(CONTROL, 'pr-12')}
                />
                <button type="button" aria-label="Add" onClick={addEmail} className="absolute right-1.5 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-lg bg-primary/10 text-primary hover:bg-primary/20">
                  <Plus className="h-4 w-4" />
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {s.alert_emails.length === 0 && <span className="text-sm text-muted-foreground">Nobody yet.</span>}
                {s.alert_emails.map((e) => (
                  <span key={e} className="inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1 text-sm">
                    {e}
                    <button type="button" aria-label={`Remove ${e}`} className="text-muted-foreground hover:text-foreground" onClick={() => set('alert_emails', s.alert_emails.filter((x) => x !== e))}>
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </LeadDialog>
  );
}

/** Edit | Preview, as two small words. */
function PreviewSwitch({ preview, onChange }: { preview: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex justify-end gap-1 text-xs">
      {(['Edit', 'Preview'] as const).map((w) => {
        const on = (w === 'Preview') === preview;
        return (
          <button
            key={w}
            type="button"
            onClick={() => onChange(w === 'Preview')}
            className={cn('rounded-full px-2.5 py-1 transition-colors', on ? 'bg-foreground/[0.07] font-medium text-foreground' : 'text-muted-foreground hover:text-foreground')}
          >
            {w}
          </button>
        );
      })}
    </div>
  );
}
