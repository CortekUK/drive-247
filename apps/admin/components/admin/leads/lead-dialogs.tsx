'use client';

/**
 * Leads (Ghulam, 21–22 Dec 2026): the lead's info, its log, and the automatic
 * drop-off messages.
 *
 * LeadInfoDialog: everything the lead told us, where they came from, and their
 * PostHog recording. The table itself only shows their name (Ghulam, 22 Dec).
 *
 * LeadLogDialog: everything that happened to them in order (every step, the
 * drop-off email and SMS with the provider's status, team alerts, Bryan's
 * emails, texts and calls, a promo code), from admin_lead_events().
 *
 * LeadSettingsDialog ("Automatic messages"): three tabs, Email, SMS and Team.
 * Each message has a live preview with sample answers. The {{keys}} the sender
 * fills in are shown as plain words in brackets (lead-model toWords).
 */

import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CalendarCheck,
  CircleDot,
  Gift,
  Loader2,
  Mail,
  MessageSquare,
  Phone,
  PlayCircle,
  Plus,
  X,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toast } from '@/components/ui/sonner';
import {
  Pill,
  STEP,
  fromWords,
  posthogRecordingUrl,
  sampleFill,
  shortDateTime,
  sourceOf,
  toWords,
  type LeadEvent,
  type LeadRow,
  type LeadSettings,
} from './lead-model';

// ── Info ────────────────────────────────────────────────────────────────────

export function LeadInfoDialog({ lead, onOpenChange }: { lead: LeadRow | null; onOpenChange: (open: boolean) => void }) {
  const rec = lead ? posthogRecordingUrl(lead) : null;
  const step = lead ? STEP[lead.last_step ?? 'details'] ?? STEP.details : null;
  const src = lead ? sourceOf(lead) : null;
  const facts: Array<[string, React.ReactNode]> = lead
    ? [
        ['Email', lead.email],
        ['Phone', lead.phone],
        ['Fleet size', lead.fleet_size && `${lead.fleet_size} cars`],
        ['City', lead.city_state],
        ['Heard about us', lead.heard_about === 'other' && lead.heard_about_other ? lead.heard_about_other : lead.heard_about],
        ['Source', src && <Pill className={src.className}>{src.label}</Pill>],
        ['Ad campaign', lead.utm?.utm_campaign || null],
        ['Plan', lead.plan_id],
        ['Promo code used', lead.promo_code],
        ['Our offer', lead.offer_code && `${lead.offer_code} · ${lead.offer_label ?? ''}`],
        ['Opened in', lead.in_app_browser ? `${lead.in_app_browser} app` : null],
        ['Has a login', lead.has_login ? 'Yes' : null],
        ['Call booked', lead.next_call_at && shortDateTime(lead.next_call_at)],
        ['Started', shortDateTime(lead.created_at)],
        ['Last active', shortDateTime(lead.updated_at)],
        ['Added by', lead.added_by],
      ]
    : [];

  return (
    <Dialog open={!!lead} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
        {lead && (
          <>
            <DialogHeader>
              <DialogTitle className="flex flex-wrap items-center gap-2">
                {lead.full_name || lead.email || 'Lead'}
                {step && <Pill className={step.className}>Stopped at {step.label}</Pill>}
              </DialogTitle>
              <DialogDescription>What they told us and where they came from.</DialogDescription>
            </DialogHeader>
            <dl className="divide-y rounded-md border text-sm">
              {facts
                .filter(([, v]) => v)
                .map(([k, v]) => (
                  <div key={k} className="flex gap-3 px-3 py-2">
                    <dt className="w-32 shrink-0 text-muted-foreground">{k}</dt>
                    <dd className="min-w-0 break-words">{v}</dd>
                  </div>
                ))}
              <div className="flex gap-3 px-3 py-2">
                <dt className="w-32 shrink-0 text-muted-foreground">Recording</dt>
                <dd>
                  {rec ? (
                    <a href={rec} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-primary hover:underline">
                      <PlayCircle className="h-3.5 w-3.5" /> Watch in PostHog
                    </a>
                  ) : (
                    <span className="text-muted-foreground">Not found in PostHog</span>
                  )}
                </dd>
              </div>
            </dl>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ── The lead log ────────────────────────────────────────────────────────────

const STATUS_PILL: Record<LeadEvent['status'], { label: string; className: string }> = {
  ok: { label: 'Done', className: 'border-border bg-muted text-muted-foreground' },
  sent: { label: 'Sent', className: 'border-success/30 bg-success/10 text-success' },
  failed: { label: 'Failed', className: 'border-destructive/30 bg-destructive/10 text-destructive' },
  skipped: { label: 'Not sent', className: 'border-warning/30 bg-warning/10 text-warning' },
};

function channelIcon(e: LeadEvent) {
  const cls = 'h-4 w-4';
  if (e.kind === 'offer_created' || e.kind === 'offer_removed') return <Gift className={cls} />;
  if (e.kind === 'contact_call') return <Phone className={cls} />;
  switch (e.channel) {
    case 'email':
      return <Mail className={cls} />;
    case 'sms':
      return <MessageSquare className={cls} />;
    case 'push':
      return <Bell className={cls} />;
    case 'call':
      return <CalendarCheck className={cls} />;
    default:
      return <CircleDot className={cls} />;
  }
}

export function LeadLogDialog({ lead, onOpenChange }: { lead: LeadRow | null; onOpenChange: (open: boolean) => void }) {
  const events = useLeadEvents(lead);

  return (
    <Dialog open={!!lead} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
        {lead && (
          <>
            <DialogHeader>
              <DialogTitle>{lead.full_name || lead.email || 'Lead'}: log</DialogTitle>
              <DialogDescription>Everything this person did and everything we sent, in order.</DialogDescription>
            </DialogHeader>
            <LeadTimeline events={events} />
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

export function useLeadEvents(lead: LeadRow | null, reloadKey = 0): LeadEvent[] | null {
  const [events, setEvents] = useState<LeadEvent[] | null>(null);
  useEffect(() => {
    if (!lead) return;
    let live = true;
    setEvents(null);
    void supabase.rpc('admin_lead_events', { p_lead: lead.lead_id }).then(({ data, error }) => {
      if (!live) return;
      if (error) {
        console.error('[leads] admin_lead_events failed', error);
        toast.error('Could not load the lead log');
        setEvents([]);
        return;
      }
      setEvents(Array.isArray(data) ? (data as LeadEvent[]) : []);
    });
    return () => {
      live = false;
    };
  }, [lead, reloadKey]);
  return events;
}

export function LeadTimeline({ events }: { events: LeadEvent[] | null }) {
  if (!events) {
    return (
      <div className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading…
      </div>
    );
  }
  if (events.length === 0) return <p className="py-4 text-sm text-muted-foreground">Nothing logged yet. Leads from before 22 Dec have no log.</p>;
  return (
    <ol className="space-y-2">
      {events.map((e) => {
        const pill = STATUS_PILL[e.status];
        const d = e.detail ?? {};
        const reason = typeof d.reason === 'string' ? d.reason : typeof d.error === 'string' ? d.error : null;
        const text = typeof d.notes === 'string' && d.notes ? d.notes : typeof d.text === 'string' ? d.text : typeof d.subject === 'string' ? d.subject : null;
        const by = typeof d.by === 'string' ? d.by : null;
        return (
          <li key={e.id} className="flex gap-3 rounded-md border p-2.5">
            <span className="mt-0.5 text-muted-foreground">{channelIcon(e)}</span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5 text-sm">
                <span className="font-medium">{e.summary}</span>
                {e.status !== 'ok' && <Pill className={pill.className}>{pill.label}</Pill>}
                {e.http_status != null && <Pill className="border-border bg-background font-mono text-muted-foreground">{e.http_status}</Pill>}
              </div>
              {(e.recipient || by) && (
                <div className="text-xs text-muted-foreground">
                  {[e.recipient && `To ${e.recipient}`, by && `by ${by}`].filter(Boolean).join(' · ')}
                </div>
              )}
              {text && <div className="mt-1 line-clamp-4 whitespace-pre-wrap text-xs text-muted-foreground">“{text}”</div>}
              {reason && e.status !== 'sent' && e.status !== 'ok' && <div className="mt-1 text-xs text-warning">{reason}</div>}
            </div>
            <span className="shrink-0 text-xs text-muted-foreground">{shortDateTime(e.created_at)}</span>
          </li>
        );
      })}
    </ol>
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

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** A phone-style text bubble. */
export function SmsPreview({ text, from }: { text: string; from?: string }) {
  return (
    <div className="rounded-2xl border bg-muted/40 p-4">
      <div className="mb-3 text-center text-[11px] text-muted-foreground">{from ? `Text message from ${from}` : 'Text message'}</div>
      <div className="max-w-[85%] whitespace-pre-wrap break-words rounded-2xl rounded-bl-sm bg-background px-3.5 py-2.5 text-sm shadow-sm ring-1 ring-border">
        {text || <span className="text-muted-foreground">Your text appears here</span>}
      </div>
    </div>
  );
}

/**
 * The email roughly as it lands: a plain letter with the Drive247 logo (no
 * card, Ghulam 22 Dec), the button above the sign-off.
 */
export function EmailPreview({ subject, body, button }: { subject: string; body: string; button?: string }) {
  const paras = body.split(/\n{2,}/).filter((p) => p.trim());
  const signoff = button && paras.length > 1 && /^(thanks|thank you|best|cheers|regards|kind regards|all the best)\b/i.test(paras[paras.length - 1].trim()) ? 1 : 0;
  const para = (p: string, i: number) => <p key={i} className="whitespace-pre-wrap">{p}</p>;
  return (
    <div className="overflow-hidden rounded-lg border bg-background">
      <div className="space-y-0.5 border-b bg-muted/40 px-4 py-2.5 text-xs">
        <div className="text-muted-foreground">From Drive247 &lt;support@drive-247.com&gt;</div>
        <div className="font-medium text-foreground">{subject || 'No subject'}</div>
      </div>
      <div className="space-y-3 bg-white px-4 py-4 text-sm leading-relaxed text-[#2b2b38]">
        <div className="pb-1">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="https://www.drive-247.com/logo-light.png" alt="Drive247" className="h-auto w-[92px]" />
          <div className="mt-2 h-[3px] w-8 rounded bg-[#4f46e5]" />
        </div>
        {paras.slice(0, paras.length - signoff).map(para)}
        {button && <span className="inline-block rounded-md bg-[#4f46e5] px-4 py-2 text-sm font-semibold text-white">{button}</span>}
        {paras.slice(paras.length - signoff).map((p, i) => para(p, 1000 + i))}
        <div className="border-t pt-2 text-[11px] text-[#9a9aac]">Drive247 · drive-247.com · support@drive-247.com</div>
      </div>
    </div>
  );
}

export function LeadSettingsDialog({
  open,
  onOpenChange,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}) {
  const [s, setS] = useState<LeadSettings | null>(null);
  const [newEmail, setNewEmail] = useState('');
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testPhone, setTestPhone] = useState('');
  const [testEmail, setTestEmail] = useState('');

  useEffect(() => {
    if (!open) return;
    setS(null);
    void supabase
      .from('lead_outreach_settings')
      .select('*')
      .eq('id', true)
      .maybeSingle()
      .then(({ data, error }) => {
        if (error || !data) {
          toast.error('Could not load the messages');
          return;
        }
        const row = data as LeadSettings;
        setS({ ...row, email_subject: toWords(row.email_subject), email_body: toWords(row.email_body), sms_body: toWords(row.sms_body) });
      });
  }, [open]);

  const set = <K extends keyof LeadSettings>(k: K, v: LeadSettings[K]) => setS((p) => (p ? { ...p, [k]: v } : p));
  const placeholderLine = !!s && /^\+?1?555/.test(s.lead_line_number.replace(/[^\d+]/g, ''));

  const addEmail = () => {
    const e = newEmail.trim().toLowerCase();
    if (!s || !EMAIL_RE.test(e)) {
      toast.error('That is not an email address');
      return;
    }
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

  const sendTest = async () => {
    const to = testEmail.trim();
    if (to && !EMAIL_RE.test(to)) {
      toast.error('That is not an email address');
      return;
    }
    // The test sends what is saved, so save first.
    if (!(await save(false))) return;
    setTesting(true);
    const { data, error } = await supabase.functions.invoke('lead-dropoff-run', {
      body: { action: 'test', ...(to ? { email: to } : {}), ...(testPhone.trim() ? { phone: testPhone.trim() } : {}) },
    });
    setTesting(false);
    if (error || !data?.success) {
      toast.error(data?.error ?? 'Could not send the test');
      return;
    }
    const em = data.test?.email;
    const sm = data.test?.sms;
    toast.success(
      [em && `Email to ${em.to}: ${em.status}`, sm && `Text: ${sm.status === 'sent' ? 'sent' : sm.reason}`].filter(Boolean).join('. ') || 'Nothing to send',
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Automatic messages</DialogTitle>
          <DialogDescription>When someone stops signing up, we send them one email and one text, and tell our team.</DialogDescription>
        </DialogHeader>

        {!s ? (
          <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading…
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border p-3">
              <Label htmlFor="lead-on" className="text-sm font-medium">
                {s.is_enabled ? 'On: sent automatically' : 'Off: nothing is sent'}
              </Label>
              <div className="flex items-center gap-3">
                <Select value={String(s.delay_minutes)} onValueChange={(v) => set('delay_minutes', Number(v))}>
                  <SelectTrigger className="h-8 w-60">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {DELAYS.some((d) => d.v === s.delay_minutes) ? null : (
                      <SelectItem value={String(s.delay_minutes)}>{s.delay_minutes} minutes after</SelectItem>
                    )}
                    {DELAYS.map((d) => (
                      <SelectItem key={d.v} value={String(d.v)}>
                        {d.label} after they stop
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Switch id="lead-on" checked={s.is_enabled} onCheckedChange={(v) => set('is_enabled', v)} />
              </div>
            </div>

            <Tabs defaultValue="email">
              <TabsList>
                <TabsTrigger value="email" className="gap-1.5"><Mail className="h-4 w-4" /> Email</TabsTrigger>
                <TabsTrigger value="sms" className="gap-1.5"><MessageSquare className="h-4 w-4" /> Text</TabsTrigger>
                <TabsTrigger value="team" className="gap-1.5"><Bell className="h-4 w-4" /> Our team</TabsTrigger>
              </TabsList>

              <TabsContent value="email" className="mt-4">
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="lead-subject">Subject</Label>
                      <Input id="lead-subject" maxLength={200} value={s.email_subject} onChange={(e) => set('email_subject', e.target.value)} />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="lead-body">Message</Label>
                      <Textarea id="lead-body" rows={12} maxLength={5000} value={s.email_body} onChange={(e) => set('email_body', e.target.value)} />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label>What Maria would get</Label>
                    <EmailPreview subject={sampleFill(s.email_subject)} body={sampleFill(s.email_body)} button="Book a call with Bryan" />
                  </div>
                </div>
              </TabsContent>

              <TabsContent value="sms" className="mt-4">
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="lead-sms-on">Send a text too</Label>
                      <Switch id="lead-sms-on" checked={s.sms_enabled} onCheckedChange={(v) => set('sms_enabled', v)} />
                    </div>
                    <Textarea rows={5} maxLength={640} value={s.sms_body} onChange={(e) => set('sms_body', e.target.value)} disabled={!s.sms_enabled} />
                    <div className="space-y-1.5">
                      <Label htmlFor="lead-line">Our US number it comes from</Label>
                      <Input id="lead-line" maxLength={20} value={s.lead_line_number} onChange={(e) => set('lead_line_number', e.target.value)} />
                      {placeholderLine && (
                        <p className="flex items-center gap-1.5 text-xs text-warning">
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                          A made-up number for now: texts are not sent until our real number is here.
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label>What Maria would get</Label>
                    <SmsPreview text={s.sms_enabled ? sampleFill(s.sms_body) : ''} from={s.lead_line_number} />
                  </div>
                </div>
              </TabsContent>

              <TabsContent value="team" className="mt-4 space-y-3">
                <p className="text-sm text-muted-foreground">
                  These people get an email when a lead stops or books a call. On a phone with the app, turn on &ldquo;Lead
                  dropped off&rdquo; in Notifications to get a notification too.
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {s.alert_emails.length === 0 && <span className="text-sm text-muted-foreground">Nobody yet.</span>}
                  {s.alert_emails.map((e) => (
                    <span key={e} className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-sm">
                      {e}
                      <button
                        type="button"
                        aria-label={`Remove ${e}`}
                        className="text-muted-foreground hover:text-foreground"
                        onClick={() => set('alert_emails', s.alert_emails.filter((x) => x !== e))}
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </span>
                  ))}
                </div>
                <div className="flex gap-2">
                  <Input
                    placeholder="name@drive-247.com"
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addEmail();
                      }
                    }}
                  />
                  <Button type="button" variant="outline" className="gap-1.5" onClick={addEmail}>
                    <Plus className="h-4 w-4" /> Add
                  </Button>
                </div>
              </TabsContent>
            </Tabs>

            <section className={cn('space-y-2 rounded-md border p-3')}>
              <h3 className="text-sm font-medium">Try it</h3>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Input type="email" placeholder="Email (empty = your own)" value={testEmail} onChange={(e) => setTestEmail(e.target.value)} />
                <Input placeholder="Phone for the text (optional)" value={testPhone} onChange={(e) => setTestPhone(e.target.value)} />
                <Button type="button" variant="outline" onClick={() => void sendTest()} disabled={testing || saving}>
                  {testing ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Save and send a test'}
                </Button>
              </div>
            </section>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={() => void save()} disabled={!s || saving}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
