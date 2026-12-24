"use client";

/**
 * "39 rentals ended more than a week ago and are still open" on the v2 rentals
 * page, and the dialog that closes them together.
 *
 * Only the plain ones are ticked: nothing owed, no deposit waiting, and no car
 * that was handed over and never marked as back. The rest say why and are the
 * owner's own choice; one with a deposit still held has to be opened, because
 * closing it here would leave the customer's money where it is.
 */

import { useMemo, useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { CalendarCheck } from "lucide-react";
import { Button } from "@/components/ui-v2/button";
import { Checkbox } from "@/components/ui-v2/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  PHONE_FORM_DIALOG,
} from "@/components/ui-v2/dialog";
import { useTenant } from "@/contexts/TenantContext";
import { useAuditLog } from "@/hooks/use-audit-log";
import { useFinishedRentals, type FinishedRental } from "@/hooks/use-finished-rentals";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { formatCurrency } from "@/lib/format-utils";
import { cn } from "@/lib/utils";
import { fmtDate } from "./rental-detail/_kit";

const plain = (r: FinishedRental) => !r.blocked && !r.caution && r.owed === 0;
const count = (n: number) => `${n} ${n === 1 ? "rental" : "rentals"}`;

export function CloseFinishedRentals() {
  const { data: rentals } = useFinishedRentals();
  const [open, setOpen] = useState(false);
  if (!rentals?.length) return null;
  return (
    <>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border bg-card px-4 py-3" data-finished-rentals>
        <CalendarCheck aria-hidden className="size-4 shrink-0 text-muted-foreground" />
        <p className="min-w-0 flex-1 basis-60 text-sm">
          {count(rentals.length)} ended more than a week ago and {rentals.length === 1 ? "is" : "are"} still open.
        </p>
        <Button size="sm" variant="outline" onClick={() => setOpen(true)} className="max-sm:w-full">
          Close finished rentals
        </Button>
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        {open ? <FinishedDialog rentals={rentals} onDone={() => setOpen(false)} /> : null}
      </Dialog>
    </>
  );
}

function FinishedDialog({ rentals, onDone }: { rentals: FinishedRental[]; onDone: () => void }) {
  const { tenant } = useTenant();
  const { toast } = useToast();
  const { logAction } = useAuditLog();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [picked, setPicked] = useState(() => new Set(rentals.filter(plain).map((r) => r.id)));
  // The ready ones first, then the ones that need a look.
  const rows = useMemo(() => [...rentals].sort((a, b) => Number(plain(b)) - Number(plain(a))), [rentals]);
  const money = (n: number) => formatCurrency(n, tenant?.currency_code || "USD");
  const unready = rentals.filter((r) => !plain(r)).length;
  const chosen = rentals.filter((r) => picked.has(r.id) && !r.blocked);
  const stillOwed = chosen.reduce((sum, r) => sum + r.owed, 0);

  const toggle = (id: string) =>
    setPicked((before) => {
      const next = new Set(before);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  const close = async () => {
    if (!tenant?.id || busy || chosen.length === 0) return;
    setBusy(true);
    let closed = 0;
    for (const r of chosen) {
      // One at a time, and only if it is still open: one refusal must not stop the rest.
      const { data, error } = await supabase
        .from("rentals")
        .update({ status: "Closed", updated_at: new Date().toISOString() })
        .eq("id", r.id)
        .eq("tenant_id", tenant.id)
        .in("status", ["Pending", "Active"])
        .select("id");
      if (error || !data?.length) continue;
      closed += 1;
      void logAction({
        action: "rental_closed",
        entityType: "rental",
        entityId: r.id,
        details: { rental_number: r.number, end_date: r.endDate, from: r.status, owed: r.owed, via: "close_finished_rentals" },
      });
    }
    await queryClient.invalidateQueries();
    setBusy(false);
    const missed = chosen.length - closed;
    toast({
      title: closed > 0 ? `${count(closed)} closed` : "Nothing was closed",
      description: missed > 0 ? `${count(missed)} could not be closed. Open ${missed === 1 ? "it" : "them"} to see why.` : undefined,
      variant: missed > 0 ? "destructive" : undefined,
    });
    onDone();
  };

  return (
    <DialogContent className={cn("flex max-h-[85vh] flex-col sm:max-w-xl", PHONE_FORM_DIALOG)}>
      <DialogHeader>
        <DialogTitle>Close finished rentals</DialogTitle>
        <DialogDescription>
          The ticked ones owe nothing and have no deposit waiting. {unready > 0 ? `${unready} more, at the end of the list, need a look first. ` : ""}A
          customer with an account will see their rental as completed.
        </DialogDescription>
      </DialogHeader>
      <ul className="-mx-1 min-h-0 flex-1 divide-y divide-foreground/5 overflow-y-auto px-1">
        {rows.map((r) => {
          const note = r.blocked ?? [r.owed > 0 ? `${money(r.owed)} still owed` : null, r.caution].filter(Boolean).join(" · ");
          return (
            <li key={r.id} className="flex items-start gap-3 py-2.5">
              <Checkbox
                id={`finished-${r.id}`}
                className="mt-0.5"
                checked={picked.has(r.id) && !r.blocked}
                disabled={!!r.blocked || busy}
                onCheckedChange={() => toggle(r.id)}
              />
              <label htmlFor={`finished-${r.id}`} className={cn("min-w-0 flex-1 text-sm", !r.blocked && "cursor-pointer")}>
                <span className="block truncate font-medium">{r.customer}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {r.car} · ended {fmtDate(r.endDate)}
                </span>
                {note ? <span className="mt-0.5 block text-xs text-warning">{note}</span> : null}
              </label>
              <Link
                href={`/rentals/${r.id}`}
                className="shrink-0 text-xs font-medium text-primary underline-offset-2 hover:underline"
                aria-label={`Open ${r.number}, ${r.customer}`}
              >
                Open
              </Link>
            </li>
          );
        })}
      </ul>
      {stillOwed > 0 ? (
        <p className="text-xs text-muted-foreground">
          {money(stillOwed)} stays owed by the customers after closing. Nothing is charged and nothing is written off.
        </p>
      ) : null}
      <DialogFooter>
        <Button variant="outline" onClick={onDone} disabled={busy}>
          Not now
        </Button>
        <Button onClick={close} disabled={busy || chosen.length === 0}>
          {busy ? "Closing" : `Close ${count(chosen.length)}`}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}
