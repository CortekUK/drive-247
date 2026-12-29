"use client";

/**
 * The one-rental model on the Payments stage (feat-033).
 *
 * Everything here sits above the balance and shows only when it has something
 * to say:
 *
 *   late            late days not on the bill yet, and the button that adds
 *                   them (how late the car is stands above every part)
 *   asked to stay   the customer asked to keep the car longer: yes or no
 *   link hold       a new rental waiting on a payment link, and when it lets go
 *   payment plan    a rental paid in parts: each payment, its day, where it
 *                   stands, and "Take now" for the next one
 *
 * Money is never worked out here: the amounts come from the plan the booking
 * wrote, late days from the rental's own daily price, and every button asks the
 * server, which checks who is pressing it.
 */

import { useEffect, useMemo, useState } from "react";
import { DateInput } from "@/components/ui/date-input";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { CalendarPlus, Loader2 } from "lucide-react";
import {
  addDays, amountToCents, daysBetween, extensionPeriods, lateDays, taxAtRentalRate, todayIn, zonedMs,
  type SplitState,
} from "@nw/lib/split/split-rules";
import { Button } from "@/components/ui-v2/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui-v2/dialog";
import { useToast } from "@/hooks/use-toast";
import { useRentalCreationGate } from "@/hooks/use-rental-creation-gate";
import { usePortalExperience } from "@/lib/v2-context";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { Surface, inputCls } from "./_kit";
import { usd } from "./payments-model";

// The feat-033 tables are newer than the generated types.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as unknown as { from: (table: string) => any };

interface PlanRow {
  status: "draft" | "active" | "ended" | "void";
  split_every_days: number | null;
  rental_total: number | string;
  tax_total: number | string;
  daily_rate: number | string;
  pay_way: string | null;
  hold_expires_at: string | null;
  late_days_charged: number;
  end_answer: "keep" | "return" | null;
}
interface SplitRow {
  id: string;
  seq: number;
  kind: "rental" | "extension";
  label: string | null;
  period_start: string;
  period_end: string;
  charge_on: string;
  total_amount: number | string;
  remaining_amount: number | string;
  state: SplitState;
  attempts: number;
  last_error: string | null;
  stopped_at: string | null;
  link_sent_at: string | null;
}
interface RequestRow { id: string; requested_end_date: string; current_end_date: string; created_at: string }

interface RentalBits {
  id: string;
  status: string | null;
  start_date: string | null;
  end_date: string | null;
  return_time: string | null;
  tenant_id: string | null;
  auto_extend_enabled?: boolean | null;
}

const dayWords = (iso: string) => format(new Date(`${iso.slice(0, 10)}T00:00:00`), "EEE, MMM d");
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** What the server answered, in words. A refusal arrives as an error with the answer inside. */
/** A company on cash has no card to speak of (feat-030). */
const CASH_NOTE = "It is on the bill. Record the money from Take a payment when you have it.";

async function callSplit(body: Record<string, unknown>): Promise<{ ok: boolean; note?: string; paid?: boolean; error?: string }> {
  const { data, error } = await supabase.functions.invoke("split-payments", { body });
  let answer = data as { ok?: boolean; error?: string; note?: string; paid?: boolean } | null;
  if (error) {
    const context = (error as { context?: Response }).context;
    answer = context ? await context.json().catch(() => null) : null;
  }
  if (!answer?.ok) return { ok: false, error: answer?.error ?? "Something went wrong. Nothing was changed. Try again." };
  return { ok: true, note: answer.note, paid: answer.paid };
}

export function useSplitPlan(rental: RentalBits) {
  return useQuery({
    queryKey: ["split-plan", rental.id],
    queryFn: async () => {
      const [plan, rows, request, invoice, tenant] = await Promise.all([
        db.from("rental_payment_plans").select("*").eq("rental_id", rental.id).maybeSingle(),
        db.from("rental_split_payments_view").select("*").eq("rental_id", rental.id).order("seq"),
        db.from("rental_extension_requests").select("id, requested_end_date, current_end_date, created_at").eq("rental_id", rental.id).eq("status", "pending")
          .order("created_at", { ascending: false }).limit(1).maybeSingle(),
        db.from("invoices").select("rental_fee, tax_amount").eq("rental_id", rental.id).order("created_at", { ascending: false }).limit(1).maybeSingle(),
        rental.tenant_id ? db.from("tenants").select("timezone").eq("id", rental.tenant_id).maybeSingle() : Promise.resolve({ data: null, error: null }),
      ]);
      if (plan.error) throw plan.error;
      if (rows.error) throw rows.error;
      return {
        plan: (plan.data ?? null) as PlanRow | null,
        rows: (rows.data ?? []) as SplitRow[],
        request: (request.data ?? null) as RequestRow | null,
        invoice: (invoice.data ?? null) as { rental_fee: number | null; tax_amount: number | null } | null,
        timeZone: (tenant.data?.timezone as string | null) || "America/New_York",
      };
    },
    staleTime: 0,
    refetchOnWindowFocus: true,
  });
}

const STATE_WORDS: Record<SplitState, { word: string; tone: string }> = {
  paid: { word: "Paid", tone: "text-success" },
  due: { word: "Due", tone: "text-warning" },
  failed: { word: "Failed", tone: "text-destructive" },
  scheduled: { word: "To come", tone: "text-muted-foreground" },
  cancelled: { word: "Cancelled", tone: "text-muted-foreground" },
};

export function SplitPlan({ rental, mayEdit, onChanged }: { rental: RentalBits; mayEdit: boolean; onChanged: () => void }) {
  const { toast } = useToast();
  const { v2Link } = usePortalExperience();
  const { cashOnly } = useRentalCreationGate();
  const query = useSplitPlan(rental);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<null | { title: string; body: string; yes: string; run: () => Promise<void> }>(null);
  const [extending, setExtending] = useState(false);
  // "Add period" on the Management tab lands here with ?keep=1: open the dialog once, then drop the mark.
  const router = useRouter();
  const searchParams = useSearchParams();
  const asked = searchParams?.get("keep") === "1";
  useEffect(() => {
    if (!asked) return;
    setExtending(true);
    const params = new URLSearchParams(searchParams?.toString() ?? "");
    params.delete("keep");
    router.replace(`/rentals/${rental.id}?${params.toString()}`, { scroll: false });
  }, [asked]); // eslint-disable-line react-hooks/exhaustive-deps
  // The clock, read once a minute, so "2 days late" keeps up without a reload.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const data = query.data;
  const plan = data?.plan ?? null;
  const rows = data?.rows ?? [];
  const statusLc = String(rental.status ?? "").toLowerCase();
  const open = statusLc === "pending" || statusLc === "active";

  const act = async (key: string, body: Record<string, unknown>, done: string) => {
    if (busy) return;
    setBusy(key);
    try {
      const answer = await callSplit(body);
      if (!answer.ok) {
        toast({ title: "Not done", description: answer.error, variant: "destructive" });
        return;
      }
      toast({ title: done, description: cashOnly && answer.paid === false ? CASH_NOTE : answer.note });
      await query.refetch();
      onChanged();
    } finally {
      setBusy(null);
      setConfirm(null);
    }
  };

  /* ── late ─────────────────────────────────────────────────────────────── */
  const late = useMemo(() => {
    if (statusLc !== "active" || !rental.end_date || !data) return null;
    // A rental made in v1 and seen on the v2 link: nobody closes those on the day, so one
    // from May read "205 days late" with a button that billed all of it (19 Dec 2026).
    if (!plan && v2Link) return null;
    const days = lateDays(zonedMs(rental.end_date, rental.return_time, data.timeZone), now);
    if (days <= 0) return null;
    const rentalTotal = amountToCents(plan?.rental_total ?? data.invoice?.rental_fee ?? 0);
    const taxTotal = amountToCents(plan?.tax_total ?? data.invoice?.tax_amount ?? 0);
    const span = rental.start_date ? Math.max(daysBetween(rental.start_date, rental.end_date), 1) : 1;
    const rate = plan ? amountToCents(plan.daily_rate) : Math.round(rentalTotal / span);
    const charged = plan?.late_days_charged ?? 0;
    const toAdd = Math.max(days - charged, 0);
    const price = rate * toAdd;
    return { days, charged, toAdd, rate, total: price + taxAtRentalRate(price, rentalTotal, taxTotal) };
  }, [statusLc, rental.end_date, rental.return_time, rental.start_date, data, plan, now, v2Link]);

  if (!data || rental.auto_extend_enabled) return null;

  // Extra days are always a payment of their own, even when they are the only row (a rental made before plans existed).
  const isSplit = (rows.length > 1 || rows.some((r) => r.kind === "extension")) && plan?.status !== "void";
  const nextId = plan?.status === "active" ? rows.find((r) => r.state === "scheduled")?.id ?? null : null;
  // Nothing is collected on a cancelled rental, so a payment it never made is not "Due".
  const calledOff = ["cancelled", "canceled", "rejected"].includes(statusLc);
  // The daily job emails a link only when it finds no card to charge. Paying by that link saves one.
  const noCard = rows.some((r) => r.link_sent_at && r.state === "due");
  // Paid in person: there may be no card, so never promise one will be charged.
  const cardUnsure = cashOnly || noCard || plan?.pay_way === "person";
  const holding = plan?.status === "draft" && plan.pay_way === "link" && plan.hold_expires_at ? new Date(plan.hold_expires_at) : null;
  const canExtend = open && mayEdit && !!rental.end_date && plan?.status !== "draft";

  return (
    <>
      {/* How late the car is stands above every part (needs-bar.tsx). Here it is
          only about money: late days that are not on the bill yet. */}
      {late && mayEdit && late.toAdd > 0 && late.rate > 0 ? (
        <Surface className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-destructive/30 bg-destructive/[0.06] px-5 py-3">
          <p className="text-sm text-destructive">
            <span className="font-semibold">{plural(late.toAdd, "late day")}</span> not on the bill yet
            {late.charged > 0 ? ` · ${plural(late.charged, "late day")} already on the bill` : ""}
          </p>
          <Button
            size="sm"
            variant="outline"
            disabled={busy !== null}
            onClick={() => setConfirm({
                title: `Add ${plural(late.toAdd, "late day")} to the bill?`,
                body: `${usd(late.total)} at the rental's daily price of ${usd(late.rate)}, tax included. ${cashOnly ? "It stays on the bill for you to collect." : "We try the card on file. If it can't be charged, it stays on the bill for you to take another way."}`,
                yes: `Add ${usd(late.total)}`,
                run: () => act("late", { action: "late", rental_id: rental.id, days: late.days }, "Late days added"),
            })}
          >
            Add {plural(late.toAdd, "late day")} · {usd(late.total)}
          </Button>
        </Surface>
      ) : null}

      {data.request && open ? (
        <Surface className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-primary/25 bg-primary/[0.05] px-5 py-3">
          <p className="text-sm">
            <span className="font-semibold">Wants to keep the car longer</span> · until {dayWords(data.request.requested_end_date)}
            {" "}({plural(daysBetween(data.request.current_end_date, data.request.requested_end_date), "more day")})
          </p>
          {mayEdit ? (
            <span className="flex gap-2">
              <Button size="sm" disabled={busy !== null} onClick={() => setExtending(true)}>Say yes</Button>
              <Button
                size="sm"
                variant="outline"
                disabled={busy !== null}
                onClick={() => setConfirm({
                  title: "Say no to keeping the car longer?",
                  body: `The customer is emailed that the car is still due back on ${rental.end_date ? dayWords(rental.end_date) : "its return day"}.`,
                  yes: "Say no",
                  run: () => act("decline", { action: "decline", request_id: data.request!.id }, "The customer has been told"),
                })}
              >
                Say no
              </Button>
            </span>
          ) : null}
        </Surface>
      ) : null}

      {holding && open ? (
        <Surface className="shrink-0 border-amber-200 bg-amber-50 px-5 py-3">
          <p className="text-sm text-amber-900">
            <span className="font-semibold">The payment link holds this car until {format(holding, "EEE, MMM d, h:mm a")}</span>
            {" "}(or pickup, if that is sooner). Unpaid by then, the rental is cancelled and the car is free again.
          </p>
        </Surface>
      ) : null}

      {isSplit ? (
        <Surface className="shrink-0 px-6 py-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-sm font-semibold">
              Payment plan
              <span className="ml-2 font-normal text-muted-foreground max-sm:ml-0 max-sm:mt-0.5 max-sm:block max-sm:text-xs">
                {rows.length === 1 ? "for the extra days" : plan?.split_every_days ? `a payment every ${plural(plan.split_every_days, "day")}` : "paid in parts"}
                {plan?.status === "draft" ? " · starts when the first payment is in" : ""}
              </span>
            </p>
            {canExtend ? (
              <button type="button" onClick={() => setExtending(true)} className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline">
                <CalendarPlus className="size-3.5" /> Keep the car longer
              </button>
            ) : null}
          </div>
          {/* On a phone the name and its days take a line of their own, the amount and state the next. */}
          <ol className="mt-2 divide-y divide-foreground/5 max-sm:[&>li>span:first-child]:basis-full">
            {rows.map((row) => {
              const state: SplitState = calledOff && row.state !== "paid" ? "cancelled" : row.state;
              const words = STATE_WORDS[state];
              const owed = amountToCents(row.remaining_amount);
              const key = `take:${row.id}`;
              const takeable = !cashOnly && mayEdit && open && (row.id === nextId || (((row.state === "due" && !row.link_sent_at) || row.state === "failed") && (row.seq > 1 || row.kind === "extension")));
              return (
                <li key={row.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2 text-sm">
                  <span className={cn("min-w-0 flex-1", state === "cancelled" && "text-muted-foreground line-through")}>
                    {row.kind === "extension" ? "Extra days" : `Payment ${row.seq}`}
                    <span className="ml-2 text-muted-foreground">{dayWords(row.period_start)} to {dayWords(row.period_end)}</span>
                  </span>
                  <span className="tabular-nums">{usd(amountToCents(row.total_amount))}</span>
                  <span className={cn("w-40 text-right text-xs max-sm:w-auto max-sm:flex-1", words.tone)}>
                    {state === "scheduled"
                      ? `${cardUnsure ? "Due" : "Taken"} ${dayWords(row.charge_on)}`
                      : state === "failed"
                        ? row.stopped_at ? "Failed twice · stopped" : "Failed · trying again tomorrow"
                        : state === "due" && row.link_sent_at
                          ? "Due · link sent"
                          : words.word}
                  </span>
                  {takeable ? (
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 px-2.5 text-xs"
                      disabled={busy !== null}
                      onClick={() => setConfirm({
                        title: `Take ${usd(row.state === "scheduled" ? amountToCents(row.total_amount) : owed)} now?`,
                        body: `${row.label ?? `Payment ${row.seq}`}. We charge the card on file. If there is none, or it is refused, the payment stays on the bill and you can take it another way from Take a payment.`,
                        yes: "Take it now",
                        run: () => act(key, { action: "take", split_id: row.id }, "Done"),
                      })}
                    >
                      {busy === key ? <Loader2 className="size-3.5 animate-spin" /> : row.state === "scheduled" ? "Take now" : "Try the card"}
                    </Button>
                  ) : (
                    <span className="w-[4.75rem] max-sm:hidden" aria-hidden />
                  )}
                  {state === "failed" && row.last_error ? (
                    <p className="basis-full text-xs text-destructive">The bank said: {row.last_error}</p>
                  ) : null}
                </li>
              );
            })}
          </ol>
        </Surface>
      ) : canExtend ? (
        <div className="flex shrink-0 justify-end">
          <button type="button" onClick={() => setExtending(true)} className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline">
            <CalendarPlus className="size-3.5" /> Keep the car longer
          </button>
        </div>
      ) : null}

      <Dialog open={confirm !== null} onOpenChange={(next) => { if (!next && busy === null) setConfirm(null); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{confirm?.title}</DialogTitle>
            <DialogDescription>{confirm?.body}</DialogDescription>
          </DialogHeader>
          <div className="mt-2 flex justify-end gap-2 max-sm:flex-col-reverse">
            <Button variant="outline" disabled={busy !== null} onClick={() => setConfirm(null)}>Cancel</Button>
            <Button disabled={busy !== null} onClick={() => void confirm?.run()}>
              {busy !== null ? <Loader2 className="mr-1.5 size-3.5 animate-spin" /> : null}
              {confirm?.yes}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {extending && rental.end_date && !canExtend ? (
        <Dialog open onOpenChange={() => setExtending(false)}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>This rental can't be made longer here</DialogTitle>
              <DialogDescription>
                {!open
                  ? "It is over or cancelled."
                  : plan?.status === "draft"
                    ? "Its first payment is not in yet. Once it is paid, the return day can be moved later."
                    : "You can view rentals but not change them."}
              </DialogDescription>
            </DialogHeader>
            <div className="mt-2 flex justify-end">
              <Button variant="outline" onClick={() => setExtending(false)}>Close</Button>
            </div>
          </DialogContent>
        </Dialog>
      ) : null}

      {extending && rental.end_date && canExtend ? (
        <ExtendDialog
          rental={rental}
          endDate={rental.end_date}
          plan={plan}
          invoice={data.invoice}
          lastSeq={rows.reduce((max, r) => Math.max(max, r.seq), 0)}
          timeZone={data.timeZone}
          request={data.request}
          onClose={() => setExtending(false)}
          onDone={async (note) => {
            setExtending(false);
            toast({ title: "The rental is longer now", description: note });
            await query.refetch();
            onChanged();
          }}
        />
      ) : null}
    </>
  );
}

/**
 * Keep the car longer: a new return day and the price of the new days. They
 * follow the rental's own split, counted from the return day it has now.
 */
function ExtendDialog({ rental, endDate, plan, invoice, lastSeq, timeZone, request, onClose, onDone }: {
  rental: RentalBits;
  endDate: string;
  plan: PlanRow | null;
  invoice: { rental_fee: number | null; tax_amount: number | null } | null;
  lastSeq: number;
  timeZone: string;
  request: RequestRow | null;
  onClose: () => void;
  onDone: (note: string | undefined) => Promise<void>;
}) {
  const rentalTotal = amountToCents(plan?.rental_total ?? invoice?.rental_fee ?? 0);
  const taxTotal = amountToCents(plan?.tax_total ?? invoice?.tax_amount ?? 0);
  const span = rental.start_date ? Math.max(daysBetween(rental.start_date, endDate), 1) : 1;
  const rate = plan ? amountToCents(plan.daily_rate) : Math.round(rentalTotal / span);
  // A company on cash cannot be paid by card or link later, so the new days go on the bill now, as one payment.
  const { cashOnly } = useRentalCreationGate();
  const every = cashOnly || plan?.status === "void" ? null : plan?.split_every_days ?? null;

  const [newEnd, setNewEnd] = useState(request?.requested_end_date ?? addDays(endDate, every ?? 7));
  const days = Math.max(daysBetween(endDate, newEnd), 0);
  // The price of the new days: the rental's own daily price, until staff type another.
  const [typed, setTyped] = useState<string | null>(null);
  const priceText = typed ?? ((rate * days) / 100).toFixed(2);
  const rentalCents = amountToCents(priceText);
  const valid = days > 0 && /^\d+(\.\d{1,2})?$/.test(priceText.trim());
  const taxCents = taxAtRentalRate(rentalCents, rentalTotal, taxTotal);
  const periods = useMemo(
    () => {
      if (!valid) return [];
      const today = todayIn(timeZone);
      const all = extensionPeriods({ fromDate: endDate, toDate: newEnd, everyDays: every, rentalCents, taxCents, lastSeq, today });
      return cashOnly ? all.map((p) => ({ ...p, chargeOn: today })) : all;
    },
    [cashOnly, valid, endDate, newEnd, every, rentalCents, taxCents, lastSeq, timeZone],
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    if (saving || !valid) return;
    setSaving(true);
    setError(null);
    const answer = await callSplit({
      action: "extend",
      rental_id: rental.id,
      new_end: newEnd,
      request_id: request?.id ?? null,
      periods: periods.map((p) => ({ start: p.start, end: p.end, charge_on: p.chargeOn, rental: p.rentalCents / 100, tax: p.taxCents / 100 })),
    });
    setSaving(false);
    if (!answer.ok) return setError(answer.error);
    await onDone(cashOnly && answer.paid === false ? CASH_NOTE : answer.note);
  };

  return (
    <Dialog open onOpenChange={(next) => { if (!next && !saving) onClose(); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Keep the car longer</DialogTitle>
          <DialogDescription>
            Due back {dayWords(endDate)} now. The new days {every ? `are paid every ${plural(every, "day")}, like the rest of the rental` : "are one payment"}.
          </DialogDescription>
        </DialogHeader>
        <div className="mt-1 space-y-4">
          <label className="block text-sm">
            <span className="mb-1.5 block font-medium">New return day</span>
            <DateInput value={newEnd} min={addDays(endDate, 1)} onChange={(event) => { setNewEnd(event.target.value); setTyped(null); }} className={inputCls} />
          </label>
          <label className="block text-sm">
            <span className="mb-1.5 block font-medium">Price of the {days > 0 ? plural(days, "new day") : "new days"}, before tax</span>
            <input inputMode="decimal" value={priceText} onChange={(event) => setTyped(event.target.value.replace(/[^\d.]/g, ""))} className={cn(inputCls, "tabular-nums")} />
            <span className="mt-1 block text-xs text-muted-foreground">{usd(rate)} a day is this rental's own price.</span>
          </label>
          {periods.length > 0 ? (
            <ul className="space-y-1 rounded-2xl bg-muted/40 px-4 py-3 text-sm">
              {periods.map((p) => (
                <li key={p.seq} className="flex justify-between gap-4">
                  <span className="text-muted-foreground">{p.chargeOn <= todayIn(timeZone) ? "Now" : `${plan?.pay_way === "person" ? "Due" : "Taken"} ${dayWords(p.chargeOn)}`}</span>
                  <span className="tabular-nums">{usd(p.totalCents)}{p.taxCents > 0 ? <span className="text-muted-foreground"> incl. {usd(p.taxCents)} tax</span> : null}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">Pick a day after {dayWords(endDate)} and a price.</p>
          )}
          {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
        </div>
        <div className="mt-2 flex justify-end gap-2 max-sm:flex-col-reverse">
          <Button variant="outline" disabled={saving} onClick={onClose}>Cancel</Button>
          <Button disabled={saving || !valid || periods.length === 0} onClick={() => void save()}>
            {saving ? <Loader2 className="mr-1.5 size-3.5 animate-spin" /> : null}
            Move the return day to {valid ? dayWords(newEnd) : "…"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
