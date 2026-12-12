"use client";

import { useEffect, useRef } from "react";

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
export function TripPanel({ flow, onClear, onClose, onShowCars }: {
  flow: BookingFlow;
  onClear: () => void;
  onClose: () => void;
  onShowCars: () => void;
}) {
  const { trip, rules } = flow;
  return (
    <section aria-label="Dates and times" className="mx-auto flex w-full flex-col gap-6 lg:min-h-0">
      <div className="grid gap-6 lg:min-h-0 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:gap-12 lg:overflow-y-auto">
        <TripCalendar flow={flow} onPicked={() => undefined} notice={flow.tripNote} />
        <div className="grid grid-cols-2 gap-4 sm:gap-6">
          <TimeSlots
            label="Pickup time"
            day={trip.pickupDate}
            value={trip.pickupTime}
            slots={rules.timeSlots}
            isOpen={(slot) => flow.isPickupSlotOpen(trip.pickupDate, slot)}
            onPick={(pickupTime) => flow.updateTrip({ pickupTime })}
          />
          <TimeSlots
            label="Return time"
            day={trip.dropoffDate}
            value={trip.dropoffTime}
            slots={rules.timeSlots}
            isOpen={(slot) => flow.isReturnSlotOpen(trip.dropoffDate, slot)}
            onPick={(dropoffTime) => flow.updateTrip({ dropoffTime })}
          />
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 pb-2">
        <div className="flex items-center gap-4">
          <button type="button" onClick={onClear} className={QUIET}>Clear</button>
          <button type="button" onClick={onClose} className={QUIET}>Cancel</button>
          {flow.viewerDiffers ? (
            <span className="text-[12.5px] text-pv-muted-fg">Times are in {flow.operatorZone.city} time.</span>
          ) : null}
        </div>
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

function TimeSlots({ label, day, value, slots, isOpen, onPick }: {
  label: string;
  day: string;
  value: string;
  slots: readonly string[];
  isOpen: (slot: string) => boolean;
  onPick: (slot: string) => void;
}) {
  const list = useRef<HTMLDivElement>(null);
  // Bring the chosen time into the list's own view, without moving the page.
  useEffect(() => {
    const box = list.current;
    const on = box?.querySelector<HTMLElement>('[aria-checked="true"]');
    if (box && on) box.scrollTop = on.offsetTop - box.offsetTop - box.clientHeight / 2 + on.clientHeight / 2;
  }, [day, value]);
  return (
    <div className="flex min-w-0 flex-col">
      <p className="text-[13px] font-medium text-pv-muted-fg">{label}</p>
      <p className="mb-2 text-[15px] font-semibold text-pv-fg">{prettyDate(day)}</p>
      <div ref={list} role="radiogroup" aria-label={label} className="grid max-h-[220px] grid-cols-1 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-2 lg:max-h-[400px]">
        {slots.map((slot) => {
          const on = slot === value;
          const open = isOpen(slot);
          return (
            <button
              key={slot}
              type="button"
              role="radio"
              aria-checked={on}
              disabled={!open}
              onClick={() => onPick(slot)}
              className={cn(
                "h-10 cursor-pointer rounded-xl border text-[13.5px] font-medium tabular-nums transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pv-primary/40",
                on ? "border-pv-primary bg-pv-primary text-pv-primary-fg" : "border-pv-fg/[0.09] bg-pv-card/70 text-pv-fg hover:bg-pv-card",
                "disabled:cursor-not-allowed disabled:bg-transparent disabled:text-pv-muted-fg/40",
              )}
            >
              {formatClockLabel(slot)}
            </button>
          );
        })}
      </div>
    </div>
  );
}
