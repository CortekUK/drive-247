"use client";

/** The Rentals tab: one table, and what staff thought of the customer under it. */

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import {
  ListBody,
  ListCell,
  ListHead,
  ListRow,
  ListStatusText,
  ListTable,
  ListTableHeader,
  useProgressiveRows,
} from "@/components/shared/list-table-v2";
import { Button } from "@/components/ui-v2/button";
import { useTenant } from "@/contexts/TenantContext";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { Fold } from "./customer-parts";
import type { TabProps } from "./customer-view";
import { moneyIn, reviewAverage } from "./derive";
import { EmptyHint, fmtDate, type Drift } from "./kit";
import type { Rental } from "./types";

const TONE: Record<Rental["status"], "success" | "warning" | "danger" | "muted"> = {
  Active: "success",
  Completed: "muted",
  Cancelled: "danger",
  Pending: "warning",
  Upcoming: "warning",
};

/** "Jan 21 – Jan 22, 2027": the year once when both days share it. */
function shortDates(start: string | null | undefined, end: string | null | undefined) {
  const from = fmtDate(start);
  if (!end) return from;
  const to = fmtDate(end);
  return `${from.slice(-6) === to.slice(-6) ? from.slice(0, -6) : from} – ${to}`;
}

export function TabRentals({
  c,
  canEdit,
  currency,
  showAmounts,
  reviewDrift,
}: TabProps & { showAmounts: boolean; reviewDrift: Drift[] }) {
  const router = useRouter();
  const money = moneyIn(currency);
  const rows = useProgressiveRows(c.rentals, c.id);

  return (
    <div className="space-y-4">
      {c.rentals.length === 0 ? (
        <EmptyHint>No rentals yet.</EmptyHint>
      ) : (
        <div data-tour="customer-rentals">
        <ListTable rows={rows} minWidth="min-w-0 md:min-w-[620px]">
          <ListTableHeader>
            <ListHead className={showAmounts ? "w-[46%] md:w-[36%]" : "w-[66%] md:w-[42%]"}>Car</ListHead>
            <ListHead className={cn("max-md:hidden", showAmounts ? "w-[32%]" : "w-[36%]")}>Dates</ListHead>
            <ListHead className={showAmounts ? "w-[26%] md:w-[16%]" : "w-[34%] md:w-[22%]"}>Status</ListHead>
            {showAmounts && <ListHead className="w-[28%] text-right md:w-[16%]">Total</ListHead>}
          </ListTableHeader>
          <ListBody>
            {rows.visible.map((r) => (
              <ListRow key={r.id} data-tour="customer-rental-row" onOpen={() => router.push(`/rentals/${r.id}`)}>
                <ListCell>
                  <span className="block truncate font-medium text-foreground">{r.vehicle}</span>
                  <span className="block truncate text-xs text-muted-foreground">{r.reg}</span>
                  {/* On a phone the dates sit here, so the status and the total are on the screen. */}
                  <span className="mt-0.5 block whitespace-normal text-xs text-muted-foreground md:hidden">{shortDates(r.start, r.end)}</span>
                </ListCell>
                <ListCell className="max-md:hidden">
                  {fmtDate(r.start)}
                  {r.end && ` – ${fmtDate(r.end)}`}
                </ListCell>
                <ListCell>
                  <ListStatusText tone={TONE[r.status]}>{r.status}</ListStatusText>
                </ListCell>
                {showAmounts && (
                  <ListCell className="text-right tabular-nums max-md:pl-0">
                    {money(r.total)}
                    {r.outstanding > 0 && <span className="block text-xs text-warning">{money(r.outstanding)} owed</span>}
                  </ListCell>
                )}
              </ListRow>
            ))}
          </ListBody>
        </ListTable>
        </div>
      )}

      <Rating c={c} canEdit={canEdit} drift={reviewDrift} />
    </div>
  );
}

/** Staff's own rating, left after each rental. The customer never sees it. */
function Rating({ c, canEdit, drift }: Pick<TabProps, "c" | "canEdit"> & { drift: Drift[] }) {
  const rewrite = useRewriteSummary(c.id);
  const n = c.reviews.length;
  if (n === 0) return null;
  return (
    <Fold
      title="Staff rating"
      tour="customer-reviews"
      note={
        <span className="tabular-nums">
          {reviewAverage(c).toFixed(1)} / 10 · {n} review{n === 1 ? "" : "s"}
        </span>
      }
    >
      <div className="space-y-4">
        <p className="text-xs text-muted-foreground">Only your staff see this.</p>
        {c.summary && (
          <div>
            <p className="text-sm">{c.summary.text}</p>
            {drift.length > 0 && (
              <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-warning">
                Written before the newest review.
                {canEdit && (
                  <Button variant="outline" size="sm" disabled={rewrite.isPending} onClick={() => rewrite.mutate()}>
                    Write it again
                  </Button>
                )}
              </p>
            )}
          </div>
        )}
        <ul className="divide-y divide-foreground/5">
          {c.reviews.map((r) => (
            <li key={r.id} className="flex gap-4 py-3 text-sm">
              <span className="w-12 shrink-0 font-medium tabular-nums">{r.rating} / 10</span>
              <div className="min-w-0 flex-1">
                <p className="[overflow-wrap:anywhere]">{r.comment || "No comment."}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {[r.tags.join(", "), r.by, fmtDate(r.at), r.rentalRef].filter(Boolean).join(" · ")}
                </p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </Fold>
  );
}

function useRewriteSummary(customerId: string) {
  const { tenant } = useTenant();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: async () => {
      const { error } = await supabase.functions.invoke("generate-review-summary", {
        body: { customerId, tenantId: tenant!.id },
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["customer-review-summary"] });
      toast({ title: "Summary written again", description: "It now covers every review." });
    },
    onError: (e: any) => toast({ title: "Could not write the summary", description: e.message, variant: "destructive" }),
  });
}
