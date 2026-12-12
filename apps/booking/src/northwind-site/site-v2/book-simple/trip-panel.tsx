"use client";

import { useEffect, useState } from "react";

import { hoursOn, slotsOn } from "@nw/components/booking/booking-rules";
import { formatClockLabel } from "@nw/components/booking/time-utils";
import { cn } from "@nw/lib/utils";

import { TripCalendar, prettyDate } from "../book/trip-calendar";
import type { BookingFlow } from "../book/use-booking-flow";

/**
 * The dates and times, opened in the page in place of the cars (never a
 * dialog). The calendar picks the two days and shades the days between; the
 * times are tapped, every half hour, never typed. Nothing is kept until
 * "Show cars".
 */
export function TripPanel({ flow, carName, onClear, onClose, onShowCars }: {
  flow: BookingFlow;
  /** The car already chosen: it stays chosen while the dates change. */
  carName: string | null;
  onClear: () => void;
  onClose: () => void;
  onShowCars: () => void;
}) {
  const { trip, rules } = flow;
  return (
    <section aria-label="Dates and times" className="flex w-full flex-col gap-4">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-10">
        <TripCalendar flow={flow} onPicked={() => undefined} notice={flow.tripNote} timesOnly />
        <div className="flex flex-col gap-6 lg:pt-3">
          <TimeSlots
            label="Pickup time"
            day={trip.pickupDate}
            value={trip.pickupTime}
            slots={slotsOn(rules, trip.pickupDate)}
            hours={hoursOn(rules, trip.pickupDate)}
            isOpen={(slot) => flow.isPickupSlotOpen(trip.pickupDate, slot)}
            onPick={(pickupTime) => flow.updateTrip({ pickupTime })}
          />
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
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-pv-fg/[0.08] pt-4">
        <div className="flex items-center gap-4">
          <button type="button" onClick={onClear} className={QUIET}>Clear</button>
          <button type="button" onClick={onClose} className={QUIET}>Cancel</button>
          {flow.viewerDiffers ? (
            <span className="text-[12.5px] text-pv-muted-fg">Times are in {flow.operatorZone.city} time.</span>
          ) : null}
        </div>
        <p aria-live="polite" className="ml-auto text-[14px] text-pv-muted-fg max-sm:w-full">
          {flow.tripValid ? `${flow.days} ${flow.days === 1 ? "day" : "days"}` : null}
          {flow.tripValid && carName ? ` with the ${carName}` : null}
        </p>
        <button
          type="button"
          disabled={!flow.tripValid}
          onClick={onShowCars}
          className="h-11 w-full cursor-pointer rounded-full bg-pv-primary px-7 text-[15px] font-semibold text-pv-primary-fg transition-colors duration-200 hover:bg-pv-primary-hover focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-pv-primary/30 disabled:cursor-not-allowed disabled:bg-pv-primary/25 sm:w-auto"
        >
          Show cars
        </button>
      </div>
    </section>
  );
}

const QUIET =
  "cursor-pointer rounded-full py-2 text-[14px] text-pv-muted-fg underline-offset-4 hover:text-pv-fg hover:underline focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-pv-primary/25";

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
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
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
      {/* Three rows tall whatever is in it, so nothing below jumps. */}
      <div role="radiogroup" aria-label={label} className="grid min-h-[78px] sm:min-h-[120px] auto-rows-[36px] grid-cols-4 gap-1.5">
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
        <p className="mt-2 text-[12.5px] text-pv-muted-fg">
          Open {formatClockLabel(hours.open)} to {formatClockLabel(hours.close)} that day
        </p>
      ) : null}
    </div>
  );
}
