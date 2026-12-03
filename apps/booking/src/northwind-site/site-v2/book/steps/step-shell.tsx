"use client";

import Link from "next/link";
import { Loader2, X } from "lucide-react-nw";

import { cn } from "@nw/lib/utils";

/**
 * The frame every booking screen shares, drawn like the Drive247 signup
 * (apps/web onboarding/signup-ui.tsx): the whole window, no site header or
 * footer, a close cross in the corner, one big heading, the fields, one
 * full-width button with a quiet Back under it, and thin progress lines at the
 * bottom of the window.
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

/** The column the fields and the button sit in. */
export const FLOW_COLUMN = "mx-auto w-full max-w-[28rem]";

export function FlowFrame({ step, children }: { step: Step; children: React.ReactNode }) {
  return (
    <div className="relative flex min-h-dvh flex-col">
      <Link
        href="/"
        aria-label="Close and go to the home page"
        title="Close"
        className="absolute right-4 top-4 z-10 grid size-10 place-items-center rounded-full text-pv-muted-fg transition-colors duration-200 hover:bg-pv-fg/[0.05] hover:text-pv-fg focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-pv-primary/25 sm:right-8 sm:top-6"
      >
        <X aria-hidden className="size-5" strokeWidth={1.75} />
      </Link>
      {/* Short screens sit in the middle of the window, long ones start near the top. */}
      <main className="flex flex-1 flex-col px-5 pb-6 pt-16 sm:px-8 sm:pt-20">
        <div className="my-auto w-full">{children}</div>
      </main>
      <StepLines step={step} />
    </div>
  );
}

/** One short line per step, the current one longer and in the accent. */
function StepLines({ step }: { step: Step }) {
  const current = STEP_ORDER.indexOf(step);
  return (
    <div className="flex justify-center pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-2">
      <div
        role="progressbar"
        aria-valuemin={1}
        aria-valuemax={STEP_ORDER.length}
        aria-valuenow={current + 1}
        aria-label={`Step ${current + 1} of ${STEP_ORDER.length}: ${STEP_NAMES[step]}`}
        className="flex items-center gap-1.5"
      >
        {STEP_ORDER.map((key, i) => (
          <span
            key={key}
            aria-hidden
            className={cn(
              "h-[3px] rounded-full transition-all duration-500 ease-out motion-reduce:transition-none",
              i === current ? "w-9 bg-pv-primary" : i < current ? "w-5 bg-pv-primary/40" : "w-5 bg-pv-fg/[0.12]",
            )}
          />
        ))}
      </div>
    </div>
  );
}

/** The signup's heading: display size, medium weight, tight, centred. */
export function StepHeading({ title, lead }: { title: React.ReactNode; lead?: React.ReactNode }) {
  return (
    <header className="mx-auto flex max-w-3xl flex-col items-center gap-3 text-center">
      <h1 className="max-w-[22ch] text-balance text-[clamp(26px,7vw,30px)] font-medium leading-[1.06] tracking-[-0.032em] text-pv-fg sm:text-[clamp(2.25rem,5vw,3.5rem)] sm:[@media(max-height:760px)]:text-[clamp(1.9rem,4vw,2.75rem)]">
        {title}
      </h1>
      {lead ? <p className="max-w-[52ch] text-pretty text-[15px] leading-relaxed text-pv-muted-fg">{lead}</p> : null}
    </header>
  );
}

export interface StepAction {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  busy?: boolean;
}

export const PRIMARY_BUTTON =
  "inline-flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-pv-primary px-7 text-[15px] font-semibold text-pv-primary-fg transition-[background-color,transform] duration-200 ease-out hover:bg-pv-primary-hover active:translate-y-px focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-pv-primary/30 disabled:cursor-not-allowed disabled:bg-pv-primary/25 motion-reduce:transition-none";

export const QUIET_LINK =
  "cursor-pointer rounded-full text-[14px] text-pv-muted-fg underline-offset-4 transition-colors duration-200 hover:text-pv-fg focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-pv-primary/25";

/**
 * Under a screen's fields: what is chosen so far in one quiet line, the one
 * way on as a full-width pill, why it is off when it is, and Back.
 */
export function StepActions({
  onBack,
  summary,
  note,
  action,
  className,
  sticky = false,
}: {
  onBack?: () => void;
  summary?: React.ReactNode;
  note?: React.ReactNode;
  action: StepAction;
  className?: string;
  /** Rides the bottom of the window over a long list, on a soft fade (no line). */
  sticky?: boolean;
}) {
  return (
    <div
      className={cn(
        FLOW_COLUMN,
        "mt-9 flex flex-col items-stretch gap-3",
        sticky && "sticky bottom-0 z-10 mt-4 max-w-none bg-gradient-to-t from-pv-bg from-60% to-transparent pb-3 pt-8 [&>*]:mx-auto [&>*]:w-full [&>*]:max-w-[28rem]",
        className,
      )}
    >
      {summary ? <div className="text-center text-[13px] leading-snug text-pv-muted-fg">{summary}</div> : null}
      <button type="button" onClick={action.onClick} disabled={action.disabled || action.busy} className={PRIMARY_BUTTON}>
        {action.busy ? <Loader2 aria-hidden className="size-4 animate-spin motion-reduce:animate-none" /> : null}
        {action.label}
      </button>
      {note ? (
        <p role="status" className="text-center text-[12.5px] leading-snug text-pv-muted-fg">
          {note}
        </p>
      ) : null}
      {onBack ? (
        <div className="flex justify-center">
          <button type="button" onClick={onBack} className={cn(QUIET_LINK, "px-2 py-1")}>
            Back
          </button>
        </div>
      ) : null}
    </div>
  );
}

/** A plain message in place of a screen that cannot show yet. */
export function StepNotice({ title, body, action }: { title: string; body: string; action?: { label: string; onClick: () => void } }) {
  return (
    <div className={cn(FLOW_COLUMN, "text-center")}>
      <p className="text-[17px] font-semibold text-pv-fg">{title}</p>
      <p className="mt-1.5 text-[14px] leading-relaxed text-pv-muted-fg">{body}</p>
      {action ? (
        <button type="button" onClick={action.onClick} className={cn(PRIMARY_BUTTON, "mt-6")}>
          {action.label}
        </button>
      ) : null}
    </div>
  );
}
