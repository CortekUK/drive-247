'use client';

/**
 * What is left before pickup, on the rental's own page (feat-025):
 * ID, then protection, then the agreement (and a card, when it was paid
 * with Klarna), one at a time, with asking to
 * cancel and messaging the company beside them.
 *
 * Where each step has got to is the server's answer (`simple-booking` status),
 * never worked out here: the order is a rule, and the agreement has to name a
 * checked driver.
 */

import * as DialogPrimitive from '@radix-ui/react-dialog';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Loader2, MessageCircle } from 'lucide-react-nw';

import type { InsuranceUploadHandle } from '@nw/components/booking/use-insurance-upload';
import { Skeleton } from '@nw/components/ui/skeleton';
import { useTenant } from '@nw/contexts/TenantContext';
import { useCashCompany } from '@nw/hooks/use-cash-company';
import { useCustomer } from '@nw/hooks/use-customer';
import { fetchRentalSignLink } from '@nw/hooks/use-customer-agreements-list';
import type { CustomerRentalDetail } from '@nw/hooks/use-customer-rental';
import { useBookingDocumentsSession } from '@nw/hooks/use-booking-documents';
import { cn } from '@nw/lib/utils';
import { supabase } from '@nw/integrations/supabase/client';
import { PvDialogContent } from '@nw/portal-v2/dialog';
import {
  fetchBookingSteps,
  nextStep,
  requestCancellation,
  startIdCheck,
  type BookingSteps,
} from '@nw/site-v2/book-simple/api';
import { STEP_NAMES, StepMark, stateWords } from '@nw/site-v2/book-simple/step-marks';
import { InsuranceUpload } from '@nw/site-v2/booking/insurance-upload';
import { V2_BUTTON_DESTRUCTIVE, V2_BUTTON_OUTLINE, V2_BUTTON_PRIMARY } from '@portal-v2-shared/button-styles';
import { Card, CardHeader, CardTitle } from '@portal-v2-shared/card';

import { CardManagerDialog } from '../../payments/_components/cards';
import { CoverForm } from './cover-form';
import { ExtrasCard } from './extras-card';

const PRIMARY = cn(V2_BUTTON_PRIMARY, 'h-10 w-full cursor-pointer px-5 sm:w-auto');
const OUTLINE = cn(V2_BUTTON_OUTLINE, 'h-10 w-full cursor-pointer px-5 sm:w-auto');

export function BookingStepsCard({ rental }: { rental: CustomerRentalDetail }) {
  const { tenant } = useTenant();
  const queryClient = useQueryClient();
  const cash = useCashCompany() === true;
  const key = ['booking-steps', rental.id];
  const query = useQuery({
    queryKey: key,
    queryFn: () => fetchBookingSteps(tenant!.id, rental.id),
    enabled: !!tenant?.id,
    // The ID check finishes in another tab, and the company answers on its own time.
    refetchInterval: 15_000,
    refetchOnWindowFocus: true,
  });
  // The status is checked every 15 seconds. When it changes (staff cancelled,
  // extras paid or removed, a step done), the rest of the page is read again
  // too: the price, what is paid and the rental itself.
  const seen = useRef<string | null>(null);
  useEffect(() => {
    if (!query.data) return;
    const now = JSON.stringify(query.data);
    if (seen.current !== null && seen.current !== now) {
      for (const k of ['customer-rental', 'customer-rentals', 'customer-invoices', 'customer-payment-history', 'customer-ledger', 'nw-after-rental-charges', 'nw-rental-charged-cents']) {
        void queryClient.invalidateQueries({ queryKey: [k] });
      }
    }
    seen.current = now;
  }, [query.data, queryClient]);
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: key });
    void queryClient.invalidateQueries({ queryKey: ['customer-rental'] });
  };

  if (query.isPending) return <Skeleton className="h-64 w-full rounded-3xl" aria-label="Loading what is left to do" />;
  if (query.data && !query.data.ok && query.data.code !== 'not_found') {
    return (
      <Card className="flex-row flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
        <p role="alert" className="text-[14px] text-pv-fg">We could not load what is left to do for this booking.</p>
        <button type="button" onClick={() => void query.refetch()} disabled={query.isFetching} className={OUTLINE}>Try again</button>
      </Card>
    );
  }
  const status = query.data?.ok ? query.data : null;
  // A company that takes cash for now is paid at pickup: once it has accepted, the steps are due (feat-030 spec 06).
  if (!status || status.cancelled || !(status.paid || (cash && status.approved))) return null;

  const next = nextStep(status.steps);
  const allDone = status.steps.every((step) => step.state === 'done');
  const name = rental.vehicle?.displayName ?? 'car';

  const title = next
    ? 'Finish your booking'
    : allDone && status.approved
      ? "You're all set"
      : 'All done. The company is checking your details.';
  const note = next
    ? `Do these before you pick up the ${name}.`
    : allDone && status.approved
      ? `Come and pick up your ${name} on the day. Bring your driver’s license.`
      : 'There is nothing else for you to do right now. We will email you when it is confirmed.';

  return (
    <>
    <Card className="gap-0 py-0">
      <CardHeader className="border-b border-pv-border py-4">
        <CardTitle>{title}</CardTitle>
        <p className="text-[14px] text-pv-muted-fg">{note}</p>
      </CardHeader>
      <ol>
        {status.steps.map((step, index) => (
          <li key={step.key} className="border-b border-pv-border px-4 py-4 last:border-0 sm:px-6">
            <div className="flex items-center gap-3.5">
              <StepMark state={step.state} number={index + 1} active={step.key === next} />
              <p className={cn('text-[15px] font-medium', step.state === 'locked' ? 'text-pv-muted-fg' : 'text-pv-fg')}>{STEP_NAMES[step.key]}</p>
              <span className="ml-auto text-[13px] text-pv-muted-fg">{stateWords(step.key, step.state, status.coverPaid)}</span>
            </div>
            {/* A card waits for nothing: it can be added before the other steps. */}
            {step.key === next || (step.key === 'card' && step.state === 'todo') ? (
              <div className="mt-3.5 sm:pl-[42px]">
                {step.key === 'id' ? (
                  <IdStep tenantId={tenant!.id} rentalId={rental.id} failed={step.state === 'failed'} onStarted={refresh} />
                ) : step.key === 'protection' ? (
                  <ProtectionStep status={status} rental={rental} failed={step.state === 'failed'} onSent={refresh} />
                ) : step.key === 'card' ? (
                  <CardStep onClosed={refresh} />
                ) : (
                  <AgreementStep status={status} rental={rental} />
                )}
              </div>
            ) : null}
          </li>
        ))}
      </ol>
      <div className="flex flex-col gap-2 border-t border-pv-border px-4 py-4 sm:flex-row sm:px-6">
        <Link href="/portal/messages" className={OUTLINE}>
          <MessageCircle aria-hidden className="size-4" />
          Message the company
        </Link>
        {status.canCancel && !status.cancelRequested ? <CancelRequest tenantId={tenant!.id} rentalId={rental.id} onSent={refresh} /> : null}
      </div>
    </Card>
    {/* Extras are paid by card on the spot, so only on a booking paid that way. */}
    {!cash && (status.hasExtras || status.extras.owed > 0) ? (
      <ExtrasCard tenantId={tenant!.id} rental={rental} owing={status.extras} canAdd={status.canCancel} onChanged={refresh} />
    ) : null}
    </>
  );
}

function Problem({ children }: { children: React.ReactNode }) {
  return <p role="alert" className="mt-2.5 text-[13.5px] text-pv-danger">{children}</p>;
}

/* ───────────────────────────────── 1. ID ───────────────────────────────── */

function IdStep({ tenantId, rentalId, failed, onStarted }: { tenantId: string; rentalId: string; failed: boolean; onStarted: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const start = async () => {
    // Opened during the press itself, or the browser blocks it as a pop-up.
    const tab = window.open('', '_blank');
    setBusy(true);
    setError(null);
    const result = await startIdCheck(tenantId, rentalId);
    setBusy(false);
    if (!result.ok) {
      tab?.close();
      setError(result.message);
      return;
    }
    if (tab) tab.location.href = result.link;
    else window.location.assign(result.link);
    onStarted();
  };

  return (
    <>
      <p className="mb-3 text-[14px] leading-relaxed text-pv-muted-fg">
        {failed ? "We couldn't confirm your ID last time. Please try again with good light. " : ''}
        Have your driver’s license ready. You will take a photo of it and one of yourself. It takes about two minutes.
      </p>
      <button type="button" onClick={() => void start()} disabled={busy} className={PRIMARY}>
        {busy ? <Loader2 aria-hidden className="size-4 animate-spin motion-reduce:animate-none" /> : null}
        Verify your ID
      </button>
      {error ? <Problem>{error}</Problem> : null}
    </>
  );
}

/* ───────────────────────────── 2. protection ───────────────────────────── */

function ProtectionStep({ status, rental, failed, onSent }: { status: BookingSteps; rental: CustomerRentalDetail; failed: boolean; onSent: () => void }) {
  const { tenant } = useTenant();
  // Cover is bought by card here, and a company on cash has no card page.
  const cash = useCashCompany() === true;
  const [own, setOwn] = useState<boolean | null>(failed ? true : null);
  return (
    <>
      {failed ? <p className="mb-2 text-[14px] text-pv-muted-fg">The company could not accept the document you sent. Please send another one.</p> : null}
      <p className="mb-3 text-[14px] text-pv-fg">Do you have your own car insurance?</p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <button type="button" aria-pressed={own === true} onClick={() => setOwn(true)} className={cn(OUTLINE, own === true && 'border-pv-primary text-pv-primary')}>
          Yes, I have my own
        </button>
        <button type="button" aria-pressed={own === false} onClick={() => setOwn(false)} className={cn(OUTLINE, own === false && 'border-pv-primary text-pv-primary')}>
          No, I need cover
        </button>
      </div>
      {own === true ? (
        status.documentsToken ? (
          <OwnInsurance token={status.documentsToken} onSent={onSent} />
        ) : (
          <Problem>We could not open the upload here. Please message the company.</Problem>
        )
      ) : own === false && status.sellsCover && !cash ? (
        <CoverForm tenantId={tenant!.id} rental={rental} />
      ) : own === false ? (
        <p className="mt-3 text-[14px] leading-relaxed text-pv-muted-fg">
          The company will arrange cover with you before pickup.{' '}
          <Link href="/portal/messages" className="font-medium text-pv-primary underline underline-offset-2">
            Message them to set it up
          </Link>
          .
        </p>
      ) : null}
    </>
  );
}

function OwnInsurance({ token, onSent }: { token: string; onSent: () => void }) {
  const { state } = useBookingDocumentsSession(token);
  const upload = useRef<InsuranceUploadHandle>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!state) return <Skeleton className="mt-4 h-40 w-full rounded-2xl" aria-label="Opening the upload" />;
  if (state.kind !== 'ready') return <Problem>We could not open the upload just now. Try again, or message the company.</Problem>;
  return (
    <div className="mt-4 flex flex-col gap-3">
      <InsuranceUpload
        ref={upload}
        token={token}
        session={state.session}
        alreadySubmitted={false}
        stepLabel="Your policy"
        onSubmitted={onSent}
        onReadyChange={setReady}
      />
      <button
        type="button"
        disabled={!ready || busy}
        onClick={() => {
          setBusy(true);
          void upload.current?.submit().finally(() => setBusy(false));
        }}
        className={PRIMARY}
      >
        {busy ? <Loader2 aria-hidden className="size-4 animate-spin motion-reduce:animate-none" /> : null}
        Send my insurance
      </button>
    </div>
  );
}

/* ────────────────────────────── 3. agreement ───────────────────────────── */

function AgreementStep({ status, rental }: { status: BookingSteps; rental: CustomerRentalDetail }) {
  const { tenant } = useTenant();
  const { email, displayName } = useCustomer();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const queryClient = useQueryClient();

  // Signed on BoldSign, but its message never reached us: ask BoldSign once on
  // each visit, and if it is done, the step reads done (see /api/esign/settle).
  const agreementId = status.agreementId;
  useEffect(() => {
    if (!agreementId) return;
    let gone = false;
    void (async () => {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      const response = await fetch('/api/esign/settle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ agreementId, rentalId: rental.id }),
      }).catch(() => null);
      const result = (await response?.json().catch(() => null)) as { signed?: boolean } | null;
      if (!gone && result?.signed) void queryClient.invalidateQueries({ queryKey: ['booking-steps', rental.id] });
    })();
    return () => {
      gone = true;
    };
  }, [agreementId, rental.id, queryClient]);

  const sign = async () => {
    setBusy(true);
    setError(null);
    try {
      let agreementId = status.agreementId;
      if (!agreementId) {
        // Made only now: it has to name the checked driver.
        const response = await fetch('/api/esign', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ rentalId: rental.id, customerEmail: email, customerName: displayName, tenantId: tenant?.id }),
        });
        const made = (await response.json().catch(() => ({}))) as { ok?: boolean };
        const fresh = response.ok && made.ok ? await fetchBookingSteps(tenant!.id, rental.id) : null;
        agreementId = fresh?.ok ? fresh.agreementId : null;
        if (!agreementId) throw new Error('We could not prepare the agreement just now. Try again in a minute, or message the company.');
      }
      window.location.assign(await fetchRentalSignLink({ id: agreementId, rentalId: rental.id }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The agreement could not be opened. Try again.');
      setBusy(false);
    }
  };

  return (
    <>
      <p className="mb-3 text-[14px] text-pv-muted-fg">Read the rental agreement and sign it on screen.</p>
      <button type="button" onClick={() => void sign()} disabled={busy} className={PRIMARY}>
        {busy ? <Loader2 aria-hidden className="size-4 animate-spin motion-reduce:animate-none" /> : null}
        Read and sign
      </button>
      {error ? <Problem>{error}</Problem> : null}
    </>
  );
}

/* ─────────────────────── 4. a card, after paying with Klarna ────────────── */

function CardStep({ onClosed }: { onClosed: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <p className="mb-3 text-[14px] leading-relaxed text-pv-muted-fg">
        You paid with Klarna, so the company has no card for you. Add one for the deposit and for anything that comes up later, like fuel or tolls.
      </p>
      <button type="button" onClick={() => setOpen(true)} className={PRIMARY}>Add a card</button>
      <CardManagerDialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) onClosed();
        }}
      />
    </>
  );
}

/* ──────────────────────────── asking to cancel ─────────────────────────── */

function CancelRequest({ tenantId, rentalId, onSent }: { tenantId: string; rentalId: string; onSent: () => void }) {
  const [open, setOpen] = useState(false);
  const [refund, setRefund] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const send = async () => {
    setBusy(true);
    setError(null);
    const result = await requestCancellation(tenantId, rentalId, refund, reason.trim());
    setBusy(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setOpen(false);
    onSent();
  };

  return (
    <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
      <DialogPrimitive.Trigger className={OUTLINE}>Request to cancel</DialogPrimitive.Trigger>
      <PvDialogContent variant="portal" className="sm:max-w-md">
        <DialogPrimitive.Title className="text-[18px] font-semibold text-pv-fg">Request to cancel</DialogPrimitive.Title>
        <DialogPrimitive.Description className="text-[14px] leading-relaxed text-pv-muted-fg">
          This asks the company to cancel your booking. Your booking stays as it is until they answer.
        </DialogPrimitive.Description>
        <label className="flex cursor-pointer items-center gap-3 text-[14.5px] text-pv-fg">
          <input type="checkbox" checked={refund} onChange={(event) => setRefund(event.target.checked)} className="size-4 accent-pv-primary" />
          I also want a refund
        </label>
        <label className="flex flex-col gap-1.5 text-[13px] text-pv-muted-fg">
          Reason (optional)
          <textarea
            value={reason}
            maxLength={500}
            rows={3}
            onChange={(event) => setReason(event.target.value)}
            className="rounded-xl border border-pv-border bg-transparent px-3 py-2 text-[16px] text-pv-fg outline-none focus-visible:border-pv-primary sm:text-[14px]"
          />
        </label>
        {error ? <Problem>{error}</Problem> : null}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <DialogPrimitive.Close className={OUTLINE}>Keep my booking</DialogPrimitive.Close>
          <button type="button" onClick={() => void send()} disabled={busy} className={cn(V2_BUTTON_DESTRUCTIVE, 'h-10 cursor-pointer px-5')}>
            {busy ? <Loader2 aria-hidden className="size-4 animate-spin motion-reduce:animate-none" /> : null}
            Send request
          </button>
        </div>
      </PvDialogContent>
    </DialogPrimitive.Root>
  );
}
