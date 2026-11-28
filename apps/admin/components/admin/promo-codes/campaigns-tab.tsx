'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Loader2, Pencil, Plus, Square, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/sonner';
import { promoApi, type Campaign, type PromoCode } from './api';

/**
 * feat-002 · Promo codes → Campaigns. An offer for everyone for a few days
 * (Black Friday was the first). While it runs it shows a banner on the landing
 * page and the card step and applies its code to every new signup by itself.
 *
 * One at a time: overlapping dates are refused. Saving a scheduled campaign
 * moves its code's expiry to the campaign's end, so the two always end at the
 * same moment. Stopping early ends the code at once too.
 *
 * Times are entered and shown in the browser's own time zone, which is named
 * next to every time.
 */
const ZONE = typeof Intl !== 'undefined' ? Intl.DateTimeFormat().resolvedOptions().timeZone : 'UTC';

const STATE_LABEL: Record<Campaign['state'], { label: string; variant: 'success' | 'secondary' | 'warning' | 'outline' }> = {
  running: { label: 'Running', variant: 'success' },
  scheduled: { label: 'Scheduled', variant: 'warning' },
  draft: { label: 'Draft', variant: 'secondary' },
  ended: { label: 'Ended', variant: 'outline' },
};

function fmt(iso: string): string {
  return new Date(iso).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' });
}

/** ISO -> the value a datetime-local input wants, in the browser's zone. */
function toLocalInput(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function CampaignsTab({ canEdit }: { canEdit: boolean }) {
  const [offers, setOffers] = useState<Campaign[] | null>(null);
  const [codes, setCodes] = useState<PromoCode[]>([]);
  const [editing, setEditing] = useState<Campaign | 'new' | null>(null);
  const [stopping, setStopping] = useState<Campaign | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [o, c] = await Promise.all([
        promoApi<{ offers: Campaign[] }>('list_site_offers'),
        promoApi<{ codes: PromoCode[] }>('list', { kind: 'campaign', status: 'active' }),
      ]);
      setOffers(o.offers ?? []);
      setCodes(c.codes ?? []);
    } catch (e) {
      toast.error((e as Error).message);
      setOffers([]);
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const remove = async (o: Campaign) => {
    setBusy(true);
    try {
      await promoApi('delete_site_offer', { id: o.id });
      toast.success(`${o.name} deleted`);
      await load();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const stop = async () => {
    if (!stopping) return;
    setBusy(true);
    try {
      await promoApi('stop_site_offer', { id: stopping.id });
      toast.success(`${stopping.name} stopped. The banner goes within a minute.`);
      setStopping(null);
      await load();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-medium">Campaigns</h2>
          <p className="max-w-2xl text-sm text-muted-foreground">
            An offer for everyone for a few days. While it runs, a banner shows on the landing page and the card step, and
            every new signup gets its code without typing. One campaign at a time. Times are in {ZONE}.
          </p>
        </div>
        {canEdit && (
          <Button size="sm" className="gap-1.5" onClick={() => setEditing('new')}>
            <Plus className="h-4 w-4" /> New campaign
          </Button>
        )}
      </div>

      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Campaign</TableHead>
                  <TableHead>Code</TableHead>
                  <TableHead>Runs</TableHead>
                  <TableHead>Signups</TableHead>
                  <TableHead>Status</TableHead>
                  {canEdit && <TableHead className="text-right">Actions</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {offers === null ? (
                  <TableRow><TableCell colSpan={6} className="py-10 text-center"><Loader2 className="mx-auto h-5 w-5 animate-spin text-muted-foreground" /></TableCell></TableRow>
                ) : offers.length === 0 ? (
                  <TableRow><TableCell colSpan={6} className="py-10 text-center text-sm text-muted-foreground">No campaigns yet.</TableCell></TableRow>
                ) : offers.map(o => (
                  <TableRow key={o.id}>
                    <TableCell className="min-w-[200px]">
                      <p className="font-medium">{o.name}</p>
                      <p className="text-xs text-muted-foreground">{o.banner_text}</p>
                    </TableCell>
                    <TableCell className="font-mono text-sm">{o.promo_code}</TableCell>
                    <TableCell className="whitespace-nowrap text-sm">
                      {fmt(o.starts_at)} to {fmt(o.ends_at)}
                      {o.status === 'stopped' && o.stopped_at && <p className="text-xs text-muted-foreground">Stopped {fmt(o.stopped_at)}</p>}
                    </TableCell>
                    <TableCell className="text-sm">{o.signups}</TableCell>
                    <TableCell><Badge variant={STATE_LABEL[o.state].variant}>{STATE_LABEL[o.state].label}</Badge></TableCell>
                    {canEdit && (
                      <TableCell className="text-right whitespace-nowrap">
                        {o.status !== 'stopped' && o.state !== 'ended' && (
                          <Button variant="ghost" size="sm" aria-label={`Edit ${o.name}`} onClick={() => setEditing(o)}><Pencil className="h-4 w-4" /></Button>
                        )}
                        {(o.state === 'running' || o.state === 'scheduled') && (
                          <Button variant="ghost" size="sm" aria-label={`Stop ${o.name}`} onClick={() => setStopping(o)}><Square className="h-4 w-4" /></Button>
                        )}
                        {o.status === 'draft' && (
                          <Button variant="ghost" size="sm" aria-label={`Delete ${o.name}`} disabled={busy} onClick={() => void remove(o)}><Trash2 className="h-4 w-4" /></Button>
                        )}
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {editing && (
        <CampaignDialog
          campaign={editing === 'new' ? null : editing}
          codes={codes}
          onClose={() => setEditing(null)}
          onSaved={async () => { setEditing(null); await load(); }}
        />
      )}

      {stopping && (
        <Dialog open onOpenChange={o => { if (!o) setStopping(null); }}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>Stop {stopping.name} now?</DialogTitle>
              <DialogDescription>
                The banner goes within a minute, on open pages too, and {stopping.promo_code} stops working at the same moment.
                Companies that already signed up keep their discount. This cannot be undone.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" onClick={() => setStopping(null)} disabled={busy}>Keep it running</Button>
              <Button variant="destructive" onClick={() => void stop()} disabled={busy}>
                {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Stop campaign
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

function CampaignDialog({ campaign, codes, onClose, onSaved }: {
  campaign: Campaign | null;
  codes: PromoCode[];
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [name, setName] = useState(campaign?.name ?? '');
  const [promoCode, setPromoCode] = useState(campaign?.promo_code ?? '');
  const [startsAt, setStartsAt] = useState(toLocalInput(campaign?.starts_at));
  const [endsAt, setEndsAt] = useState(toLocalInput(campaign?.ends_at));
  const [bannerText, setBannerText] = useState(campaign?.banner_text ?? '');
  const [headline, setHeadline] = useState(campaign?.headline ?? '');
  const [finePrint, setFinePrint] = useState(campaign?.fine_print ?? '');
  const [leaveCode, setLeaveCode] = useState(campaign?.leave_offer_code ?? '');
  const [saving, setSaving] = useState<null | 'draft' | 'scheduled'>(null);

  const chosen = useMemo(() => codes.find(c => c.code === promoCode) ?? null, [codes, promoCode]);
  const problem =
    !name.trim() ? 'Give the campaign a name.'
      : !promoCode ? 'Pick the campaign’s promo code.'
        : !startsAt || !endsAt ? 'Set the start and the end.'
          : new Date(endsAt) <= new Date(startsAt) ? 'The end must be after the start.'
            : !bannerText.trim() || !headline.trim() || !finePrint.trim() ? 'Write the banner line, the headline and the small print.'
              : null;

  const save = async (status: 'draft' | 'scheduled') => {
    if (problem) { toast.error(problem); return; }
    setSaving(status);
    try {
      await promoApi('save_site_offer', {
        offer: {
          id: campaign?.id,
          name, promoCode, bannerText, headline, finePrint,
          leaveOfferCode: leaveCode || null,
          startsAt: new Date(startsAt).toISOString(),
          endsAt: new Date(endsAt).toISOString(),
          status,
        },
      });
      toast.success(status === 'scheduled' ? `${name} scheduled` : `${name} saved as a draft`);
      await onSaved();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSaving(null);
    }
  };

  return (
    <Dialog open onOpenChange={o => { if (!o) onClose(); }}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{campaign ? `Edit ${campaign.name}` : 'New campaign'}</DialogTitle>
          <DialogDescription>
            Saving a scheduled campaign sets the code to expire when the campaign ends.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-1">
          <div className="space-y-1.5">
            <Label htmlFor="cmp-name">Name (for the team)</Label>
            <Input id="cmp-name" placeholder="Black Friday 2026" value={name} onChange={e => setName(e.target.value)} maxLength={120} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cmp-code">Promo code</Label>
            <select id="cmp-code" className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
              value={promoCode} onChange={e => setPromoCode(e.target.value)}>
              <option value="">Pick a code from the Codes tab</option>
              {codes.map(c => <option key={c.id} value={c.code}>{c.code} · {c.discountText} {c.durationText}</option>)}
            </select>
            {chosen && (
              <p className="text-xs text-muted-foreground">
                Every new signup gets {chosen.discountText} {chosen.durationText}.
                {chosen.max_redemptions ? ` Limited to ${chosen.max_redemptions} uses.` : ''}
              </p>
            )}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="cmp-start">Starts ({ZONE})</Label>
              <Input id="cmp-start" type="datetime-local" value={startsAt} onChange={e => setStartsAt(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cmp-end">Ends ({ZONE})</Label>
              <Input id="cmp-end" type="datetime-local" value={endsAt} onChange={e => setEndsAt(e.target.value)} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cmp-banner">Banner line</Label>
            <Input id="cmp-banner" maxLength={160} placeholder="Black Friday: 30% off your first 3 months. Ends Monday 30 Nov." value={bannerText} onChange={e => setBannerText(e.target.value)} />
            <p className="text-xs text-muted-foreground">Across the top of the landing page. Keep it to one line on a phone.</p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cmp-headline">Headline on the card step</Label>
            <Input id="cmp-headline" maxLength={120} placeholder="Black Friday: 30% off your first 3 months" value={headline} onChange={e => setHeadline(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cmp-fine">Small print</Label>
            <Textarea id="cmp-fine" rows={3} maxLength={400} value={finePrint} onChange={e => setFinePrint(e.target.value)}
              placeholder="30% off your first 3 monthly payments after the 14-day free trial. New accounts only." />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cmp-leave">Leave offer code while it runs (optional)</Label>
            <select id="cmp-leave" className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
              value={leaveCode} onChange={e => setLeaveCode(e.target.value)}>
              <option value="">The usual leave offer (Settings)</option>
              {codes.map(c => <option key={c.id} value={c.code}>{c.code} · {c.discountText}</option>)}
            </select>
          </div>
        </div>
        <DialogFooter className="gap-2 sm:gap-0">
          <Button variant="outline" onClick={onClose} disabled={saving !== null}>Cancel</Button>
          <Button variant="outline" onClick={() => void save('draft')} disabled={saving !== null}>
            {saving === 'draft' && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Save as draft
          </Button>
          <Button onClick={() => void save('scheduled')} disabled={saving !== null}>
            {saving === 'scheduled' && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Schedule
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
