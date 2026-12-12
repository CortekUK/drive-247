"use client";

import { useMemo, useState } from "react";
import { Check, Loader2 } from "lucide-react-nw";

import { Skeleton } from "@nw/components/ui/skeleton";
import { useTenantBranding } from "@nw/hooks/use-tenant-branding";
import { cn } from "@nw/lib/utils";
import type { PickupLocation } from "@nw/lib/vehicles/types";
import { IllustratedCar } from "@nw/site-v2/illustrations/home-scenes";

import type { PricedCar } from "../use-booking-flow";
import { PRIMARY_BUTTON, QUIET_LINK, StepNotice } from "./step-shell";

/** Category chips show once the list is longer than this, across more than one category. */
const CHIPS_FROM = 6;

/**
 * Screen 3: the car, as a showroom that never scrolls the page. On a laptop
 * the cars free for the trip are a slim list on the left that scrolls inside
 * its own box, and the chosen one stands large on the right with its price
 * and the way on. On a phone the list scrolls in its box with the chosen car
 * and Continue under it. A long list gets category chips on top.
 */
export function CarList({
  cars,
  loading,
  error,
  chosen,
  onChoose,
  onContinue,
  continuing = false,
  onBack,
  onChangeDates,
  onChangePlace,
  hiddenAt,
  pickupLocations,
}: {
  cars: readonly PricedCar[];
  loading: boolean;
  error: boolean;
  chosen: PricedCar | null;
  onChoose: (id: string) => void;
  onContinue: () => void;
  /** Continue was tapped and the next screen is being worked out. */
  continuing?: boolean;
  onBack: () => void;
  onChangeDates: () => void;
  onChangePlace: () => void;
  /** Set when cars are free on these dates, but none at the pickup point chosen. */
  hiddenAt: string | null;
  pickupLocations: readonly PickupLocation[];
}) {
  const { formatCurrency } = useTenantBranding();
  const [category, setCategory] = useState<string | null>(null);
  const categories = useMemo(() => {
    const seen = new Set<string>();
    for (const car of cars) if (car.fleet.categoryLabel) seen.add(car.fleet.categoryLabel);
    return [...seen];
  }, [cars]);
  const showChips = cars.length > CHIPS_FROM && categories.length > 1;
  const shown = showChips && category ? cars.filter((car) => car.fleet.categoryLabel === category) : cars;
  const locationOf = (car: PricedCar) => pickupLocations.find((l) => l.id === car.vehicle.pickupLocationId)?.name ?? null;

  if (loading) {
    return (
      <div className={cn(SHOWROOM, "mt-9")} aria-busy aria-label="Loading cars">
        <div className="space-y-2">
          {[0, 1, 2, 3, 4].map((n) => (
            <Skeleton key={n} className="h-[68px] w-full rounded-2xl bg-pv-fg/[0.06]" />
          ))}
        </div>
        <Skeleton className="hidden aspect-[16/10] w-full rounded-3xl bg-pv-fg/[0.06] lg:block" />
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

  const days = chosen?.quote.rentalDays ?? 0;
  const forDays = `for ${days} ${days === 1 ? "day" : "days"}`;

  return (
    <div className={cn(SHOWROOM, "mt-8 sm:mt-9")}>
      {/* The list: its own scroll box, so the page itself stays still. */}
      <div className="flex min-h-0 min-w-0 flex-col">
        {showChips ? (
          <div role="group" aria-label="Show cars by type" className="-mx-1 mb-3 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {[null, ...categories].map((value) => (
              <button
                key={value ?? "all"}
                type="button"
                aria-pressed={category === value}
                onClick={() => setCategory(value)}
                className={cn(
                  "h-9 shrink-0 cursor-pointer rounded-full border px-4 text-[13px] font-medium transition-colors duration-200 motion-reduce:transition-none",
                  category === value
                    ? "border-pv-primary bg-pv-primary/[0.06] text-pv-primary"
                    : "border-pv-fg/[0.09] bg-pv-card/70 text-pv-fg hover:bg-pv-card",
                )}
              >
                {value ?? "All"}
              </button>
            ))}
          </div>
        ) : null}
        <ul
          role="radiogroup"
          aria-label="Cars free for your trip"
          className={cn(
            "-mx-1 space-y-2 overflow-y-auto overscroll-contain px-1 py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
            showChips ? LIST_HEIGHT_WITH_CHIPS : LIST_HEIGHT,
            "[mask-image:linear-gradient(to_bottom,black_calc(100%-2.5rem),transparent)] pb-10",
          )}
        >
          {shown.map((car) => (
            <li key={car.vehicle.id}>
              <CarRow car={car} selected={chosen?.vehicle.id === car.vehicle.id} onChoose={() => onChoose(car.vehicle.id)} />
            </li>
          ))}
        </ul>
      </div>

      {/* The chosen car. Large on a laptop; a short line on a phone. */}
      <aside aria-live="polite" className="min-w-0">
        {chosen ? (
          <div key={chosen.vehicle.id} className="hidden lg:block">
            <div className="relative aspect-[16/10] overflow-hidden rounded-3xl bg-pv-tint/50">
              {chosen.fleet.photoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- operator-supplied hosts
                <img src={chosen.fleet.photoUrl} alt={chosen.fleet.name} className="size-full object-cover animate-in fade-in-0 duration-300 motion-reduce:animate-none" />
              ) : (
                <span className="absolute inset-0 flex items-center justify-center">
                  <IllustratedCar id={`nwsd${chosen.vehicle.id.replace(/[^a-zA-Z0-9]/g, "")}`} className="w-[80%]" />
                </span>
              )}
            </div>
            <div className="mt-5 flex items-start justify-between gap-6">
              <div className="min-w-0">
                <h2 className="truncate text-[24px] font-semibold tracking-[-0.025em] text-pv-fg">{chosen.fleet.name}</h2>
                <p className="mt-1 text-[14px] text-pv-muted-fg">
                  {[chosen.fleet.categoryLabel, chosen.fleet.year].filter(Boolean).join(", ")}
                  {locationOf(chosen) ? `. Collected at ${locationOf(chosen)}` : ""}
                </p>
              </div>
              <div className="shrink-0 text-right">
                <p className="text-[24px] font-semibold tabular-nums tracking-[-0.025em] text-pv-fg">{formatCurrency(chosen.quote.grandTotal)}</p>
                <p className="text-[13px] text-pv-muted-fg">{forDays}, all in</p>
              </div>
            </div>
          </div>
        ) : null}

        {chosen ? (
          <p className="mb-3 text-center text-[13px] text-pv-muted-fg lg:hidden">
            <span className="font-semibold text-pv-fg">{chosen.fleet.name}</span>, {formatCurrency(chosen.quote.grandTotal)} {forDays}
          </p>
        ) : null}
        <div className="mx-auto mt-0 w-full max-w-[28rem] lg:mx-0 lg:mt-6 lg:max-w-none">
          <button type="button" disabled={!chosen || continuing} onClick={onContinue} className={PRIMARY_BUTTON}>
            {continuing ? <Loader2 aria-hidden className="size-4 animate-spin motion-reduce:animate-none" /> : null}
            Continue
          </button>
          <div className="mt-3 flex justify-center">
            <button type="button" onClick={onBack} className={cn(QUIET_LINK, "px-2 py-1")}>
              Back
            </button>
          </div>
        </div>
      </aside>
    </div>
  );
}

/** List on the left, chosen car on the right, from a laptop up. One column below. */
const SHOWROOM =
  "mx-auto grid w-full max-w-[28rem] grid-cols-1 gap-5 lg:max-w-[64rem] lg:grid-cols-[minmax(0,25rem)_minmax(0,1fr)] lg:items-start lg:gap-12";
/** The list's box fills what the window has left under the heading. */
const LIST_HEIGHT = "h-[max(13rem,calc(100dvh-27rem))] lg:h-[max(18rem,calc(100dvh-22rem))]";
const LIST_HEIGHT_WITH_CHIPS = "h-[max(11rem,calc(100dvh-30rem))] lg:h-[max(15rem,calc(100dvh-25rem))]";

function CarRow({ car, selected, onChoose }: { car: PricedCar; selected: boolean; onChoose: () => void }) {
  const { formatCurrency } = useTenantBranding();
  const { fleet: v, quote } = car;
  const meta = [v.categoryLabel, v.year].filter((part) => part != null && part !== "").join(", ");

  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onChoose}
      className={cn(
        "flex w-full cursor-pointer items-center gap-3 rounded-2xl border p-2 pr-4 text-left outline-none transition-[border-color,box-shadow,background-color] duration-200 focus-visible:ring-[3px] focus-visible:ring-pv-primary/25 motion-reduce:transition-none",
        selected ? "border-pv-primary bg-pv-primary/[0.05] shadow-[0_0_0_1px_var(--pv-primary)]" : "border-pv-fg/[0.09] bg-pv-card/70 hover:bg-pv-card",
      )}
    >
      <span className="relative block h-[50px] w-[76px] shrink-0 overflow-hidden rounded-xl bg-pv-tint/50">
        {v.photoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- operator-supplied hosts
          <img src={v.photoUrl} alt="" loading="lazy" decoding="async" className="size-full object-cover" />
        ) : (
          <span className="absolute inset-0 flex items-center justify-center">
            <IllustratedCar id={`nwst${v.id.replace(/[^a-zA-Z0-9]/g, "")}`} className="w-[84%]" />
          </span>
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-semibold tracking-[-0.01em] text-pv-fg">{v.name}</span>
        {meta !== "" ? <span className="mt-0.5 block truncate text-[12.5px] text-pv-muted-fg">{meta}</span> : null}
      </span>
      <span className="shrink-0 text-[15px] font-semibold tabular-nums tracking-[-0.02em] text-pv-fg">{formatCurrency(quote.grandTotal)}</span>
      <span
        aria-hidden
        className={cn(
          "grid size-5 shrink-0 place-items-center rounded-full border transition-colors duration-200",
          selected ? "border-pv-primary bg-pv-primary text-pv-primary-fg" : "border-pv-fg/20 text-transparent",
        )}
      >
        <Check className="size-3" strokeWidth={3} />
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
  const active = new Set(pickupLocations.map((l) => l.id));
  // feat-024 R9: a car pinned to a pickup point is only ever collected THERE (checkout
  // forces it), so it is not offered when the renter chose "Collect from us" or
  // delivery: otherwise the rental would say a place the renter never picked.
  if (mode !== "location") return cars.filter((car) => !car.vehicle.pickupLocationId || !active.has(car.vehicle.pickupLocationId));
  if (!pickupLocationId) return [...cars];
  return cars.filter((car) => {
    const pinned = car.vehicle.pickupLocationId;
    // A pin to a location that is not offered any more is ignored at checkout too.
    return !pinned || !active.has(pinned) || pinned === pickupLocationId;
  });
}
