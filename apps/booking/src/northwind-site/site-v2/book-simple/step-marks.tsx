import { Check, Clock } from "lucide-react-nw";

import { cn } from "@nw/lib/utils";

import type { BookingStepKey, BookingStepState } from "./api";

/**
 * The steps left after paying, named and marked one way: on the customer's
 * rental page and on the same rental in the portal.
 */
export const STEP_NAMES: Record<BookingStepKey, string> = {
  id: "ID verification",
  protection: "Protection",
  agreement: "Agreement",
  card: "Add a card",
};

export function stateWords(key: BookingStepKey, state: BookingStepState, coverPaid: boolean): string {
  if (state === "done") return "Done";
  if (state === "checking") return key !== "protection" ? "Being checked" : coverPaid ? "Paid, being set up" : "Sent, being checked";
  if (state === "failed") return "Needs another try";
  return "";
}

export function StepMark({ state, number, active }: { state: BookingStepState; number: number; active: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        "grid size-7 shrink-0 place-items-center rounded-full text-[13px] font-semibold",
        state === "done"
          ? "bg-pv-success text-white"
          : state === "checking"
            ? "bg-pv-warning-light text-pv-warning"
            : active
              ? "bg-pv-primary text-pv-primary-fg"
              : "bg-pv-fg/[0.07] text-pv-muted-fg",
      )}
    >
      {state === "done" ? <Check className="size-4" strokeWidth={2.75} /> : state === "checking" ? <Clock className="size-4" /> : number}
    </span>
  );
}
