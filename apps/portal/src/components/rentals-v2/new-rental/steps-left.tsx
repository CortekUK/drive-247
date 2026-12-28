"use client";

/**
 * What is left before pickup: the customer's own list (ID, protection,
 * agreement), on the same rental in the portal, with one button for the next
 * step. The button opens the stage where staff already do that step.
 *
 * Where each step has got to is the server's answer, the same one the customer
 * sees. Nothing shows once it is all done, or after the car has gone out.
 */

import { useQuery } from "@tanstack/react-query";
import { fetchStaffBookingSteps, nextStep, type BookingStepKey } from "@nw/site-v2/book-simple/api";
import { STEP_NAMES, StepMark, stateWords } from "@nw/site-v2/book-simple/step-marks";
import { Button } from "@/components/ui-v2/button";
import { useManagerPermissions } from "@/hooks/use-manager-permissions";
import { useTenant } from "@/contexts/TenantContext";
import { cn } from "@/lib/utils";
import type { StageId } from "../rental-detail/stages";
import { useStaffFlow } from "./staff-flow";

const STAGE_OF: Record<BookingStepKey, StageId> = { id: "customer", protection: "insurance", agreement: "agreement", card: "payments" };

export function StepsLeft({ rentalId, stage, onStage }: { rentalId: string; stage: StageId; onStage: (stage: StageId) => void }) {
  const { tenant } = useTenant();
  const on = useStaffFlow();
  const { canSeePayments } = useManagerPermissions();
  const { data, isPending } = useQuery({
    queryKey: ["staff-booking-steps", rentalId],
    queryFn: () => fetchStaffBookingSteps(tenant!.id, rentalId),
    enabled: on && !!tenant?.id,
    // The customer does these from their own phone.
    refetchInterval: 20_000,
    refetchOnWindowFocus: true,
    staleTime: 0,
  });
  // Hold the bar's place while the answer loads, so the stage below does not
  // jump down under the pointer when it arrives (feat-031 issue 3).
  if (on && tenant?.id && isPending) {
    return <div aria-hidden="true" className="mb-4 h-[62px] shrink-0 animate-pulse rounded-3xl bg-card ring-1 ring-foreground/5 dark:ring-foreground/10" />;
  }
  if (!data?.ok || !data.paid || data.cancelled || !data.canCancel || data.steps.every((step) => step.state === "done")) return null;

  const next = nextStep(data.steps);
  return (
    <section
      aria-label="What is left before pickup"
      className="mb-4 flex shrink-0 flex-wrap items-center gap-x-6 gap-y-3 rounded-3xl bg-card px-5 py-3.5 ring-1 ring-foreground/5 dark:ring-foreground/10"
    >
      <ol className="flex min-w-0 flex-1 flex-wrap items-center gap-x-6 gap-y-2.5">
        {data.steps.map((step, index) => (
          <li key={step.key} className="flex items-center gap-2.5">
            <StepMark state={step.state} number={index + 1} active={step.key === next} />
            <span className="leading-tight">
              <span className={cn("block text-[14px] font-medium", step.state === "locked" && "text-muted-foreground")}>{STEP_NAMES[step.key]}</span>
              <span className="block text-[12px] text-muted-foreground empty:hidden">{stateWords(step.key, step.state, data.coverPaid)}</span>
            </span>
          </li>
        ))}
      </ol>
      {next && STAGE_OF[next] !== stage && (next !== "card" || canSeePayments) ? (
        <Button className="h-9 shrink-0 rounded-full px-5 max-sm:w-full" onClick={() => onStage(STAGE_OF[next])}>
          {next === "card" ? STEP_NAMES.card : `Continue to ${next === "id" ? "ID verification" : STEP_NAMES[next].toLowerCase()}`}
        </Button>
      ) : null}
    </section>
  );
}
