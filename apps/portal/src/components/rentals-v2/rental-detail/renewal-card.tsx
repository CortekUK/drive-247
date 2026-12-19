"use client";

/**
 * "Renews every week": the rental's automatic renewals, in the Management rail.
 *
 * The switch, "Charge now" and "Send reminder" are v1's own three actions
 * (`components/rentals/auto-extension-section.tsx`), with the same writes, so the
 * two portals cannot leave a rental in a state the other does not know. Until
 * 19 Dec 2026 this page had none of them: an owner on v2 had no way to stop a
 * renewal, start one, or chase one.
 *
 *   switch          pauses and resumes; nothing is charged while paused
 *   Charge now      brings the next renewal date to now; the job that runs every
 *                   15 minutes bills it
 *   Send reminder   emails the link for a renewal that is not paid yet
 */

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Repeat } from "lucide-react";
import { Button } from "@/components/ui-v2/button";
import { Switch } from "@/components/ui-v2/switch";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui-v2/alert-dialog";
import { useTenant } from "@/contexts/TenantContext";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { formatCurrency } from "@/lib/format-utils";
import { fmtDate } from "./_kit";
import type { RentalDetailV2 } from "./use-rental-detail-v2";

/** "every week", "every 2 weeks", "every month". Seven days is a week, as v1 says it. */
function cadenceWords(unit: string, count: number): string {
  if (/daily/i.test(unit)) return count === 7 ? "every week" : count > 1 ? `every ${count} days` : "every day";
  const word = /month/i.test(unit) ? "month" : "week";
  return count > 1 ? `every ${count} ${word}s` : `every ${word}`;
}

/** What `send-auto-extension-reminder` answers, in words for the person who pressed it. */
function reminderProblem(reason: string | undefined): string {
  if (/no customer email/i.test(reason ?? "")) return "This customer has no email address.";
  if (/no outstanding|amount is zero/i.test(reason ?? "")) return "No renewal is waiting to be paid.";
  if (/cap reached/i.test(reason ?? "")) return "The most reminders for this renewal have already been sent.";
  if (/stripe/i.test(reason ?? "")) return "Card payments are not set up, so there is no link to send.";
  return "Try again in a moment.";
}

export function RenewalCard({ detail, canWrite }: { detail: RentalDetailV2; canWrite: boolean }) {
  const rental = detail.rental as Record<string, any>;
  const queryClient = useQueryClient();
  const refetch = () => void queryClient.invalidateQueries({ queryKey: ["rental-detail-v2", rental.id] });
  const { tenant } = useTenant();
  const { toast } = useToast();
  const [asking, setAsking] = useState<"charge" | "remind" | null>(null);
  const [busy, setBusy] = useState(false);
  const on = !!rental.auto_extend_enabled && rental.auto_extend_status !== "ended" && ["Active", "Pending"].includes(rental.status);
  const { data: keepBilling } = useQuery({
    queryKey: ["auto-extend-keep-billing", tenant?.id],
    queryFn: async () => {
      const { data } = await (supabase as any).from("tenants").select("auto_extend_keep_billing").eq("id", tenant!.id).maybeSingle();
      return !!data?.auto_extend_keep_billing;
    },
    enabled: on && !!tenant?.id,
  });
  if (!on) return null;

  const paused = !!rental.auto_extend_paused || rental.auto_extend_status === "paused";
  const owing = !!rental.auto_extend_pending_extension_id;
  const card = rental.auto_extend_charge_mode === "auto_charge";
  const next = rental.auto_extend_next_charge_at ? fmtDate(String(rental.auto_extend_next_charge_at)) : null;
  const email = (detail.customer as { email?: string | null } | null)?.email;
  const words = cadenceWords(String(rental.auto_extend_period_unit ?? "Weekly"), Number(rental.auto_extend_interval_count ?? 1) || 1);
  /*
    With one renewal unpaid the job does not bill another (unless the company
    keeps billing): it would only reach its pause sooner. Before the car has gone
    out the job does not look at the rental at all.
  */
  const cannotCharge =
    paused || rental.status !== "Active" || (owing && keepBilling !== true) || !rental.auto_extend_next_charge_at;

  const save = async (patch: Record<string, unknown>): Promise<boolean> => {
    const { data, error } = await (supabase as any)
      .from("rentals")
      .update({ ...patch, updated_at: new Date().toISOString() })
      .eq("id", rental.id)
      .eq("tenant_id", tenant!.id)
      .select("id");
    if (error || !data?.length) {
      toast({ title: "That was not saved", description: "Try again in a moment.", variant: "destructive" });
      return false;
    }
    refetch();
    return true;
  };

  const run = async (work: () => Promise<void>) => {
    if (busy || !tenant?.id) return;
    setBusy(true);
    try {
      await work();
    } finally {
      setBusy(false);
    }
  };

  const toggle = (resume: boolean) =>
    run(async () => {
      const saved = await save(
        resume
          ? { auto_extend_paused: false, auto_extend_paused_at: null, auto_extend_status: "active" }
          : { auto_extend_paused: true, auto_extend_paused_at: new Date().toISOString(), auto_extend_status: "paused" }
      );
      if (saved) toast({ title: resume ? "Renewals are on again" : "Renewals are paused" });
    });

  const charge = () =>
    run(async () => {
      if (!(await save({ auto_extend_next_charge_at: new Date().toISOString() }))) return;
      toast({
        title: "The next renewal is on its way",
        description: `${card ? "The card is charged" : "The payment link is emailed"} within 15 minutes.`,
      });
    });

  const remind = () =>
    run(async () => {
      const { data, error } = await supabase.functions.invoke("send-auto-extension-reminder", { body: { rentalId: rental.id } });
      if (error || data?.ok === false) {
        // A refusal comes back as a 400 whose body carries the reason.
        const body = data ?? (await (error as { context?: Response } | null)?.context?.json().catch(() => null));
        toast({ title: "The reminder was not sent", description: reminderProblem(body?.reason), variant: "destructive" });
        return;
      }
      const amount = Number(data?.amount);
      toast({
        title: "Reminder sent",
        description: `${data?.recipient ?? email ?? "The customer"} has a link to pay${
          amount > 0 ? ` ${formatCurrency(amount, tenant?.currency_code || "USD")}` : ""
        }.`,
      });
      refetch();
    });

  return (
    <div className="mb-3 w-full rounded-2xl border bg-card px-4 py-3" data-renewal-card>
      <div className="flex items-start gap-2.5">
        <Repeat aria-hidden className="mt-0.5 size-4 shrink-0 text-primary dark:text-[hsl(var(--v2-link,var(--primary)))]" />
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-semibold">{paused ? "Renewals are paused" : `Renews ${words}`}</p>
          <p className="mt-0.5 text-[12px] text-muted-foreground">
            {paused
              ? "Nothing is charged until you turn them on."
              : owing
                ? "The last renewal is not paid yet."
                : next
                  ? `Next on ${next}, ${card ? "charged to the card" : "paid by emailed link"}.`
                  : "No renewal date is set."}
          </p>
        </div>
        {canWrite ? (
          <Switch size="sm" checked={!paused} disabled={busy} onCheckedChange={toggle} aria-label={paused ? "Turn renewals on" : "Pause renewals"} />
        ) : null}
      </div>
      {canWrite ? (
        <div className="mt-2.5 grid grid-cols-2 gap-2">
          <Button size="sm" variant="outline" disabled={busy || cannotCharge} onClick={() => setAsking("charge")}>
            Charge now
          </Button>
          <Button size="sm" variant="outline" disabled={busy || !owing} onClick={() => setAsking("remind")}>
            Send reminder
          </Button>
        </div>
      ) : null}
      <AlertDialog open={asking !== null} onOpenChange={(o) => !o && setAsking(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{asking === "remind" ? "Send a payment reminder?" : "Charge the next renewal now?"}</AlertDialogTitle>
            <AlertDialogDescription>
              {asking === "remind"
                ? `${email ?? "The customer"} is emailed a link to pay the renewal that is still owed.`
                : `${card ? "The customer's card is charged" : "The customer is emailed a payment link"} within 15 minutes${
                    next ? `, instead of on ${next}` : ""
                  }, and the rental runs for one more period.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Not now</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                void (asking === "remind" ? remind() : charge());
                setAsking(null);
              }}
            >
              {asking === "remind" ? "Send it" : "Charge now"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
