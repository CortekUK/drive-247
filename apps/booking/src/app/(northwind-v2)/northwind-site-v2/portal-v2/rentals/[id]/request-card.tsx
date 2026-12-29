'use client';

/**
 * A booking request on the customer's own rental page (feat-030 spec 06). The
 * company takes cash for now, so the customer asked for the car instead of
 * paying: this says whether the company has it, and lets them take it back
 * while nobody has answered. Nothing is drawn for any other rental.
 */

import * as DialogPrimitive from '@radix-ui/react-dialog';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Loader2 } from 'lucide-react-nw';
import { toast } from 'sonner-nw';

import { useTenant } from '@nw/contexts/TenantContext';
import type { CustomerRentalDetail } from '@nw/hooks/use-customer-rental';
import { supabase } from '@nw/integrations/supabase/client';
import { requestState, type RequestState } from '@nw/lib/booking/request-rules';
import { cn } from '@nw/lib/utils';
import { PvDialogContent } from '@nw/portal-v2/dialog';
import { sendBookingRequest, withdrawBookingRequest } from '@nw/site-v2/book-simple/api';
import { V2_BUTTON_DESTRUCTIVE, V2_BUTTON_OUTLINE, V2_BUTTON_PRIMARY } from '@portal-v2-shared/button-styles';
import { Card, CardHeader, CardTitle } from '@portal-v2-shared/card';

// Newer than the generated types.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as unknown as { from: (table: string) => any };

const PRIMARY = cn(V2_BUTTON_PRIMARY, 'h-10 w-full cursor-pointer px-5 sm:w-auto');
const OUTLINE = cn(V2_BUTTON_OUTLINE, 'h-10 w-full cursor-pointer px-5 sm:w-auto');
const lower = (value: string | null) => (value ?? '').trim().toLowerCase();

/** Where this rental's request stands; null when it is not a request that is still open. */
export function useBookingRequest(rental: CustomerRentalDetail): RequestState | null {
  const open = lower(rental.statusRaw) === 'pending' && lower(rental.approvalStatus) !== 'approved' && ['', 'pending'].includes(lower(rental.paymentStatusRaw));
  const { data } = useQuery({
    queryKey: ['nw-booking-request', rental.id],
    queryFn: async () => {
      const { data: plan, error } = await db.from('rental_payment_plans').select('status, pay_way, created_by, hold_expires_at').eq('rental_id', rental.id).maybeSingle();
      if (error) throw error;
      return plan as { status: string; pay_way: string | null; created_by: string | null; hold_expires_at: string | null } | null;
    },
    enabled: open,
  });
  if (!open || !data) return null;
  return requestState({
    payWay: data.pay_way,
    madeByStaff: data.created_by !== null,
    answerBy: data.hold_expires_at,
    repriced: data.status === 'void',
    status: rental.statusRaw,
    approvalStatus: rental.approvalStatus,
    paymentStatus: rental.paymentStatusRaw,
  });
}

export function RequestCard({ rental, state }: { rental: CustomerRentalDetail; state: 'unsent' | 'waiting' }) {
  const { tenant } = useTenant();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const company = tenant?.company_name ?? 'The company';
  const name = rental.vehicle?.displayName ?? 'car';

  const run = async (what: typeof sendBookingRequest, done: string) => {
    if (busy) return;
    setBusy(true);
    const result = await what(rental.id);
    setBusy(false);
    setOpen(false);
    if (result.ok) toast.success(done);
    else toast.error(result.message);
    for (const key of ['nw-booking-request', 'customer-rental', 'customer-rentals']) void queryClient.invalidateQueries({ queryKey: [key] });
  };
  const spinner = busy ? <Loader2 aria-hidden className="size-4 animate-spin motion-reduce:animate-none" /> : null;

  return (
    <Card className="gap-0 py-0">
      <CardHeader className="border-b border-pv-border py-4">
        <CardTitle>{state === 'waiting' ? 'Request sent' : 'Your request is not sent yet'}</CardTitle>
        <p className="text-[14px] text-pv-muted-fg">
          {state === 'waiting'
            ? `${company} will accept or decline it, within 24 hours at most. We will email you. You pay them directly at pickup.`
            : `Send it so ${company} can accept or decline it. The ${name} is only held for a short time.`}
        </p>
      </CardHeader>
      <div className="flex flex-col gap-2 px-4 py-4 sm:flex-row sm:px-6">
        {state === 'unsent' ? (
          <button type="button" disabled={busy} onClick={() => void run(sendBookingRequest, 'Request sent')} className={PRIMARY}>
            {spinner}
            Send request
          </button>
        ) : null}
        <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
          <DialogPrimitive.Trigger className={OUTLINE}>Take back my request</DialogPrimitive.Trigger>
          <PvDialogContent variant="portal" className="sm:max-w-md">
            <DialogPrimitive.Title className="text-[18px] font-semibold text-pv-fg">Take back your request?</DialogPrimitive.Title>
            <DialogPrimitive.Description className="text-[14px] leading-relaxed text-pv-muted-fg">
              The {name} will be free for others again. Nothing was charged.
            </DialogPrimitive.Description>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <DialogPrimitive.Close className={OUTLINE}>Keep my request</DialogPrimitive.Close>
              <button type="button" onClick={() => void run(withdrawBookingRequest, 'Request taken back')} disabled={busy} className={cn(V2_BUTTON_DESTRUCTIVE, 'h-10 cursor-pointer px-5')}>
                {spinner}
                Take it back
              </button>
            </div>
          </PvDialogContent>
        </DialogPrimitive.Root>
      </div>
    </Card>
  );
}
