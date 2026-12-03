"use client";

import { ArrowLeft, ArrowRight, Loader2 } from "lucide-react-nw";

import { cn } from "@nw/lib/utils";

/**
 * The frame every booking screen shares: thin progress lines, one heading and
 * one line under it, the screen itself in a centred column, and a bar along
 * the bottom with Back, the trip so far and the one way on. Modelled on the
 * signup on drive-247.com: one question per screen, nothing else loud.
 */

export const STEP_ORDER = ["when", "where", "car", "extras", "pay"] as const;
export type Step = (typeof STEP_ORDER)[number];

const STEP_NAMES: Record<Step, string> = {
  when: "When",
  where: "Where",
  car: "Car",
  extras: "Extras",
  pay: "Pay",
};

export function StepProgress({ step }: { step: Step }) {
  const index = STEP_ORDER.indexOf(step);
  return (
    <div className="flex justify-center">
      <p className="sr-only">
        Step {index + 1} of {STEP_ORDER.length}: {STEP_NAMES[step]}
      </p>
      <ol aria-hidden className="flex w-full max-w-[240px] gap-1.5">
        {STEP_ORDER.map((key, i) => (
          <li
            key={key}
            className={cn(
              "h-1 flex-1 rounded-full transition-colors duration-300 motion-reduce:transition-none",
              i <= index ? "bg-pv-primary" : "bg-pv-border",
            )}
          />
        ))}
      </ol>
    </div>
  );
}

export function StepHeading({ title, lead }: { title: React.ReactNode; lead?: React.ReactNode }) {
  return (
    <header className="mx-auto mt-7 max-w-2xl text-center sm:mt-10">
      <h1 className="text-balance text-[26px] font-bold leading-[1.08] tracking-[-0.035em] text-pv-fg sm:text-[40px]">{title}</h1>
      {lead ? <p className="mx-auto mt-2.5 max-w-[52ch] text-pretty text-[15px] leading-relaxed text-pv-muted-fg">{lead}</p> : null}
    </header>
  );
}

export interface StepAction {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  busy?: boolean;
}

/**
 * The bar at the foot of every screen. Sticky, so it rides the bottom of the
 * window while the screen scrolls and parks above the site footer at the end.
 */
export function StepBar({
  onBack,
  summary,
  note,
  action,
}: {
  onBack?: () => void;
  /** The trip so far, one or two short lines. */
  summary?: React.ReactNode;
  /** Why the button is dead, or a word from the last try. */
  note?: React.ReactNode;
  action: StepAction;
}) {
  return (
    <div className="sticky bottom-0 z-20 -mx-4 mt-10 border-t border-pv-border bg-pv-bg/95 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur-sm md:-mx-6 md:px-6">
      <div className="mx-auto w-full max-w-3xl">
        {note ? (
          <p role="status" className="mb-2 text-center text-[12px] leading-snug text-pv-muted-fg sm:text-left">
            {note}
          </p>
        ) : null}
        <div className="flex items-center gap-3">
          {onBack ? (
            <button
              type="button"
              onClick={onBack}
              aria-label="Back"
              title="Back"
              className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full text-pv-fg ring-1 ring-pv-border transition-colors duration-200 hover:bg-pv-muted focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-pv-primary/30 motion-reduce:transition-none"
            >
              <ArrowLeft aria-hidden className="size-4" strokeWidth={2} />
            </button>
          ) : null}
          <div className="min-w-0 flex-1 text-[12.5px] leading-snug text-pv-muted-fg">{summary}</div>
          <button
            type="button"
            onClick={action.onClick}
            disabled={action.disabled || action.busy}
            className="inline-flex h-11 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-full bg-pv-primary px-5 text-[15px] font-semibold text-pv-primary-fg transition-[transform,opacity] duration-200 ease-out hover:scale-[1.015] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:scale-100 motion-reduce:transition-none sm:px-7"
          >
            {action.busy ? <Loader2 aria-hidden className="size-4 animate-spin motion-reduce:animate-none" /> : null}
            {action.label}
            {!action.busy ? <ArrowRight aria-hidden className="size-4" strokeWidth={2.25} /> : null}
          </button>
        </div>
      </div>
    </div>
  );
}

/** A plain message in place of a screen that cannot show yet. */
export function StepNotice({ title, body, action }: { title: string; body: string; action?: { label: string; onClick: () => void } }) {
  return (
    <div className="mx-auto max-w-md rounded-2xl border border-pv-border bg-pv-card px-6 py-10 text-center">
      <p className="text-[16px] font-semibold text-pv-fg">{title}</p>
      <p className="mt-1.5 text-[14px] text-pv-muted-fg">{body}</p>
      {action ? (
        <button
          type="button"
          onClick={action.onClick}
          className="mt-4 h-10 cursor-pointer rounded-full bg-pv-muted px-5 text-[13px] font-semibold text-pv-fg hover:bg-pv-tint"
        >
          {action.label}
        </button>
      ) : null}
    </div>
  );
}
