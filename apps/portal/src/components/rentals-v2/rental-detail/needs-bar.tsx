"use client";

/**
 * What this rental needs, above every part of the page (feat-044 spec 02): a car
 * that is not back, money still owed. Drawn only when there is something to do.
 *
 * It used to be inside Payments alone, so on the other seven parts nothing said
 * the car was 27 days late. The buttons only open the part where it is done.
 */

import { format, parseISO } from "date-fns";
import { Button } from "@/components/ui-v2/button";
import { cn } from "@/lib/utils";
import { lateWords } from "../rental-late";
import type { StageId } from "./stages";
import type { RentalDetailV2 } from "./use-rental-detail-v2";
import type { RentalAnswers } from "./use-rental-answers";
import { usd } from "./payments-model";

const TONE: Record<string, string> = {
  success: "text-success",
  warning: "text-warning",
  primary: "text-primary dark:text-[hsl(var(--v2-link,var(--primary)))]",
  destructive: "text-destructive",
  muted: "text-muted-foreground",
};
export const statusToneClass = (tone: string) => TONE[tone] ?? TONE.muted;

export function NeedsBar({
  detail,
  answers,
  stage,
  onStage,
  onTakePayment,
  readOnly,
}: {
  detail: RentalDetailV2;
  answers: RentalAnswers | null;
  stage: StageId;
  onStage: (stage: StageId) => void;
  /** Opens Payments with the payment window already up, so it is one press. */
  onTakePayment: () => void;
  readOnly: boolean;
}) {
  const late = answers?.daysLate ?? 0;
  const owed = answers?.money?.state === "owed" ? answers.money.cents : 0;
  if (!answers || detail.status.value === "draft" || (late === 0 && owed === 0)) return null;

  const due = detail.rental.end_date ? `due back ${format(parseISO(String(detail.rental.end_date).slice(0, 10)), "MMM d")}` : null;
  const take = !readOnly && owed > 0 && stage !== "payments";
  const back = !readOnly && late > 0 && stage !== "handover";
  return (
    <section
      aria-label="What this rental needs"
      className={cn(
        "mb-4 flex shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-3 rounded-3xl bg-card px-4 py-3 ring-1 ring-inset",
        late > 0 ? "ring-destructive/30" : "ring-foreground/5 dark:ring-foreground/10",
      )}
    >
      <p className="min-w-0 text-sm">
        {late > 0 && (
          <>
            <span className="font-semibold text-destructive">{lateWords(late)}</span>
            {due && <span className="text-muted-foreground"> · {due}</span>}
          </>
        )}
        {owed > 0 && (
          <>
            {late > 0 && <span className="text-muted-foreground"> · </span>}
            <span className="font-semibold tabular-nums">{usd(owed)} owed</span>
          </>
        )}
      </p>
      {(take || back) && (
        <div className="flex gap-2 max-sm:w-full max-sm:[&>*]:flex-1">
          {take && (
            <Button variant={back && answers.pickupRecorded ? "outline" : "default"} className="h-9 rounded-full px-3.5" onClick={onTakePayment}>
              Take a payment
            </Button>
          )}
          {back && (
            <Button
              // With no pickup recorded, Handover waits for the money: payment first.
              variant={take && !answers.pickupRecorded ? "outline" : "default"}
              className="h-9 rounded-full px-3.5"
              onClick={() => onStage("handover")}
            >
              {/* With no pickup written down, Handover asks for that first, so
                  "Mark as returned" would open a page that cannot do it yet. */}
              {answers.pickupRecorded ? "Mark as returned" : "Go to Handover"}
            </Button>
          )}
        </div>
      )}
    </section>
  );
}

/**
 * Phones have no left list, so the page itself says which rental this is. A late
 * one is left to the bar right under it, which says how late.
 */
export function PhoneHeading({ detail, answers }: { detail: RentalDetailV2; answers: RentalAnswers | null }) {
  const status = answers && answers.daysLate === 0 ? answers.status : null;
  return (
    <div className="mb-3 shrink-0 md:hidden">
      <p className="truncate font-heading text-xl font-extrabold tracking-tight">{detail.rentalNumber ?? "New rental"}</p>
      <p className="flex min-w-0 items-baseline gap-1.5 text-sm text-muted-foreground">
        {detail.customerName && (
          <>
            <span className="min-w-0 truncate">{detail.customerName}</span>
            {status && <span aria-hidden>·</span>}
          </>
        )}
        {status && <span className={cn("shrink-0 font-medium", statusToneClass(status.tone))}>{status.text}</span>}
      </p>
    </div>
  );
}
