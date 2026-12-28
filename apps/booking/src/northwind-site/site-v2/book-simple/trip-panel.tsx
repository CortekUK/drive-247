"use client";

import { useEffect, useState, type ComponentType, type ReactNode } from "react";
import { CalendarDays, Clock } from "lucide-react-nw";

import { hoursOn, slotsOn } from "@nw/components/booking/booking-rules";
import { formatClockLabel } from "@nw/components/booking/time-utils";
import { cn } from "@nw/lib/utils";

import { PRIMARY_BUTTON } from "../book/steps/step-shell";
import { TripCalendar, prettyDate, type TripEnd } from "../book/trip-calendar";
import type { BookingFlow } from "../book/use-booking-flow";

/**
 * The dates and times, opened over the cars and never in place of them. Every
 * tap changes the trip at once, so the cars underneath are always the ones
 * free for what is on screen: there is nothing to confirm.
 */
export function TripPanel({ flow, onClear, onClose, done }: {
  flow: BookingFlow;
  onClear: () => void;
  onClose: () => void;
  /** Words for a full-width button that closes the calendar on a phone, in place of "Hide calendar". */
  done?: string;
}) {
  const { trip, rules } = flow;
  // A phone shows one set of times at a time, so the cars stay close.
  const [end, setEnd] = useState<TripEnd>("pickup");
  return (
    <section
      aria-label="Dates and times"
      className="mb-4 grid w-full grid-cols-1 gap-4 border-b border-pv-fg/[0.08] pb-4 sm:grid-cols-2 sm:gap-6 lg:grid-cols-[21rem_minmax(0,1fr)] lg:gap-8"
    >
      {done ? (
        <div className="min-w-0">
          <PhoneHeading icon={CalendarDays} title="Dates" />
          <TripCalendar flow={flow} onPicked={setEnd} notice={flow.tripNote} compact />
        </div>
      ) : (
        <TripCalendar flow={flow} onPicked={setEnd} notice={flow.tripNote} compact />
      )}
      <div className="flex min-w-0 flex-col gap-3">
        {done ? <PhoneHeading icon={Clock} title="Times" note={flow.viewerDiffers ? `${flow.operatorZone.city} time` : undefined} flush /> : null}
        {/* On a phone everything about the times sits in one card, as the days do in theirs. */}
        <div
          className={done ? "flex min-w-0 flex-col gap-3 max-sm:rounded-[22px] max-sm:border max-sm:border-pv-border max-sm:bg-pv-card max-sm:p-3" : undefined}
          style={done ? undefined : { display: "contents" }}
        >
        <div className="grid grid-cols-2 gap-2 sm:hidden">
          <EndButton label="Pickup" time={trip.pickupTime} on={end === "pickup"} onClick={() => setEnd("pickup")} />
          <EndButton label="Return" time={trip.dropoffTime} on={end === "return"} onClick={() => setEnd("return")} />
        </div>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:gap-7">
          <div className={cn("min-w-0", end !== "pickup" && "max-sm:hidden")}>
            <TimeSlots
              label="Pickup time"
              day={trip.pickupDate}
              value={trip.pickupTime}
              slots={slotsOn(rules, trip.pickupDate)}
              hours={hoursOn(rules, trip.pickupDate)}
              isOpen={(slot) => flow.isPickupSlotOpen(trip.pickupDate, slot)}
              onPick={(pickupTime) => flow.updateTrip({ pickupTime })}
            />
          </div>
          <div className={cn("min-w-0", end !== "return" && "max-sm:hidden")}>
            <TimeSlots
              label="Return time"
              day={trip.dropoffDate}
              value={trip.dropoffTime}
              slots={slotsOn(rules, trip.dropoffDate)}
              hours={hoursOn(rules, trip.dropoffDate)}
              isOpen={(slot) => flow.isReturnSlotOpen(trip.dropoffDate, slot)}
              onPick={(dropoffTime) => flow.updateTrip({ dropoffTime })}
            />
          </div>
        </div>
        </div>
        <div className={cn("mt-auto flex items-center gap-4", done && "max-sm:order-last max-sm:justify-center")}>
          {flow.viewerDiffers ? (
            <span className={cn("min-w-0 truncate text-[12.5px] text-pv-muted-fg", done && "max-sm:hidden")}>Times are in {flow.operatorZone.city} time.</span>
          ) : null}
          <button type="button" onClick={onClear} className={cn(QUIET, "ml-auto", done && "max-sm:ml-0")}>Clear dates</button>
          <button type="button" onClick={onClose} className={cn(QUIET, "font-medium text-pv-primary hover:text-pv-primary-hover", done && "max-lg:hidden")}>Hide calendar</button>
        </div>
        {done ? <button type="button" onClick={onClose} className={cn(PRIMARY_BUTTON, "lg:hidden")}>{done}</button> : null}
      </div>
    </section>
  );
}

/** Names a block of the filters on a phone, where they stand one under another. */
export function PhoneHeading({ icon: Icon, title, note, flush = false }: {
  icon: ComponentType<{ className?: string }>;
  title: string;
  note?: ReactNode;
  /** The parent already spaces it. */
  flush?: boolean;
}) {
  return (
    <div className={cn("flex items-center gap-2 sm:hidden", !flush && "mb-2.5")}>
      <Icon aria-hidden className="size-4 shrink-0 text-pv-primary" />
      <h2 className="text-[15px] font-semibold text-pv-fg">{title}</h2>
      {note ? <span className="ml-auto text-[12.5px] text-pv-muted-fg">{note}</span> : null}
    </div>
  );
}

const QUIET =
  "shrink-0 cursor-pointer rounded-full py-1 text-[13.5px] text-pv-muted-fg underline-offset-4 hover:text-pv-fg hover:underline focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-pv-primary/25";

function EndButton({ label, time, on, onClick }: { label: string; time: string; on: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        "h-10 cursor-pointer rounded-xl border text-[13.5px] transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pv-primary/40",
        on ? "border-pv-primary bg-pv-primary/[0.06] text-pv-primary" : "border-pv-fg/[0.09] bg-pv-card/70 text-pv-muted-fg",
      )}
    >
      {label} <b className="font-semibold">{formatClockLabel(time)}</b>
    </button>
  );
}

const PARTS = [
  { label: "Night", from: "00:00", to: "06:00" },
  { label: "Morning", from: "06:00", to: "12:00" },
  { label: "Afternoon", from: "12:00", to: "18:00" },
  { label: "Evening", from: "18:00", to: "24:00" },
] as const;

/** One part of the day at a time: twelve half hours at most, so the list never needs to scroll. */
function TimeSlots({ label, day, value, slots, hours, isOpen, onPick }: {
  label: string;
  day: string;
  value: string;
  slots: readonly string[];
  /** That day's opening hours, said under the times; null when the company never closes. */
  hours: { open: string; close: string } | null;
  isOpen: (slot: string) => boolean;
  onPick: (slot: string) => void;
}) {
  const parts = PARTS.map((part) => ({ label: part.label, slots: slots.filter((slot) => slot >= part.from && slot < part.to) })).filter(
    (part) => part.slots.length > 0,
  );
  const [looking, setLooking] = useState<string | null>(null);
  // A new day or time opens the part that holds it.
  useEffect(() => setLooking(null), [day, value]);
  const shown = parts.find((part) => part.label === looking) ?? parts.find((part) => part.slots.includes(value)) ?? parts[0];
  return (
    <div className="min-w-0">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 lg:flex-col lg:items-start">
        <p className="text-[14px] text-pv-muted-fg">
          {label} <b className="ml-1 font-semibold text-pv-fg">{prettyDate(day)}</b>
        </p>
        {parts.length > 1 ? (
          <div className="flex gap-3">
            {parts.map((part) => (
              <button
                key={part.label}
                type="button"
                aria-pressed={part === shown}
                disabled={!part.slots.some(isOpen)}
                onClick={() => setLooking(part.label)}
                className={cn(
                  "cursor-pointer border-b-2 py-0.5 text-[13px] font-medium transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pv-primary/40",
                  part === shown ? "border-pv-primary text-pv-primary" : "border-transparent text-pv-muted-fg hover:text-pv-fg",
                  "disabled:cursor-not-allowed disabled:text-pv-muted-fg/40",
                )}
              >
                {part.label}
              </button>
            ))}
          </div>
        ) : null}
      </div>
      {/* As tall as a full part of the day whatever is in it, so the cars below do not jump. */}
      <div role="radiogroup" aria-label={label} className="grid min-h-[120px] auto-rows-[36px] grid-cols-4 gap-1.5 lg:min-h-[146px] lg:auto-rows-[32px] lg:grid-cols-3">
        {(shown?.slots ?? []).map((slot) => {
          const on = slot === value;
          return (
            <button
              key={slot}
              type="button"
              role="radio"
              aria-checked={on}
              disabled={!isOpen(slot)}
              onClick={() => onPick(slot)}
              className={cn(
                "cursor-pointer whitespace-nowrap rounded-xl border text-[13px] font-medium tabular-nums transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pv-primary/40",
                on ? "border-pv-primary bg-pv-primary text-pv-primary-fg" : "border-pv-fg/[0.09] bg-pv-card/70 text-pv-fg hover:bg-pv-card",
                "disabled:cursor-not-allowed disabled:bg-transparent disabled:text-pv-muted-fg/40",
              )}
            >
              {formatClockLabel(slot)}
            </button>
          );
        })}
      </div>
      {hours ? (
        <p className="mt-1.5 text-[12.5px] text-pv-muted-fg">
          Open {formatClockLabel(hours.open)} to {formatClockLabel(hours.close)} that day
        </p>
      ) : null}
    </div>
  );
}
