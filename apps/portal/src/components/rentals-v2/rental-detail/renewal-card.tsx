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
 *
 * Since 22 Dec 2026 (RevTek) it also turns renewals ON for a rental made
 * without them, and changes the price each renewal bills. Before that a rental
 * started without renewals could never renew, and a wrong weekly price could
 * not be put right once the car was out. Turning them on writes the same seven
 * columns New Rental writes (`rentals/new/page.tsx`), with the first renewal on
 * the rental's end date. The price is `monthly_amount`, the per-period rate the
 * renewal job bills (`auto-extend-rentals`); nothing already billed changes.
 */

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Repeat } from "lucide-react";
import { Button } from "@/components/ui-v2/button";
import { Input } from "@/components/ui-v2/input";
import { Switch } from "@/components/ui-v2/switch";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  PHONE_FORM_DIALOG,
} from "@/components/ui-v2/dialog";
import { useRentalCreationGate } from "@/hooks/use-rental-creation-gate";
import { useRentalSettings } from "@/hooks/use-rental-settings";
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
  const [setup, setSetup] = useState(false);
  // Renewals are paid by card or an emailed link, so a company on cash is not offered them.
  const { cashOnly } = useRentalCreationGate();
  const live = ["Active", "Pending"].includes(rental.status);
  const on = !!rental.auto_extend_enabled && rental.auto_extend_status !== "ended" && live;
  // A renewal bills `monthly_amount` for one period of the rental's own type, so
  // only a weekly or monthly rental can renew: a daily one would renew a day at a time.
  const periodType = String(rental.rental_period_type ?? "");
  const canRenew = /^(weekly|monthly)$/i.test(periodType);
  const { data: keepBilling } = useQuery({
    queryKey: ["auto-extend-keep-billing", tenant?.id],
    queryFn: async () => {
      const { data } = await (supabase as any).from("tenants").select("auto_extend_keep_billing").eq("id", tenant!.id).maybeSingle();
      return !!data?.auto_extend_keep_billing;
    },
    enabled: on && !!tenant?.id,
  });
  if (!on) {
    if (!live || !canRenew || !canWrite || cashOnly) return null;
    return (
      <div className="mb-3 w-full rounded-2xl border bg-card px-4 py-3" data-renewal-card>
        <div className="flex items-start gap-2.5">
          <Repeat aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-semibold">Renewals are off</p>
            <p className="mt-0.5 text-[12px] text-muted-foreground">
              This rental ends on {rental.end_date ? fmtDate(String(rental.end_date)) : "its end date"} and is not
              renewed or billed after that.
            </p>
          </div>
        </div>
        <Button size="sm" variant="outline" className="mt-2.5 w-full" onClick={() => setSetup(true)}>
          Turn on renewals
        </Button>
        <RenewalSetupDialog open={setup} onOpenChange={setSetup} detail={detail} turningOn onSaved={refetch} />
      </div>
    );
  }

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
      {canWrite && canRenew ? (
        <button
          type="button"
          onClick={() => setSetup(true)}
          className="mt-1 cursor-pointer text-[12px] font-medium text-primary underline-offset-2 hover:underline dark:text-[hsl(var(--v2-link,var(--primary)))]"
        >
          {formatCurrency(Number(rental.monthly_amount ?? 0), tenant?.currency_code || "USD")} a{" "}
          {/month/i.test(periodType) ? "month" : "week"} before tax · Change
        </button>
      ) : null}
      <RenewalSetupDialog open={setup} onOpenChange={setSetup} detail={detail} turningOn={false} onSaved={refetch} />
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

/**
 * Turns renewals on for a rental made without them, or changes the price and
 * the way an existing renewal is paid. The first renewal is the rental's end
 * date, at the company's lead time, exactly as New Rental arms it.
 */
function RenewalSetupDialog({
  open,
  onOpenChange,
  detail,
  turningOn,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  detail: RentalDetailV2;
  turningOn: boolean;
  onSaved: () => void;
}) {
  const rental = detail.rental as Record<string, any>;
  const { tenant } = useTenant();
  const { toast } = useToast();
  const { settings } = useRentalSettings();
  const monthly = /month/i.test(String(rental.rental_period_type ?? ""));
  const unitWord = monthly ? "month" : "week";
  const [price, setPrice] = useState("");
  const [mode, setMode] = useState<"pay_link" | "auto_charge">("pay_link");
  const [saving, setSaving] = useState(false);
  const [seeded, setSeeded] = useState(false);

  if (open && !seeded) {
    setPrice(String(Number(rental.monthly_amount ?? 0) || ""));
    setMode(rental.auto_extend_charge_mode === "auto_charge" ? "auto_charge" : "pay_link");
    setSeeded(true);
  }
  if (!open && seeded) setSeeded(false);

  const amount = Number(price);
  const priceProblem = !price.trim() || !Number.isFinite(amount) || amount <= 0 ? `Enter the price for one ${unitWord}.` : null;
  const end = rental.end_date ? String(rental.end_date).slice(0, 10) : null;
  const leadHours = Number((settings as any)?.auto_extend_default_lead_hours ?? 0) || 0;
  const firstAt = (() => {
    if (!end) return null;
    const d = new Date(`${end}T00:00:00Z`);
    d.setUTCHours(d.getUTCHours() - leadHours);
    return d;
  })();
  const overdue = !!firstAt && firstAt.getTime() < Date.now();
  const discount = Number(rental.discount_applied ?? 0) || 0;
  const money = (n: number) => formatCurrency(n, tenant?.currency_code || "USD");

  const save = async () => {
    if (priceProblem || saving || !tenant?.id) return;
    if (turningOn && !firstAt) return;
    setSaving(true);
    const patch: Record<string, unknown> = {
      monthly_amount: Math.round(amount * 100) / 100,
      auto_extend_charge_mode: mode,
      updated_at: new Date().toISOString(),
    };
    if (turningOn) {
      Object.assign(patch, {
        auto_extend_enabled: true,
        auto_extend_period_unit: monthly ? "Monthly" : "Weekly",
        auto_extend_interval_count: 1,
        auto_extend_next_charge_at: firstAt!.toISOString(),
        auto_extend_lead_hours: leadHours,
        auto_extend_max_periods: null,
        auto_extend_status: "active",
        auto_extend_paused: false,
        auto_extend_paused_at: null,
        auto_extend_failed_attempts: 0,
        auto_extend_reminder_enabled: true,
      });
    }
    const { data, error } = await (supabase as any)
      .from("rentals")
      .update(patch)
      .eq("id", rental.id)
      .eq("tenant_id", tenant.id)
      .select("id");
    setSaving(false);
    if (error || !data?.length) {
      toast({ title: "That was not saved", description: "Try again in a moment.", variant: "destructive" });
      return;
    }
    toast({
      title: turningOn ? "Renewals are on" : "Saved",
      description: turningOn
        ? overdue
          ? "The first renewal is billed within 15 minutes."
          : `The first renewal is billed on ${fmtDate(end!)}.`
        : `Each renewal from now on is ${money(amount)} a ${unitWord} before tax.`,
    });
    onOpenChange(false);
    onSaved();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={PHONE_FORM_DIALOG}>
        <DialogHeader>
          <DialogTitle>{turningOn ? "Turn on renewals" : "Renewal price and payment"}</DialogTitle>
          <DialogDescription>
            {turningOn
              ? `The rental carries on a ${unitWord} at a time after ${end ? fmtDate(end) : "its end date"}, until you pause it or close the rental.`
              : "This changes the renewals still to come. Anything already billed stays as it is."}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 text-sm">
          <div className="space-y-1.5">
            <label htmlFor="renewal-price" className="font-medium">
              Price for one {unitWord}, before tax
            </label>
            <Input
              id="renewal-price"
              inputMode="decimal"
              value={price}
              onChange={(e) => setPrice(e.target.value.replace(/[^0-9.]/g, ""))}
              aria-invalid={!!priceProblem}
            />
            {discount > 0 ? (
              <p className="text-xs text-muted-foreground">The {money(discount)} discount on this rental still comes off each renewal.</p>
            ) : null}
          </div>
          <div className="space-y-1.5" role="radiogroup" aria-label="How each renewal is paid">
            <p className="font-medium">How each renewal is paid</p>
            {(["pay_link", "auto_charge"] as const).map((m) => (
              <label key={m} className="flex cursor-pointer items-start gap-2">
                <input type="radio" name="renewal-mode" checked={mode === m} onChange={() => setMode(m)} className="mt-1" />
                <span>
                  {m === "pay_link"
                    ? "Email a payment link on the renewal day, with reminders until it is paid"
                    : "Charge the customer's saved card on the renewal day (a link is emailed if no card is saved)"}
                </span>
              </label>
            ))}
          </div>
          {turningOn && overdue ? (
            <p role="note" className="rounded-2xl border border-warning/40 bg-warning/10 px-3 py-2 text-xs">
              The end date has passed, so the first renewal is billed within 15 minutes of turning this on.
            </p>
          ) : null}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            Not now
          </Button>
          <Button onClick={() => void save()} disabled={!!priceProblem || saving}>
            {turningOn ? "Turn on renewals" : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
