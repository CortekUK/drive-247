'use client';

/**
 * The dialogs behind the Action buttons in Rental Companies → Subscriptions
 * (Ghulam, 23 Dec 2026). They used to live on the Cancel requests screen,
 * which was folded into Subscriptions as a filter the same day.
 *
 *   CancelDialog   cancels in Stripe and Drive247 together (admin-cancel-subscription)
 *   PauseDialog    pauses billing for any number of months (admin-pause-account)
 *   RequestDialog  shows what the company wrote when it asked to cancel, and
 *                  lets staff cancel or decline from there
 *   activateAccount  billing back on, pauses ended, suspension lifted
 *                  (admin-pause-account, action "resume")
 */

import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { confirmDialog } from '@/components/ui/confirm';
import { toast } from '@/components/ui/sonner';

/** What the dialogs need to know about one company's plan. */
export interface PlanInfo {
  tenantId: string;
  companyName: string;
  amountCents: number | null;
  currency: string | null;
  interval: string | null;
  periodEnd: string | null;
  owedCents: number;
}

export interface CancelRequest {
  id: string;
  tenant_id: string;
  status: 'pending' | 'approved' | 'rejected';
  note: string | null;
  admin_note: string | null;
  created_at: string;
  reviewed_at: string | null;
  requester_name: string | null;
  requester_email: string | null;
}

export const money = (cents: number, currency = 'usd') =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: currency.toUpperCase() }).format(cents / 100);
export const longDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

/** Reads a function's own error message rather than supabase-js's "non-2xx". */
export async function invokeError(error: any): Promise<string> {
  let msg = error?.message ?? String(error);
  try {
    const b = await error?.context?.json?.();
    if (b?.error) msg = b.error;
  } catch { /* keep */ }
  return msg;
}

/** Activate: asks first, then switches billing back on everywhere. True when done. */
export async function activateAccount(companyName: string, tenantId: string, suspended: boolean): Promise<boolean> {
  const ok = await confirmDialog({
    title: `Activate ${companyName}?`,
    description:
      `Billing switches back on in Stripe and in Drive247, and the pause ends in Pausing Accounts.` +
      (suspended ? ' The company is no longer suspended and can log in again.' : '') +
      ' If a bill was skipped during the pause, the days from today to the next bill are charged now, as when a pause ends by itself.',
    confirmLabel: 'Activate',
  });
  if (!ok) return false;
  const { data, error } = await supabase.functions.invoke('admin-pause-account', {
    body: { action: 'resume', tenantId },
  });
  if (error || data?.error) {
    toast.error(error ? await invokeError(error) : data.error);
    return false;
  }
  toast.success(`${companyName} is active again in Stripe and Drive247.`);
  return true;
}

export function CancelDialog({ plan, requestId, onClose, onDone }: {
  plan: PlanInfo | null;
  requestId?: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const [when, setWhen] = useState<'now' | 'period_end'>('now');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (plan) { setWhen('now'); setReason(''); } }, [plan]);

  const cur = plan?.currency ?? 'usd';
  const owed = plan?.owedCents ?? 0;

  const submit = async () => {
    if (!plan) return;
    setBusy(true);
    const { data, error } = await supabase.functions.invoke('admin-cancel-subscription', {
      body: { tenantId: plan.tenantId, when, requestId, reason },
    });
    setBusy(false);
    if (error || data?.error) {
      toast.error(error ? await invokeError(error) : data.error);
      return;
    }
    toast.success(
      when === 'now'
        ? `${plan.companyName} cancelled in Stripe and Drive247. Nothing more will be charged.`
        : `${plan.companyName} ends on ${data?.endsAt ? longDate(data.endsAt) : 'the end of the paid period'}. No further bill.`,
    );
    onDone();
  };

  const periodEnd = plan?.periodEnd ? longDate(plan.periodEnd) : null;
  return (
    <Dialog open={!!plan} onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Cancel {plan?.companyName}&rsquo;s subscription?</DialogTitle>
          <DialogDescription>
            {plan?.amountCents != null ? `${money(plan.amountCents, cur)} / ${plan.interval ?? 'month'}. ` : ''}
            This is done in Stripe and in Drive247 together, and the company gets an email confirming it.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2">
          {([
            { id: 'now', title: 'Cancel now', body: owed > 0
              ? `Ends today. The unpaid ${money(owed, cur)} is cancelled too, so nothing more is charged.`
              : 'Ends today. Nothing more is charged.' },
            { id: 'period_end', title: 'At the end of the paid period', body: periodEnd
              ? `They keep access until ${periodEnd}, then it ends. No further bill.`
              : 'They keep access until the period they paid for ends. No further bill.' },
          ] as const).map((o) => (
            <button
              key={o.id}
              type="button"
              onClick={() => setWhen(o.id)}
              className={cn(
                'block w-full rounded-lg border p-3 text-left transition-colors',
                when === o.id ? 'border-primary bg-primary/5' : 'hover:bg-muted',
              )}
            >
              <div className="text-sm font-medium">{o.title}</div>
              <div className="text-xs text-muted-foreground">{o.body}</div>
            </button>
          ))}
          {when === 'period_end' && owed > 0 && (
            <p className="text-xs text-destructive">
              They still owe {money(owed, cur)}, and Stripe keeps trying to collect it. Choose Cancel now to stop that.
            </p>
          )}
        </div>

        <Textarea placeholder="Note (optional): why, or how they asked" value={reason} onChange={(e) => setReason(e.target.value)} rows={2} />

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={busy}>Keep subscription</Button>
          <Button variant="destructive" onClick={() => void submit()} disabled={busy}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Cancel subscription'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Longest pause staff can book (admin-pause-account and the DB both cap it). */
const MAX_PAUSE_MONTHS = 24;
/** Quick picks; any other number is typed in. "Don't know yet" books the longest pause. */
const QUICK_MONTHS = [1, 2, 3, 6, 12];

const addMonthsUtc = (d: Date, months: number) => {
  const r = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months, 1));
  const last = new Date(Date.UTC(r.getUTCFullYear(), r.getUTCMonth() + 1, 0)).getUTCDate();
  r.setUTCDate(Math.min(d.getUTCDate(), last));
  return r;
};

/**
 * Pause / suspend: how long, then billing stops in Stripe and Drive247
 * together (admin-pause-account). It shows in Customer Management → Pausing
 * Accounts, and Activate on the Subscriptions row ends it early.
 */
export function PauseDialog({ plan, onClose, onDone }: { plan: PlanInfo | null; onClose: () => void; onDone: () => void }) {
  const [months, setMonths] = useState('1');
  const [openEnded, setOpenEnded] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (plan) { setMonths('1'); setOpenEnded(false); setNote(''); }
  }, [plan]);

  const n = openEnded ? MAX_PAUSE_MONTHS : Number(months);
  const valid = Number.isInteger(n) && n >= 1 && n <= MAX_PAUSE_MONTHS;
  const until = valid ? longDate(addMonthsUtc(new Date(), n).toISOString()) : null;

  const submit = async () => {
    if (!plan || !valid) return;
    setBusy(true);
    const { data, error } = await supabase.functions.invoke('admin-pause-account', {
      body: { tenantId: plan.tenantId, months: n, openEnded, note },
    });
    setBusy(false);
    if (error || data?.error) {
      toast.error(error ? await invokeError(error) : data.error);
      return;
    }
    toast.success(
      openEnded
        ? `${plan.companyName} paused in Stripe and Drive247. Press Activate when they come back.`
        : `${plan.companyName} paused in Stripe and Drive247 until ${data?.endsAt ? longDate(data.endsAt) : until}. Nothing is charged meanwhile.`,
    );
    onDone();
  };

  return (
    <Dialog open={!!plan} onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Pause {plan?.companyName}?</DialogTitle>
          <DialogDescription>
            Billing stops in Stripe and in Drive247 from today, and any unpaid bill is cancelled. Nothing is charged during the pause.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <div className="text-sm font-medium">For how long?</div>
          <div className="flex flex-wrap gap-2">
            {QUICK_MONTHS.map((m) => {
              const on = !openEnded && Number(months) === m;
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => { setOpenEnded(false); setMonths(String(m)); }}
                  className={cn(
                    'rounded-lg border px-3 py-2 text-sm transition-colors',
                    on ? 'border-primary bg-primary/5 text-primary' : 'hover:bg-muted',
                  )}
                >
                  {m} {m === 1 ? 'month' : 'months'}
                </button>
              );
            })}
          </div>
          <div className="flex items-center gap-2">
            <Input
              type="number"
              min={1}
              max={MAX_PAUSE_MONTHS}
              step={1}
              value={openEnded ? '' : months}
              onChange={(e) => { setOpenEnded(false); setMonths(e.target.value); }}
              placeholder="Months"
              className={cn('h-9 w-24', !openEnded && 'border-primary')}
            />
            <span className="text-sm text-muted-foreground">months (any number, 1 to {MAX_PAUSE_MONTHS})</span>
          </div>
          <button
            type="button"
            onClick={() => setOpenEnded(true)}
            className={cn(
              'block w-full rounded-lg border px-3 py-2 text-left text-sm transition-colors',
              openEnded ? 'border-primary bg-primary/5 text-primary' : 'hover:bg-muted',
            )}
          >
            Don&rsquo;t know yet
          </button>
          <p className={cn('text-xs', valid ? 'text-muted-foreground' : 'text-destructive')}>
            {!valid
              ? `Enter a whole number of months from 1 to ${MAX_PAUSE_MONTHS}.`
              : openEnded
                ? `Paused with no end date. Billing stays off until you press Activate (at the latest ${until}).`
                : `Billing turns back on by itself on ${until}. Press Activate to end it sooner.`}
          </p>
        </div>
        <Textarea placeholder="Note (optional): why, or how they asked" value={note} onChange={(e) => setNote(e.target.value)} rows={2} />
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={busy}>Close</Button>
          <Button onClick={() => void submit()} disabled={busy || !valid}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Pause account'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * The reason a company gave when it asked to cancel, in full. While the
 * request waits, it can be cancelled or declined from here.
 */
export function RequestDialog({ request, companyName, canCancel, onClose, onCancel, onDone }: {
  request: CancelRequest | null;
  companyName: string;
  /** False when the company has no running plan left to cancel. */
  canCancel: boolean;
  onClose: () => void;
  onCancel: () => void;
  onDone: () => void;
}) {
  const [busy, setBusy] = useState(false);

  const decline = async () => {
    if (!request) return;
    const ok = await confirmDialog({
      title: `Decline ${companyName}'s request?`,
      description: 'The request is closed and their subscription keeps running as it is.',
      confirmLabel: 'Decline',
    });
    if (!ok) return;
    setBusy(true);
    const { error } = await supabase.functions.invoke('approve-cancellation-request', {
      body: { requestId: request.id, decision: 'reject' },
    });
    setBusy(false);
    if (error) {
      toast.error(await invokeError(error));
      return;
    }
    toast.success(`${companyName}'s request declined. Nothing changed on their subscription.`);
    onDone();
  };

  const pending = request?.status === 'pending';
  const who = request?.requester_name ?? request?.requester_email;
  return (
    <Dialog open={!!request} onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{companyName}&rsquo;s cancel request</DialogTitle>
          <DialogDescription>
            {request ? `Asked on ${longDate(request.created_at)}${who ? ` by ${who}` : ''}.` : ''}
            {request && !pending
              ? ` ${request.status === 'approved' ? 'Cancelled' : 'Declined'}${request.reviewed_at ? ` on ${longDate(request.reviewed_at)}` : ''}.`
              : ''}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <div className="mb-1 text-xs font-medium text-muted-foreground">Their reason</div>
            <p className="whitespace-pre-wrap rounded-lg border bg-muted/40 p-3 text-sm">
              {request?.note?.trim() || 'They did not give a reason.'}
            </p>
          </div>
          {request?.admin_note && (
            <div>
              <div className="mb-1 text-xs font-medium text-muted-foreground">Our note</div>
              <p className="whitespace-pre-wrap text-sm">{request.admin_note}</p>
            </div>
          )}
        </div>
        <DialogFooter>
          {pending ? (
            <>
              <Button variant="outline" onClick={() => void decline()} disabled={busy}>
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : canCancel ? 'Decline' : 'Close request'}
              </Button>
              {canCancel && (
                <Button variant="destructive" onClick={onCancel} disabled={busy}>Cancel subscription</Button>
              )}
            </>
          ) : (
            <Button variant="outline" onClick={onClose}>Close</Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
