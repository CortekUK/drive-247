"use client";

/**
 * Split payments on the pay screen (feat-033).
 *
 * A customer sees the plan the company set: what is taken today and each later
 * payment with its day, and one quiet link to pay everything now instead.
 * Staff (the portal's New Rental) get the company's two settings filled in and
 * may change them for the rental they are making; the amounts follow at once.
 */
import { useState } from "react";

import { cn } from "@nw/lib/utils";
import { MAX_EVERY_DAYS, MIN_EVERY_DAYS, cleanEveryDays, type SplitSchedule } from "@nw/lib/split/split-rules";

import { FLOW_INPUT } from "../book/steps/flow-fields";
import { QUIET_LINK } from "../book/steps/step-shell";
import { prettyDate } from "../book/trip-calendar";

/** How this booking is being paid, and the way to change it. Held above the card form, which is rebuilt for each amount. */
export interface PayPlan {
  schedule: SplitSchedule;
  /** Days between payments in force now; null when everything is paid at once. */
  everyDays: number | null;
  /** The company's own setting; null when Split payments is off for it. */
  companyEvery: number | null;
  setEveryDays: (next: number | null) => void;
}

/** "Today $470.00", then each later payment and its day. Nothing when it is all paid at once. */
export function PlanLines({ plan, formatCurrency, keepsCard, className }: {
  plan: PayPlan;
  formatCurrency: (amount: number) => string;
  /** False for a company that cannot keep a card: each later payment is asked for by a link. */
  keepsCard: boolean;
  className?: string;
}) {
  const { schedule } = plan;
  if (!schedule.split) return null;
  const later = schedule.periods.slice(1);
  return (
    <section aria-label="Payment plan" className={cn("rounded-2xl bg-pv-primary/[0.05] px-4 py-3.5", className)}>
      <p className="text-[13.5px] font-semibold text-pv-fg">
        {schedule.periods.length} payments, one every {schedule.everyDays} {schedule.everyDays === 1 ? "day" : "days"}
      </p>
      <ol className="mt-2 space-y-1.5 text-[13.5px]">
        <li className="flex items-baseline justify-between gap-4">
          <span className="font-medium text-pv-fg">Today</span>
          <span className="font-semibold tabular-nums text-pv-fg">{formatCurrency(schedule.firstTotalCents / 100)}</span>
        </li>
        {later.map((period) => (
          <li key={period.seq} className="flex items-baseline justify-between gap-4">
            <span className="text-pv-muted-fg">{prettyDate(period.chargeOn)}</span>
            <span className="tabular-nums text-pv-fg">{formatCurrency(period.totalCents / 100)}</span>
          </li>
        ))}
      </ol>
      <p className="mt-2.5 text-[12.5px] leading-relaxed text-pv-muted-fg">
        {keepsCard
          ? "Each later payment is taken from this card the day before the days it covers."
          : "We'll email a link to pay each later payment the day before the days it covers."}
      </p>
    </section>
  );
}

/** Under the Pay button, for a customer: pay everything now, or go back to the plan. */
export function PayAllLink({ plan, disabled }: { plan: PayPlan; disabled: boolean }) {
  // Only where the company splits, and only for a rental long enough to be split.
  if (plan.companyEvery === null) return null;
  if (plan.everyDays === null) {
    return (
      <button type="button" disabled={disabled} onClick={() => plan.setEveryDays(plan.companyEvery)} className={cn(QUIET_LINK, "px-2 py-1 text-pv-primary disabled:opacity-40")}>
        Pay in parts instead
      </button>
    );
  }
  if (!plan.schedule.split) return null;
  return (
    <button type="button" disabled={disabled} onClick={() => plan.setEveryDays(null)} className={cn(QUIET_LINK, "px-2 py-1 text-pv-primary disabled:opacity-40")}>
      Pay all now instead
    </button>
  );
}

const QUICK: readonly number[] = [7, 14, 30];

/**
 * Staff only. The company's two settings, for this one rental: on or off, and
 * the days between payments. Nothing is saved to Settings from here.
 */
export function StaffSplitControl({ plan, days, disabled }: { plan: PayPlan; days: number; disabled: boolean }) {
  const on = plan.everyDays !== null;
  // What is typed, kept as text so the field can be emptied while typing.
  const [typed, setTyped] = useState(String(plan.everyDays ?? plan.companyEvery ?? 30));
  const every = cleanEveryDays(typed);
  const setDays = (value: string) => {
    setTyped(value);
    const clean = cleanEveryDays(value);
    if (clean !== null && on) plan.setEveryDays(clean);
  };
  return (
    <fieldset className="space-y-3" disabled={disabled}>
      <legend className="mb-2 text-[15px] font-semibold text-pv-fg">Split payments</legend>
      <div className="rounded-2xl ring-1 ring-pv-fg/[0.1]">
        <label className="flex cursor-pointer items-center justify-between gap-4 px-4 py-3">
          <span>
            <span className="block text-[14px] font-medium text-pv-fg">Take this rental in parts</span>
            <span className="block text-[12.5px] text-pv-muted-fg">The first part now, each later one the day before its days start.</span>
          </span>
          <input
            type="checkbox"
            role="switch"
            aria-checked={on}
            checked={on}
            onChange={(event) => plan.setEveryDays(event.target.checked ? (every ?? plan.companyEvery ?? 30) : null)}
            className="size-5 shrink-0 cursor-pointer accent-pv-primary"
          />
        </label>
        {on ? (
          <div className="flex flex-wrap items-center gap-2 border-t border-pv-fg/[0.08] px-4 py-3">
            <label htmlFor="split-every" className="text-[13.5px] text-pv-fg">A payment every</label>
            <input
              id="split-every"
              inputMode="numeric"
              value={typed}
              onChange={(event) => setDays(event.target.value.replace(/[^\d]/g, "").slice(0, 3))}
              aria-invalid={every === null}
              className={cn(FLOW_INPUT, "h-9 w-16 text-center tabular-nums")}
            />
            <span className="text-[13.5px] text-pv-fg">days</span>
            <span className="ml-auto flex gap-1.5">
              {QUICK.map((n) => (
                <button
                  key={n}
                  type="button"
                  aria-pressed={plan.everyDays === n}
                  onClick={() => { setTyped(String(n)); plan.setEveryDays(n); }}
                  className={cn(
                    "h-8 cursor-pointer rounded-full px-3 text-[12.5px] ring-1",
                    plan.everyDays === n ? "bg-pv-primary text-white ring-pv-primary" : "text-pv-fg ring-pv-fg/[0.15]",
                  )}
                >
                  {n}
                </button>
              ))}
            </span>
          </div>
        ) : null}
      </div>
      {on && every === null ? (
        <p role="alert" className="text-[13px] text-pv-danger">Type a number of days from {MIN_EVERY_DAYS} to {MAX_EVERY_DAYS}.</p>
      ) : on && !plan.schedule.split ? (
        <p className="text-[13px] text-pv-muted-fg">
          This rental is {days} {days === 1 ? "day" : "days"}, so it is one payment. Only a rental longer than {plan.everyDays} {plan.everyDays === 1 ? "day" : "days"} is split.
        </p>
      ) : null}
    </fieldset>
  );
}
