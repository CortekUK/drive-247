"use client";

import { Globe } from "lucide-react-nw";

import { addDaysIso, formatClockLabel, localDateToIso } from "@nw/components/booking/time-utils";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@nw/components/ui/select";
import { cn } from "@nw/lib/utils";
import {
  DateField,
  FIELD_TRIGGER_CLASS,
  FieldLabel,
  SELECT_CONTENT,
  SELECT_ITEM_CLASS,
} from "@nw/site-v2/booking/field-primitives";

import type { BookingFlow } from "../use-booking-flow";

/**
 * Screen 1: when. Pickup and return as two plain rows, a date and a time each,
 * with a few common lengths to start from. Replaces the big calendar and the
 * clock face.
 */

const LENGTHS = [
  { days: 1, label: "1 day" },
  { days: 3, label: "3 days" },
  { days: 7, label: "1 week" },
  { days: 14, label: "2 weeks" },
  { days: 30, label: "1 month" },
];

export function WhenStep({ flow }: { flow: BookingFlow }) {
  const { trip, rules } = flow;
  const minDays = Math.max(1, Math.ceil(rules.minRentalHours / 24));
  const lengths = LENGTHS.filter((l) => l.days >= minDays && l.days <= rules.maxRentalDays);
  const maxReturn = addDaysIso(trip.pickupDate, rules.maxRentalDays);

  return (
    <div className="mx-auto mt-8 w-full max-w-xl space-y-6 sm:mt-10">
      <div className="space-y-4">
        <Leg label="Pickup">
          <DateField
            id="when-pickup-date"
            label="Date"
            value={trip.pickupDate}
            onChange={(iso) => flow.startTripOn(iso)}
            isDisabledDate={flow.isPickupDateDisabled}
          />
          <TimeSelect
            id="when-pickup-time"
            label="Time"
            value={trip.pickupTime}
            slots={rules.timeSlots}
            isOpen={(slot) => flow.isPickupSlotOpen(trip.pickupDate, slot)}
            onChange={(pickupTime) => flow.updateTrip({ pickupTime })}
          />
        </Leg>
        <Leg label="Return">
          <DateField
            id="when-return-date"
            label="Date"
            value={trip.dropoffDate}
            defaultMonthIso={trip.pickupDate}
            onChange={(iso) => flow.setTripRange(trip.pickupDate, iso)}
            isDisabledDate={(date) => {
              const iso = localDateToIso(date);
              return iso <= trip.pickupDate || iso > maxReturn;
            }}
          />
          <TimeSelect
            id="when-return-time"
            label="Time"
            value={trip.dropoffTime}
            slots={rules.timeSlots}
            isOpen={(slot) => flow.isReturnSlotOpen(trip.dropoffDate, slot)}
            onChange={(dropoffTime) => flow.updateTrip({ dropoffTime })}
          />
        </Leg>
      </div>

      {lengths.length > 0 ? (
        <div className="flex flex-wrap items-center justify-center gap-2">
          {lengths.map((l) => (
            <button
              key={l.days}
              type="button"
              aria-pressed={flow.days === l.days}
              onClick={() => flow.setLength(l.days)}
              className={cn(
                "h-9 cursor-pointer rounded-full px-4 text-[13px] font-semibold transition-colors duration-200 motion-reduce:transition-none",
                flow.days === l.days ? "bg-pv-fg text-pv-card" : "bg-pv-muted text-pv-fg hover:bg-pv-tint",
              )}
            >
              {l.label}
            </button>
          ))}
        </div>
      ) : null}

      {flow.tripNote ? (
        <p role="status" className="rounded-xl bg-pv-tint px-4 py-2.5 text-center text-[13px] text-pv-fg">
          {flow.tripNote}
        </p>
      ) : null}

      {flow.viewerDiffers ? (
        <p className="flex items-start justify-center gap-2 text-center text-[12px] leading-snug text-pv-muted-fg">
          <Globe aria-hidden className="mt-px size-3.5 shrink-0 text-pv-primary" />
          <span>Times are {flow.operatorZone.city} time.</span>
        </p>
      ) : null}
    </div>
  );
}

/** One end of the trip: its name, then the date and the time side by side. */
function Leg({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <fieldset className="rounded-2xl border border-pv-border bg-pv-card p-4 sm:p-5">
      <legend className="sr-only">{label}</legend>
      <p aria-hidden className="mb-3 text-[13px] font-semibold text-pv-fg">
        {label}
      </p>
      {/* Two-up even on a phone, stacked only below 360px. */}
      <div className="grid grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] gap-3 max-[359px]:grid-cols-1">{children}</div>
    </fieldset>
  );
}

/** A time dropdown that greys out the times the rules do not allow. */
function TimeSelect({
  id,
  label,
  value,
  slots,
  isOpen,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  slots: readonly string[];
  isOpen: (slot: string) => boolean;
  onChange: (slot: string) => void;
}) {
  return (
    <div className="space-y-1.5">
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Select value={value === "" ? undefined : value} onValueChange={onChange}>
        <SelectTrigger id={id} className={FIELD_TRIGGER_CLASS}>
          <SelectValue placeholder="Time" />
        </SelectTrigger>
        <SelectContent className={cn(SELECT_CONTENT, "max-h-72")}>
          {slots.map((slot) => (
            <SelectItem key={slot} value={slot} disabled={!isOpen(slot)} className={SELECT_ITEM_CLASS}>
              {formatClockLabel(slot)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
