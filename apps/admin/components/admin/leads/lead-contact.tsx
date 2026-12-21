'use client';

/**
 * Leads part 2 (Ghulam, 22 Dec 2026): Bryan reaching a lead himself.
 *
 * LeadContactDialog: Email, Text, Call and Offer tabs over the lead's history.
 * Everything goes through the lead-contact edge function, is written to the
 * lead log, and the first email, text or call moves the lead to Contacted.
 * An offer is a one-time promo code made for this lead (10% off the first 3
 * months, first month free, or first 2 months free), good for 30 days; its
 * link (drive-247.com/r/CODE) carries it into the signup.
 *
 * Calls through our US number, recorded and transcribed, come with the real
 * number; until then Bryan calls from his phone and saves how it went here.
 *
 * AddLeadDialog: a lead Bryan met somewhere else, added by hand. Their source
 * is "Added by hand" and they never get the automatic messages.
 */

import { useEffect, useState } from 'react';
import { AlertTriangle, Copy, Gift, Loader2, Mail, MessageSquare, Phone, Trash2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toast } from '@/components/ui/sonner';
import { EMAIL_RE, EmailPreview, LeadTimeline, SmsPreview, useLeadEvents } from './lead-dialogs';
import type { LeadRow } from './lead-model';

const OFFERS = [
  { key: 'percent10', label: '10% off the first 3 months', given: '10% off your first 3 months' },
  { key: 'free1', label: 'First month free', given: 'Your first month free' },
  { key: 'free2', label: 'First 2 months free', given: 'Your first 2 months free' },
];

const OUTCOMES = [
  { key: 'talked', label: 'Talked' },
  { key: 'voicemail', label: 'Left a voicemail' },
  { key: 'no_answer', label: 'No answer' },
  { key: 'wrong_number', label: 'Wrong number' },
];

function first(name: string | null) {
  const f = (name ?? '').trim().split(/\s+/)[0] ?? '';
  return f ? f.charAt(0).toUpperCase() + f.slice(1) : 'there';
}

async function call<T = Record<string, unknown>>(body: Record<string, unknown>): Promise<{ ok: boolean; data: T & { error?: string } }> {
  const { data, error } = await supabase.functions.invoke('lead-contact', { body });
  if (error) {
    // A 4xx/5xx still carries our { error } body.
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

export function LeadContactDialog({
  lead,
  onOpenChange,
  onChanged,
}: {
  lead: LeadRow | null;
  onOpenChange: (open: boolean) => void;
  onChanged: () => void;
}) {
  const [reload, setReload] = useState(0);
  const events = useLeadEvents(lead, reload);
  const [busy, setBusy] = useState(false);
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [sms, setSms] = useState('');
  const [outcome, setOutcome] = useState('talked');
  const [notes, setNotes] = useState('');
  const [offer, setOffer] = useState<{ code: string; label: string; link: string } | null>(null);
  const [lineNumber, setLineNumber] = useState('');

  useEffect(() => {
    if (!lead) return;
    const name = first(lead.full_name);
    setSubject('Finishing your Drive247 setup');
    setBody(`Hi ${name},\n\nI'm Bryan from Drive247. I saw you started setting up your account. Is there anything I can help with? I can set it up with you on a quick call.\n\nThanks,\nBryan`);
    setSms(`Hi ${name}, it's Bryan from Drive247. I saw you started setting up your account. Can I help you finish it?`);
    setOutcome('talked');
    setNotes('');
    setOffer(lead.offer_code ? { code: lead.offer_code, label: lead.offer_label ?? '', link: `https://www.drive-247.com/r/${lead.offer_code}` } : null);
    void supabase
      .from('lead_outreach_settings')
      .select('lead_line_number')
      .eq('id', true)
      .maybeSingle()
      .then(({ data }) => setLineNumber((data as { lead_line_number?: string } | null)?.lead_line_number ?? ''));
  }, [lead]);

  if (!lead) return null;
  const placeholderLine = /^\+?1?555/.test(lineNumber.replace(/[^\d+]/g, ''));

  const done = (msg: string) => {
    toast.success(msg);
    setReload((n) => n + 1);
    onChanged();
  };

  const sendEmail = async () => {
    setBusy(true);
    const r = await call({ action: 'email', leadId: lead.lead_id, subject, body });
    setBusy(false);
    if (!r.ok) return toast.error(r.data.error ?? 'The email did not send');
    done(`Email sent to ${lead.email}`);
  };
  const sendSms = async () => {
    setBusy(true);
    const r = await call({ action: 'sms', leadId: lead.lead_id, text: sms });
    setBusy(false);
    if (!r.ok) return toast.error(r.data.error ?? 'The text did not send');
    done(`Text sent to ${lead.phone}`);
  };
  const saveCall = async () => {
    setBusy(true);
    const r = await call({ action: 'call', leadId: lead.lead_id, outcome, notes });
    setBusy(false);
    if (!r.ok) return toast.error(r.data.error ?? 'Could not save the call');
    setNotes('');
    done('Call saved');
  };
  const makeOffer = async (key: string) => {
    setBusy(true);
    const r = await call<{ code: string; label: string; link: string }>({ action: 'offer', leadId: lead.lead_id, offer: key });
    setBusy(false);
    if (!r.ok) return toast.error(r.data.error ?? 'Could not make the code');
    setOffer({ code: r.data.code, label: r.data.label, link: r.data.link });
    done(offer ? `Offer changed. ${offer.code} no longer works; the new code is ${r.data.code}` : `Code ${r.data.code} made`);
  };
  const removeOffer = async () => {
    if (!offer || !window.confirm(`Remove ${offer.code}? The code and its link stop working.`)) return;
    setBusy(true);
    const r = await call({ action: 'remove_offer', leadId: lead.lead_id });
    setBusy(false);
    if (!r.ok) return toast.error(r.data.error ?? 'Could not remove the offer');
    setOffer(null);
    done(`${offer.code} removed`);
  };
  const offerLine = offer ? `\n\nHere's ${offer.label.charAt(0).toLowerCase() + offer.label.slice(1)}, just for you: ${offer.link} (code ${offer.code}).` : '';

  return (
    <Dialog open={!!lead} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Contact {lead.full_name || lead.email}</DialogTitle>
          <DialogDescription>
            {[lead.email, lead.phone].filter(Boolean).join(' · ')}
            {lead.contacted_at ? '' : '. Your first email, text or call moves them to Contacted.'}
          </DialogDescription>
        </DialogHeader>

        <Tabs defaultValue="email">
          <TabsList>
            <TabsTrigger value="email" className="gap-1.5" disabled={!lead.email}><Mail className="h-4 w-4" /> Email</TabsTrigger>
            <TabsTrigger value="sms" className="gap-1.5" disabled={!lead.phone}><MessageSquare className="h-4 w-4" /> Text</TabsTrigger>
            <TabsTrigger value="call" className="gap-1.5"><Phone className="h-4 w-4" /> Call</TabsTrigger>
            <TabsTrigger value="offer" className="gap-1.5"><Gift className="h-4 w-4" /> Offer</TabsTrigger>
          </TabsList>

          <TabsContent value="email" className="mt-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <Label htmlFor="c-subject">Subject</Label>
                  <Input id="c-subject" maxLength={200} value={subject} onChange={(e) => setSubject(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="c-body">Message</Label>
                  <Textarea id="c-body" rows={10} maxLength={5000} value={body} onChange={(e) => setBody(e.target.value)} />
                </div>
                {offer && !body.includes(offer.link) && (
                  <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => setBody((b) => (b.includes('\n\nThanks,') ? b.replace('\n\nThanks,', `${offerLine}\n\nThanks,`) : b + offerLine))}>
                    <Gift className="h-3.5 w-3.5" /> Add the {offer.code} offer
                  </Button>
                )}
                <p className="text-xs text-muted-foreground">From support@drive-247.com. Their reply goes to Bryan&rsquo;s inbox.</p>
              </div>
              <div className="space-y-1.5">
                <Label>Preview</Label>
                <EmailPreview subject={subject} body={body} />
              </div>
            </div>
            <div className="mt-3 flex justify-end">
              <Button onClick={() => void sendEmail()} disabled={busy || !subject.trim() || !body.trim()}>
                {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Send email
              </Button>
            </div>
          </TabsContent>

          <TabsContent value="sms" className="mt-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Textarea rows={5} maxLength={640} value={sms} onChange={(e) => setSms(e.target.value)} />
                {offer && !sms.includes(offer.link) && (
                  <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => setSms((t) => `${t} ${offer.label}: ${offer.link}`)}>
                    <Gift className="h-3.5 w-3.5" /> Add the {offer.code} offer
                  </Button>
                )}
                {placeholderLine && (
                  <p className="flex items-center gap-1.5 text-xs text-warning">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" /> Texts go out once our real US number is set in Automatic messages.
                  </p>
                )}
              </div>
              <SmsPreview text={sms} from={lineNumber} />
            </div>
            <div className="mt-3 flex justify-end">
              <Button onClick={() => void sendSms()} disabled={busy || !sms.trim()}>
                {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Send text
              </Button>
            </div>
          </TabsContent>

          <TabsContent value="call" className="mt-4 space-y-3">
            {lead.phone ? (
              <a href={`tel:${lead.phone.replace(/[^\d+]/g, '')}`} className="inline-flex items-center gap-2 rounded-md border px-3 py-2 text-sm font-medium hover:bg-muted">
                <Phone className="h-4 w-4" /> Call {lead.phone}
              </a>
            ) : (
              <p className="text-sm text-muted-foreground">No phone number for this lead.</p>
            )}
            <p className="text-xs text-muted-foreground">
              Calls from our US number, recorded with a transcript and notes, come once the number is set up. For now, save how the call went.
            </p>
            <div className="grid gap-3 sm:grid-cols-[200px_1fr]">
              <div className="space-y-1.5">
                <Label>How it went</Label>
                <Select value={outcome} onValueChange={setOutcome}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {OUTCOMES.map((o) => <SelectItem key={o.key} value={o.key}>{o.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="c-notes">Notes</Label>
                <Textarea id="c-notes" rows={3} maxLength={4000} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="What they said, what to do next" />
              </div>
            </div>
            <div className="flex justify-end">
              <Button onClick={() => void saveCall()} disabled={busy}>
                {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Save call
              </Button>
            </div>
          </TabsContent>

          <TabsContent value="offer" className="mt-4 space-y-3">
            {offer ? (
              <div className="space-y-2 rounded-md border p-3">
                <div className="text-sm">
                  <span className="font-mono font-semibold">{offer.code}</span> · {offer.label}
                </div>
                <div className="flex items-center gap-2">
                  <Input readOnly value={offer.link} className="font-mono text-xs" />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="gap-1.5"
                    onClick={() => void navigator.clipboard.writeText(offer.link).then(() => toast.success('Link copied'))}
                  >
                    <Copy className="h-3.5 w-3.5" /> Copy
                  </Button>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs text-muted-foreground">One use, good for 30 days. Add it to an email or text from those tabs.</p>
                  <Button type="button" variant="ghost" size="sm" className="gap-1.5 text-destructive hover:text-destructive" disabled={busy} onClick={() => void removeOffer()}>
                    <Trash2 className="h-3.5 w-3.5" /> Remove offer
                  </Button>
                </div>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">Make a code just for this lead. It works once, for 30 days.</p>
            )}
            {offer && <p className="pt-1 text-xs text-muted-foreground">Change it to another offer. {offer.code} stops working and the lead gets a new code.</p>}
            <div className="flex flex-wrap gap-2">
              {OFFERS.map((o) => (
                <Button key={o.key} type="button" variant="outline" disabled={busy || o.given === offer?.label} onClick={() => void makeOffer(o.key)}>
                  {o.label}
                </Button>
              ))}
            </div>
          </TabsContent>
        </Tabs>

        <div className="border-t pt-4">
          <h3 className="mb-2 text-sm font-medium">History</h3>
          <LeadTimeline events={events ? [...events].reverse() : null} />
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function AddLeadDialog({ open, onOpenChange, onAdded }: { open: boolean; onOpenChange: (o: boolean) => void; onAdded: () => void }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setName('');
      setEmail('');
      setPhone('');
      setNote('');
    }
  }, [open]);

  const add = async () => {
    if (!name.trim()) return toast.error('Type their name');
    if (!EMAIL_RE.test(email.trim())) return toast.error('Type a valid email');
    setBusy(true);
    const r = await call({ action: 'add', fullName: name, email, phone, note });
    setBusy(false);
    if (!r.ok) return toast.error(r.data.error ?? 'Could not add the lead');
    toast.success(`${name.trim()} added`);
    onAdded();
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add a lead</DialogTitle>
          <DialogDescription>Someone you met or who called us. They never get the automatic messages.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5"><Label htmlFor="a-name">Name</Label><Input id="a-name" value={name} onChange={(e) => setName(e.target.value)} /></div>
          <div className="space-y-1.5"><Label htmlFor="a-email">Email</Label><Input id="a-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
          <div className="space-y-1.5"><Label htmlFor="a-phone">Phone (optional)</Label><Input id="a-phone" value={phone} onChange={(e) => setPhone(e.target.value)} /></div>
          <div className="space-y-1.5"><Label htmlFor="a-note">Note (optional)</Label><Textarea id="a-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} /></div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={() => void add()} disabled={busy}>{busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Add lead</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
