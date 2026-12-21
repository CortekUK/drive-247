'use client';

/**
 * Leads (Ghulam, 21 Dec 2026): the lead log, and "Messages & alerts".
 *
 * LeadLogDialog: what the lead told us, then everything that happened to them
 * in order (every step, the drop-off email and SMS with the provider's status,
 * each team alert, a call booked), from admin_lead_events().
 *
 * LeadSettingsDialog: the ONE drop-off email and SMS (with {{placeholders}}),
 * the delay, whether it is on, who on our side is emailed, and the lead line
 * number. "Send me a test" sends both, with sample answers, to the admin.
 */

import { useEffect, useState } from 'react';
import { AlertTriangle, Bell, CalendarCheck, CircleDot, Loader2, Mail, MessageSquare, PlayCircle, Plus, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toast } from '@/components/ui/sonner';
import {
  PLACEHOLDERS,
  Pill,
  STEP,
  posthogRecordingUrl,
  shortDateTime,
  type LeadEvent,
  type LeadRow,
  type LeadSettings,
} from './lead-model';

// ── The lead log ────────────────────────────────────────────────────────────

const STATUS_PILL: Record<LeadEvent['status'], { label: string; className: string }> = {
  ok: { label: 'Done', className: 'border-border bg-muted text-muted-foreground' },
  sent: { label: 'Sent', className: 'border-success/30 bg-success/10 text-success' },
  failed: { label: 'Failed', className: 'border-destructive/30 bg-destructive/10 text-destructive' },
  skipped: { label: 'Not sent', className: 'border-warning/30 bg-warning/10 text-warning' },
};

function channelIcon(e: LeadEvent) {
  const cls = 'h-4 w-4';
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
  }, [lead]);

  const rec = lead ? posthogRecordingUrl(lead) : null;
  const step = lead ? STEP[lead.last_step ?? 'details'] ?? STEP.details : null;
  const facts: Array<[string, string | null | undefined]> = lead
    ? [
        ['Email', lead.email],
        ['Phone', lead.phone],
        ['Fleet size', lead.fleet_size],
        ['City', lead.city_state],
        ['Heard about us', lead.heard_about === 'other' && lead.heard_about_other ? lead.heard_about_other : lead.heard_about],
        ['Plan', lead.plan_id],
        ['Promo code', lead.promo_code],
        ['Opened in', lead.in_app_browser ? `${lead.in_app_browser} app` : null],
        ['Ad', lead.utm ? [lead.utm.utm_source, lead.utm.utm_campaign].filter(Boolean).join(' / ') : null],
        ['Started', shortDateTime(lead.created_at)],
      ]
    : [];

  return (
    <Dialog open={!!lead} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
        {lead && (
          <>
            <DialogHeader>
              <DialogTitle className="flex flex-wrap items-center gap-2">
                {lead.full_name || lead.email || 'Lead'}
                {step && <Pill className={step.className}>Stopped at {step.label}</Pill>}
              </DialogTitle>
              <DialogDescription>Lead log: everything this person did and everything we sent.</DialogDescription>
            </DialogHeader>

            <div className="grid grid-cols-1 gap-x-6 gap-y-1.5 rounded-md border p-3 text-sm sm:grid-cols-2">
              {facts
                .filter(([, v]) => v)
                .map(([k, v]) => (
                  <div key={k} className="flex gap-2">
                    <span className="w-28 shrink-0 text-muted-foreground">{k}</span>
                    <span className="min-w-0 break-words">{v}</span>
                  </div>
                ))}
              <div className="flex gap-2">
                <span className="w-28 shrink-0 text-muted-foreground">Recording</span>
                {rec ? (
                  <a href={rec} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
                    <PlayCircle className="h-3.5 w-3.5" /> Watch in PostHog
                  </a>
                ) : (
                  <span className="text-muted-foreground">None saved (signed up before 22 Dec)</span>
                )}
              </div>
            </div>

            <div>
              <h3 className="mb-2 text-sm font-medium">Timeline</h3>
              {!events ? (
                <div className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" /> Loading…
                </div>
              ) : events.length === 0 ? (
                <p className="py-4 text-sm text-muted-foreground">Nothing logged yet. Leads from before 22 Dec have no log.</p>
              ) : (
                <ol className="space-y-2">
                  {events.map((e) => {
                    const pill = STATUS_PILL[e.status];
                    const reason = typeof e.detail?.reason === 'string' ? e.detail.reason : typeof e.detail?.error === 'string' ? e.detail.error : null;
                    const text = typeof e.detail?.text === 'string' ? e.detail.text : typeof e.detail?.subject === 'string' ? e.detail.subject : null;
                    return (
                      <li key={e.id} className="flex gap-3 rounded-md border p-2.5">
                        <span className="mt-0.5 text-muted-foreground">{channelIcon(e)}</span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5 text-sm">
                            <span className="font-medium">{e.summary}</span>
                            {e.status !== 'ok' && <Pill className={pill.className}>{pill.label}</Pill>}
                            {e.http_status != null && (
                              <Pill className="border-border bg-background font-mono text-muted-foreground">{e.http_status}</Pill>
                            )}
                          </div>
                          {e.recipient && <div className="text-xs text-muted-foreground">To {e.recipient}</div>}
                          {text && <div className="mt-1 whitespace-pre-wrap text-xs text-muted-foreground">“{text}”</div>}
                          {reason && e.status !== 'sent' && e.status !== 'ok' && (
                            <div className="mt-1 text-xs text-warning">{reason}</div>
                          )}
                        </div>
                        <span className="shrink-0 text-xs text-muted-foreground">{shortDateTime(e.created_at)}</span>
                      </li>
                    );
                  })}
                </ol>
              )}
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ── Messages & alerts ───────────────────────────────────────────────────────

const DELAYS = [
  { v: 30, label: '30 minutes' },
  { v: 60, label: '1 hour' },
  { v: 120, label: '2 hours' },
  { v: 360, label: '6 hours' },
  { v: 1440, label: '1 day' },
];

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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
          toast.error('Could not load the lead settings');
          return;
        }
        setS(data as LeadSettings);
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

  const save = async () => {
    if (!s) return;
    setSaving(true);
    const { data: auth } = await supabase.auth.getUser();
    const { error } = await supabase
      .from('lead_outreach_settings')
      .update({
        is_enabled: s.is_enabled,
        delay_minutes: s.delay_minutes,
        email_subject: s.email_subject.trim(),
        email_body: s.email_body.trim(),
        sms_enabled: s.sms_enabled,
        sms_body: s.sms_body.trim(),
        alert_emails: s.alert_emails,
        lead_line_number: s.lead_line_number.trim(),
        updated_at: new Date().toISOString(),
        updated_by: auth.user?.id ?? null,
      })
      .eq('id', true);
    setSaving(false);
    if (error) {
      toast.error(`Could not save: ${error.message}`);
      return;
    }
    toast.success('Saved');
    onSaved();
    onOpenChange(false);
  };

  const sendTest = async () => {
    const to = testEmail.trim();
    if (to && !EMAIL_RE.test(to)) {
      toast.error('That is not an email address');
      return;
    }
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
      [em && `Email to ${em.to}: ${em.status}`, sm && `SMS: ${sm.status === 'sent' ? 'sent' : sm.reason}`].filter(Boolean).join('. ') ||
        'Nothing to send',
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Messages &amp; alerts</DialogTitle>
          <DialogDescription>
            When a lead stops and does nothing for a while, we send them this email (and this SMS if they gave a phone), once,
            and tell the people below. Saved changes apply to the next message.
          </DialogDescription>
        </DialogHeader>

        {!s ? (
          <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading…
          </div>
        ) : (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border p-3">
              <div>
                <Label htmlFor="lead-on" className="text-sm font-medium">Send automatically</Label>
                <p className="text-xs text-muted-foreground">Only leads who start signing up from {shortDateTime(s.starts_from)} on.</p>
              </div>
              <div className="flex items-center gap-3">
                <Select value={String(s.delay_minutes)} onValueChange={(v) => set('delay_minutes', Number(v))}>
                  <SelectTrigger className="h-8 w-40">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {DELAYS.some((d) => d.v === s.delay_minutes) ? null : (
                      <SelectItem value={String(s.delay_minutes)}>{s.delay_minutes} minutes</SelectItem>
                    )}
                    {DELAYS.map((d) => (
                      <SelectItem key={d.v} value={String(d.v)}>
                        after {d.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Switch id="lead-on" checked={s.is_enabled} onCheckedChange={(v) => set('is_enabled', v)} />
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5 text-xs text-muted-foreground">
              <span>You can use:</span>
              {PLACEHOLDERS.map((p) => (
                <code key={p.key} title={p.hint} className="rounded bg-muted px-1 py-0.5">{`{{${p.key}}}`}</code>
              ))}
            </div>

            <section className="space-y-2">
              <h3 className="flex items-center gap-2 text-sm font-medium"><Mail className="h-4 w-4" /> Email</h3>
              <div className="space-y-1.5">
                <Label htmlFor="lead-subject">Subject</Label>
                <Input id="lead-subject" maxLength={200} value={s.email_subject} onChange={(e) => set('email_subject', e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="lead-body">Message</Label>
                <Textarea id="lead-body" rows={11} maxLength={5000} value={s.email_body} onChange={(e) => set('email_body', e.target.value)} />
                <p className="text-xs text-muted-foreground">
                  A &ldquo;Book a call with Bryan&rdquo; button is always added under the message. It goes from support@drive-247.com.
                </p>
              </div>
            </section>

            <section className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-sm font-medium"><MessageSquare className="h-4 w-4" /> SMS</h3>
                <Switch checked={s.sms_enabled} onCheckedChange={(v) => set('sms_enabled', v)} aria-label="Send the SMS" />
              </div>
              <Textarea rows={3} maxLength={640} value={s.sms_body} onChange={(e) => set('sms_body', e.target.value)} disabled={!s.sms_enabled} />
              <p className="text-xs text-muted-foreground">{s.sms_body.length} characters. The booking link adds about 75.</p>
              <div className="space-y-1.5">
                <Label htmlFor="lead-line">Lead line (US number it is sent from)</Label>
                <Input id="lead-line" maxLength={20} value={s.lead_line_number} onChange={(e) => set('lead_line_number', e.target.value)} />
                {placeholderLine && (
                  <p className="flex items-center gap-1.5 text-xs text-warning">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    This is a placeholder number. SMS is logged as &ldquo;not sent&rdquo; until our real number is set here.
                  </p>
                )}
              </div>
            </section>

            <section className="space-y-2">
              <h3 className="flex items-center gap-2 text-sm font-medium"><Bell className="h-4 w-4" /> Tell our team</h3>
              <p className="text-xs text-muted-foreground">
                These people get an email when a lead drops off or books a call. Super admins with the app on their phone also get a
                notification when they turn on &ldquo;Lead dropped off&rdquo; in Notifications.
              </p>
              <div className="flex flex-wrap gap-1.5">
                {s.alert_emails.length === 0 && <span className="text-xs text-muted-foreground">Nobody yet.</span>}
                {s.alert_emails.map((e) => (
                  <span key={e} className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs">
                    {e}
                    <button
                      type="button"
                      aria-label={`Remove ${e}`}
                      className="text-muted-foreground hover:text-foreground"
                      onClick={() => set('alert_emails', s.alert_emails.filter((x) => x !== e))}
                    >
                      <X className="h-3 w-3" />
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
            </section>

            <section className={cn('space-y-2 rounded-md border p-3')}>
              <h3 className="text-sm font-medium">Send me a test</h3>
              <p className="text-xs text-muted-foreground">
                The saved email (and SMS, if you type a phone) with sample answers. Leave the email empty to send it to yourself. Save first to test your changes.
              </p>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Input type="email" placeholder="Email to send it to" value={testEmail} onChange={(e) => setTestEmail(e.target.value)} />
                <Input placeholder="Phone for the SMS (optional)" value={testPhone} onChange={(e) => setTestPhone(e.target.value)} />
                <Button type="button" variant="outline" onClick={() => void sendTest()} disabled={testing}>
                  {testing ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Send test'}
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
