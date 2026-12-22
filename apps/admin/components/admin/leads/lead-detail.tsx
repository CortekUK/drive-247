'use client';

/**
 * One lead, on its own page (Ghulam, 22 Dec 2026: "open a full page for the
 * contact, give open space inside it"). /admin/leads/<id>.
 *
 *   left   write to them (Email | Text), then everything that happened
 *   right  the offer, then the facts and the recording
 *
 * Sending goes through the lead-contact edge function; the first email, text
 * or call marks them contacted.
 */

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { ArrowLeft, BadgePercent, Check, ChevronDown, Copy, Loader2, Phone, PhoneCall, Trash2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { toast } from '@/components/ui/sonner';
import { CONTROL, Segmented } from '@/components/admin/form-grid';
import { AREA, LeadFacts, LeadTimeline, leadAction, useLeadEvents } from './lead-dialogs';
import { LogCallDialog } from './lead-contact';
import { OFFERS, type LeadRow } from './lead-model';

function first(name: string | null) {
  const f = (name ?? '').trim().split(/\s+/)[0] ?? '';
  return f ? f.charAt(0).toUpperCase() + f.slice(1).toLowerCase() : 'there';
}

const SIGNOFF = '\n\nThanks,';

function Panel({ title, icon, action, children, className }: { title: string; icon?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn('rounded-3xl border border-foreground/10 bg-card p-6', className)}>
      <div className="mb-5 flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-base font-semibold">
          {icon}
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export function LeadDetailPage({ leadId }: { leadId: string }) {
  const [lead, setLead] = useState<LeadRow | null | undefined>(undefined);
  const [reload, setReload] = useState(0);
  const events = useLeadEvents(lead ? leadId : null, reload);
  const [mode, setMode] = useState<'email' | 'sms'>('email');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [sms, setSms] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [callOpen, setCallOpen] = useState(false);
  const [placeholderLine, setPlaceholderLine] = useState(false);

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
    void supabase
      .from('lead_outreach_settings')
      .select('lead_line_number')
      .eq('id', true)
      .maybeSingle()
      .then(({ data }) => setPlaceholderLine(/^\+?1?555/.test(String((data as { lead_line_number?: string } | null)?.lead_line_number ?? '').replace(/[^\d+]/g, ''))));
  }, [load]);

  // The first draft, once the lead is known.
  const name = lead ? first(lead.full_name) : '';
  useEffect(() => {
    if (!lead) return;
    setSubject((s) => s || 'Finishing your Drive247 setup');
    setBody((b) => b || `Hi ${name},\n\nI'm Bryan from Drive247. I saw you started setting up your account. Is there anything I can help with? I can set it up with you on a quick call.${SIGNOFF}\nBryan`);
    setSms((t) => t || `Hi ${name}, it's Bryan from Drive247. I saw you started setting up your account. Can I help you finish it?`);
  }, [lead, name]);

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
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
          <Skeleton className="h-96 rounded-3xl" />
          <Skeleton className="h-96 rounded-3xl" />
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
  const offerLine = offer ? `\n\nHere's ${offer.label.charAt(0).toLowerCase()}${offer.label.slice(1)}, just for you: ${offer.link}` : '';
  const offerInEmail = !!offer && body.includes(offer.link);
  const offerInSms = !!offer && sms.includes(offer.link);

  return (
    <div className="space-y-8">
      <div className="space-y-4">
        <BackLink />
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <h1 className="truncate text-3xl font-semibold tracking-tight">{lead.full_name || lead.email || 'Lead'}</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {[lead.email, lead.phone].filter(Boolean).join(' · ')}
              {lead.contacted_at && <span> · Contacted</span>}
            </p>
          </div>
          <div className="flex gap-2">
            {lead.phone && (
              <Button asChild variant="outline" className="gap-2">
                <a href={`tel:${lead.phone}`}>
                  <Phone className="h-4 w-4" /> Call
                </a>
              </Button>
            )}
            <Button variant="outline" className="gap-2" onClick={() => setCallOpen(true)}>
              <PhoneCall className="h-4 w-4" /> Log a call
            </Button>
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-6">
          <Panel title={`Write to ${name}`} action={<div className="w-44"><Segmented value={mode} options={[{ value: 'email', label: 'Email' }, { value: 'sms', label: 'Text' }] as const} onChange={setMode} /></div>}>
            {mode === 'email' ? (
              <div className="space-y-3">
                <input aria-label="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} className={CONTROL} />
                <textarea aria-label="Message" rows={9} value={body} onChange={(e) => setBody(e.target.value)} className={AREA} />
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 text-xs text-muted-foreground">
                    {offer && !offerInEmail && (
                      <button
                        type="button"
                        onClick={() => setBody((b) => (b.includes(SIGNOFF) ? b.replace(SIGNOFF, `${offerLine}${SIGNOFF}`) : b + offerLine))}
                        className="inline-flex items-center gap-1.5 rounded-full border border-foreground/15 px-3 py-1.5 font-medium text-foreground hover:border-primary/40"
                      >
                        <BadgePercent className="h-3.5 w-3.5" /> Add {offer.code}
                      </button>
                    )}
                    <span>Replies go to Bryan.</span>
                  </div>
                  <Button disabled={!!busy || !lead.email} onClick={() => void run('email', { action: 'email', leadId, subject, body }, `Email sent to ${lead.email}`)}>
                    {busy === 'email' && <Loader2 className="h-4 w-4 animate-spin" />}
                    Send email
                  </Button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <textarea aria-label="Text" rows={5} value={sms} onChange={(e) => setSms(e.target.value)} className={AREA} />
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 text-xs text-muted-foreground">
                    {offer && !offerInSms && (
                      <button
                        type="button"
                        onClick={() => setSms((t) => `${t} ${offer.label}: ${offer.link}`)}
                        className="inline-flex items-center gap-1.5 rounded-full border border-foreground/15 px-3 py-1.5 font-medium text-foreground hover:border-primary/40"
                      >
                        <BadgePercent className="h-3.5 w-3.5" /> Add {offer.code}
                      </button>
                    )}
                    {!lead.phone ? <span>No phone number.</span> : placeholderLine && <span>Waits for our real US number.</span>}
                  </div>
                  <Button disabled={!!busy || !lead.phone} onClick={() => void run('sms', { action: 'sms', leadId, text: sms }, `Text sent to ${lead.phone}`)}>
                    {busy === 'sms' && <Loader2 className="h-4 w-4 animate-spin" />}
                    Send text
                  </Button>
                </div>
              </div>
            )}
          </Panel>

          <Panel title="Activity">
            <LeadTimeline events={events ? [...events].reverse() : null} />
          </Panel>
        </div>

        <div className="space-y-6">
          <Panel title="Offer" icon={<BadgePercent className="h-4 w-4 text-primary" />}>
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
          </Panel>

          <Panel title="Details">
            <LeadFacts lead={lead} compact />
          </Panel>
        </div>
      </div>

      <LogCallDialog leadId={leadId} open={callOpen} onOpenChange={setCallOpen} onSaved={changed} />
    </div>
  );
}

function BackLink() {
  return (
    <Link href="/admin/rentals?view=leads" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
      <ArrowLeft className="h-4 w-4" /> Leads
    </Link>
  );
}
