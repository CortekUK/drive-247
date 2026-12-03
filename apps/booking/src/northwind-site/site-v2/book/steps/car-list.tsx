"use client";

import { Check, MapPin } from "lucide-react-nw";

import { Skeleton } from "@nw/components/ui/skeleton";
import { useTenantBranding } from "@nw/hooks/use-tenant-branding";
import { cn } from "@nw/lib/utils";
import type { PickupLocation } from "@nw/lib/vehicles/types";
import { CarFloor, IllustratedCar } from "@nw/site-v2/illustrations/home-scenes";

import type { PricedCar } from "../use-booking-flow";
import { StepNotice } from "./step-shell";

/**
 * Screen 3: the car. Only the cars free for the whole trip, cheapest first,
 * each with its total for the trip. A photo, a name and a price: no search,
 * filters or counts.
 */
export function CarList({
  cars,
  loading,
  error,
  chosenId,
  onChoose,
  onChangeDates,
  onChangePlace,
  hiddenAt,
  pickupLocations,
}: {
  cars: readonly PricedCar[];
  loading: boolean;
  error: boolean;
  chosenId: string | null;
  onChoose: (id: string) => void;
  onChangeDates: () => void;
  onChangePlace: () => void;
  /** Set when cars are free on these dates, but none at the pickup point chosen. */
  hiddenAt: string | null;
  pickupLocations: readonly PickupLocation[];
}) {
  if (loading) {
    return (
      <div className="mx-auto mt-9 grid w-full max-w-4xl gap-4 sm:mt-10 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map((n) => (
          <Skeleton key={n} className="h-[260px] w-full rounded-2xl bg-pv-fg/[0.06]" />
        ))}
      </div>
    );
  }
  if (error) {
    return (
      <div className="mt-9">
        <StepNotice title="We couldn't load the cars" body="Please try again in a moment." />
      </div>
    );
  }
  if (cars.length === 0 && hiddenAt) {
    return (
      <div className="mt-9">
        <StepNotice
          title={`Nothing at ${hiddenAt} then`}
          body="Other places have cars free on these dates."
          action={{ label: "Change place", onClick: onChangePlace }}
        />
      </div>
    );
  }
  if (cars.length === 0) {
    return (
      <div className="mt-9">
        <StepNotice title="Nothing is free then" body="Try moving your trip by a day or two." action={{ label: "Change dates", onClick: onChangeDates }} />
      </div>
    );
  }

  return (
    // Centred, so one or two cars do not sit off to the left.
    <ul className="mx-auto mt-9 flex w-full max-w-4xl flex-wrap justify-center gap-4 sm:mt-10">
      {cars.map((car, i) => (
        <li key={car.vehicle.id} className="qb-rise-in w-full sm:w-[calc(50%-0.5rem)] lg:w-[calc(33.333%-0.667rem)]" style={{ animationDelay: `${Math.min(i, 8) * 40}ms` }}>
          <CarOption
            car={car}
            selected={chosenId === car.vehicle.id}
            onChoose={() => onChoose(car.vehicle.id)}
            location={pickupLocations.find((l) => l.id === car.vehicle.pickupLocationId)?.name ?? null}
          />
        </li>
      ))}
    </ul>
  );
}

function CarOption({ car, selected, onChoose, location }: { car: PricedCar; selected: boolean; onChoose: () => void; location: string | null }) {
  const { formatCurrency } = useTenantBranding();
  const { fleet: v, quote } = car;
  const meta = [v.categoryLabel, v.year].filter((part) => part != null && part !== "").join(" · ");
  const days = quote.rentalDays;

  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onChoose}
      className={cn(
        "group flex h-full w-full cursor-pointer flex-col overflow-hidden rounded-2xl border bg-pv-card/80 text-left outline-none transition-[border-color,box-shadow,background-color] duration-200 focus-visible:ring-[3px] focus-visible:ring-pv-primary/25 motion-reduce:transition-none",
        selected ? "border-pv-primary bg-pv-card shadow-[0_0_0_1px_var(--pv-primary)]" : "border-pv-fg/[0.09] hover:border-pv-primary/40 hover:bg-pv-card",
      )}
    >
      <span className="relative block aspect-[16/10] overflow-hidden bg-pv-tint/40">
        {v.photoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- operator-supplied hosts
          <img src={v.photoUrl} alt="" loading="lazy" decoding="async" className="size-full object-cover" />
        ) : (
          <>
            <CarFloor className="absolute inset-x-0 bottom-0 h-[50%] w-full text-[#d6d4e6] dark:text-[#3f3f46]" />
            <span className="absolute inset-0 flex items-end justify-center pb-[13%]">
              <IllustratedCar id={`nwst${v.id.replace(/[^a-zA-Z0-9]/g, "")}`} className="w-[78%]" />
            </span>
          </>
        )}
        <span
          aria-hidden
          className={cn(
            "absolute right-3 top-3 grid size-7 place-items-center rounded-full transition-colors duration-200",
            selected ? "bg-pv-primary text-pv-primary-fg" : "bg-pv-card/90 text-transparent ring-1 ring-pv-border",
          )}
        >
          <Check className="size-3.5" strokeWidth={3} />
        </span>
      </span>

      <span className="flex flex-1 flex-col p-4">
        <span className="block truncate text-[16px] font-semibold tracking-[-0.015em] text-pv-fg">{v.name}</span>
        {meta !== "" ? <span className="mt-0.5 block truncate text-[13px] text-pv-muted-fg">{meta}</span> : null}
        {location ? (
          <span className="mt-1.5 inline-flex items-center gap-1 text-[12px] text-pv-muted-fg">
            <MapPin aria-hidden className="size-3.5 shrink-0" />
            <span className="truncate">Collected at {location}</span>
          </span>
        ) : null}
        <span className="mt-auto flex items-baseline justify-between gap-3 pt-3">
          <span className="text-[20px] font-semibold tabular-nums tracking-[-0.02em] text-pv-fg">{formatCurrency(quote.grandTotal)}</span>
          <span className="text-[12px] text-pv-muted-fg">
            for {days} {days === 1 ? "day" : "days"}
          </span>
        </span>
      </span>
    </button>
  );
}

/**
 * Cars the customer can collect where they chose. A car the operator keeps at
 * one pickup point can only be collected there, so when the customer picked a
 * different point it is left out.
 */
export function carsForPlace(
  cars: readonly PricedCar[],
  mode: "fixed" | "location" | "area",
  pickupLocationId: string | null,
  pickupLocations: readonly PickupLocation[],
): PricedCar[] {
  if (mode !== "location" || !pickupLocationId) return [...cars];
  const active = new Set(pickupLocations.map((l) => l.id));
  return cars.filter((car) => {
    const pinned = car.vehicle.pickupLocationId;
    // A pin to a location that is not offered any more is ignored at checkout too.
    return !pinned || !active.has(pinned) || pinned === pickupLocationId;
  });
}
