"use client";

/**
 * The customer asked to cancel (`rentals.cancellation_requested`).
 *
 * The rentals list said so but the rental itself did not, so staff who opened it
 * saw neither the request nor whether a refund was asked for. Nothing is
 * cancelled here: the button opens Payments, where "Cancel rental" already is.
 */

import { XCircle } from "lucide-react";
import { useManagerPermissions } from "@/hooks/use-manager-permissions";
import { Button } from "@/components/ui-v2/button";
import type { StageId } from "./stages";
import type { RentalRow } from "./use-rental-detail-v2";

export function CancelRequestedBar({ rental, stage, onStage }: { rental: RentalRow; stage: StageId; onStage: (stage: StageId) => void }) {
  const { canSeePayments } = useManagerPermissions();
  const status = String(rental.status ?? "").toLowerCase();
  if (rental.cancellation_requested !== true || (status !== "pending" && status !== "active")) return null;
  const note = String(rental.cancellation_reason ?? "").trim();
  return (
    <section
      aria-label="Cancellation requested"
      className="mb-4 flex shrink-0 flex-wrap items-center gap-x-4 gap-y-3 rounded-3xl bg-card px-5 py-3.5 ring-1 ring-red-500/30"
    >
      <XCircle aria-hidden className="size-5 shrink-0 text-red-600 dark:text-red-400" />
      <div className="min-w-0 flex-1 leading-tight">
        <p className="text-[14px] font-medium text-red-600 dark:text-red-400">The customer asked to cancel</p>
        {note ? <p className="mt-1 break-words text-[12px] text-muted-foreground">{note}</p> : null}
      </div>
      {stage !== "payments" && canSeePayments ? (
        <Button variant="outline" className="h-9 shrink-0 rounded-full px-5 max-sm:w-full" onClick={() => onStage("payments")}>
          Go to Payments
        </Button>
      ) : null}
    </section>
  );
}
