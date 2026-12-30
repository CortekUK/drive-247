"use client";

/**
 * A booking request from the company's own website (feat-030 spec 06): the
 * company takes cash for now, so the customer asked for the car instead of
 * paying. Staff accept or decline it here, above every part of the rental.
 *
 * The answer is the server's (`booking-requests`): it works only once, and it
 * emails the customer. Nothing is drawn for any other rental.
 */

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { formatInTimeZone } from "date-fns-tz";
import { CalendarClock, Loader2 } from "lucide-react";
import { MONEY_TAKEN, requestState } from "@nw/lib/booking/request-rules";
import { Button } from "@/components/ui-v2/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui-v2/dialog";
import { Label } from "@/components/ui-v2/label";
import { Textarea } from "@/components/ui-v2/textarea";
import { useTenant } from "@/contexts/TenantContext";
import { useToast } from "@/hooks/use-toast";
import { supabase, supabaseUntyped } from "@/integrations/supabase/client";
import type { RentalRow } from "./use-rental-detail-v2";

const lower = (value: unknown) => String(value ?? "").toLowerCase();

/** The company's own time, like the pickup beside it: staff may be somewhere else. */
function answerByText(at: string, timezone: string | null | undefined): string {
  const pattern = "EEE, MMM d, h:mm a";
  try {
    return formatInTimeZone(new Date(at), timezone || "UTC", pattern);
  } catch {
    return format(new Date(at), pattern);
  }
}

async function answerRequest(body: Record<string, unknown>): Promise<string | null> {
  const { data, error } = await supabase.functions.invoke("booking-requests", { body });
  if (!error && (data as { ok?: boolean } | null)?.ok) return null;
  const context = (error as { context?: Response } | null)?.context;
  const answer = context ? ((await context.json().catch(() => null)) as { error?: string } | null) : null;
  return answer?.error ?? "Something went wrong. Nothing was changed. Try again.";
}

export function BookingRequestBar({ rental, readOnly, onChanged }: { rental: RentalRow; readOnly: boolean; onChanged: () => void }) {
  const { toast } = useToast();
  const { tenant } = useTenant();
  const queryClient = useQueryClient();
  const open = lower(rental.status) === "pending" && lower(rental.approval_status) === "pending" && lower(rental.payment_status) === "pending";
  const plan = useQuery({
    // The price is in the key: when staff change it, the answer time goes too.
    queryKey: ["booking-request", rental.id, rental.monthly_amount],
    queryFn: async () => {
      const { data, error } = await supabaseUntyped
        .from("rental_payment_plans")
        .select("status, pay_way, created_by, hold_expires_at")
        .eq("rental_id", rental.id)
        .maybeSingle();
      if (error) throw error;
      return data as { status: string; pay_way: string | null; created_by: string | null; hold_expires_at: string | null } | null;
    },
    enabled: open,
    refetchOnWindowFocus: true,
  });
  // Some of the money is already here: it cannot be declined any more, only accepted or cancelled.
  const money = useQuery({
    queryKey: ["rental-payments", "request-money", rental.id],
    queryFn: async () => {
      const { data, error } = await supabaseUntyped.from("payments").select("id").eq("rental_id", rental.id).in("status", MONEY_TAKEN).limit(1);
      if (error) throw error;
      return !!data?.length;
    },
    enabled: open,
    refetchOnWindowFocus: true,
  });
  const [asking, setAsking] = useState<"accept" | "decline" | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  if (!open || !plan.data) return null;
  const state = requestState({
    payWay: plan.data.pay_way,
    madeByStaff: plan.data.created_by !== null,
    answerBy: plan.data.hold_expires_at,
    repriced: plan.data.status === "void",
    status: rental.status,
    approvalStatus: rental.approval_status,
    paymentStatus: rental.payment_status,
  });
  if (state !== "waiting" && state !== "unsent") return null;

  const answer = async () => {
    if (!asking || busy) return;
    setBusy(true);
    const problem = await answerRequest({ action: asking, rental_id: rental.id, ...(asking === "decline" ? { note: note.trim() } : {}) });
    setBusy(false);
    setAsking(null);
    if (problem) toast({ title: "Not done", description: problem, variant: "destructive" });
    else toast({ title: asking === "accept" ? "Request accepted" : "Request declined", description: "We emailed the customer." });
    // Read again either way: "already answered" means this page is behind.
    void queryClient.invalidateQueries({ queryKey: ["booking-request", rental.id] });
    void queryClient.invalidateQueries({ queryKey: ["customer-requests"] });
    onChanged();
  };

  const sent = state === "waiting";
  return (
    <section
      aria-label="Booking request"
      className="mb-4 flex shrink-0 flex-wrap items-center gap-x-4 gap-y-3 rounded-3xl bg-card px-5 py-3.5 ring-1 ring-inset ring-primary/30"
    >
      <CalendarClock aria-hidden className="size-5 shrink-0 text-primary dark:text-[hsl(var(--v2-link,var(--primary)))]" />
      <div className="min-w-0 flex-1 leading-tight">
        <p className="text-[14px] font-medium">{sent ? "Booking request from your website" : "Booking request, not sent yet"}</p>
        <p className="mt-1 text-[12px] text-muted-foreground">
          {!sent
            ? "The customer has not confirmed their email. If they don't, the car is let go by itself."
            : money.data
              ? "You have taken a payment. Accept it so the customer knows it is confirmed."
              : plan.data.hold_expires_at
                ? `Answer by ${answerByText(plan.data.hold_expires_at, tenant?.timezone)}, or it is declined by itself.`
                : "Accept or decline it. They pay you at pickup."}
        </p>
      </div>
      {sent && !readOnly ? (
        <div className="flex gap-2 max-sm:w-full max-sm:flex-col">
          <Button className="h-9 rounded-full px-5" onClick={() => setAsking("accept")}>Accept</Button>
          {money.data ? null : <Button variant="outline" className="h-9 rounded-full px-5" onClick={() => setAsking("decline")}>Decline</Button>}
        </div>
      ) : null}

      <Dialog open={asking !== null} onOpenChange={(next) => { if (!next && !busy) setAsking(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{asking === "decline" ? "Decline this request?" : "Accept this request?"}</DialogTitle>
            <DialogDescription>
              {asking === "decline"
                ? "We email the customer, and the car is free for others again."
                : "We email the customer that it is confirmed and that they pay you at pickup."}
            </DialogDescription>
          </DialogHeader>
          {asking === "decline" ? (
            <div className="space-y-2">
              <Label htmlFor="decline-note">Note to the customer (optional)</Label>
              <Textarea id="decline-note" maxLength={300} value={note} onChange={(event) => setNote(event.target.value)} placeholder="The car is being repaired that week." />
            </div>
          ) : null}
          <div className="mt-2 flex justify-end gap-2 max-sm:flex-col-reverse">
            <Button variant="outline" disabled={busy} onClick={() => setAsking(null)}>Cancel</Button>
            <Button variant={asking === "decline" ? "destructive" : "default"} disabled={busy} onClick={() => void answer()}>
              {busy ? <Loader2 className="mr-1.5 size-3.5 animate-spin" /> : null}
              {asking === "decline" ? "Decline request" : "Accept request"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
}
