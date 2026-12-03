"use client";

import { Globe } from "lucide-react-nw";

import { addDaysIso, formatClockLabel, localDateToIso } from "@nw/components/booking/time-utils";
import { cn } from "@nw/lib/utils";

import type { BookingFlow } from "../use-booking-flow";
import { DateField, SelectField } from "./flow-fields";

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
    <div className="mx-auto mt-9 w-full max-w-[32rem] space-y-7 sm:mt-10">
      <div className="space-y-6">
        <Leg label="Pickup">
          <DateField
            id="when-pickup-date"
            label="Pickup date"
            value={trip.pickupDate}
            onChange={(iso) => flow.startTripOn(iso)}
            isDisabledDate={flow.isPickupDateDisabled}
          />
          <TimeSelect
            id="when-pickup-time"
            label="Pickup time"
            value={trip.pickupTime}
            slots={rules.timeSlots}
            isOpen={(slot) => flow.isPickupSlotOpen(trip.pickupDate, slot)}
            onChange={(pickupTime) => flow.updateTrip({ pickupTime })}
          />
        </Leg>
        <Leg label="Return">
          <DateField
            id="when-return-date"
            label="Return date"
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
            label="Return time"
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
                "h-9 cursor-pointer rounded-full border px-4 text-[13px] font-medium transition-colors duration-200 motion-reduce:transition-none",
                flow.days === l.days
                  ? "border-pv-primary bg-pv-primary/[0.06] text-pv-primary"
                  : "border-pv-fg/[0.09] bg-pv-card/70 text-pv-fg hover:bg-pv-card",
              )}
            >
              {l.label}
            </button>
          ))}
        </div>
      ) : null}

      {flow.tripNote ? (
        <p role="status" className="text-center text-[13px] leading-relaxed text-pv-primary">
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

/** One end of the trip: the date and the time side by side. */
function Leg({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <fieldset>
      <legend className="sr-only">{label}</legend>
      {/* Two-up even on a phone, stacked only below 360px. */}
      <div className="grid grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] gap-x-6 gap-y-6 max-[359px]:grid-cols-1">{children}</div>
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
    <SelectField
      id={id}
      label={label}
      value={value === "" ? null : value}
      onChange={onChange}
      placeholder="Time"
      options={slots.map((slot) => ({ value: slot, label: formatClockLabel(slot) }))}
      isDisabled={(slot) => !isOpen(slot)}
    />
  );
}
