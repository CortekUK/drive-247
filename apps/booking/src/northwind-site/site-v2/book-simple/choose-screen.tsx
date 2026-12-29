"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { CalendarDays, CarFront, Check, ChevronDown, Search } from "lucide-react-nw";

import { useStaffBooking } from "@nw/components/booking/staff-booking";
import { formatClockLabel } from "@nw/components/booking/time-utils";
import { EMPTY_FILTERS, filterVehicles } from "@nw/components/fleet/fleet-filters";
import { useStaffBooking } from "@nw/components/booking/staff-booking";
import { openingRate, RATE_PERIOD_EACH, toFleetVehicle, type FleetVehicle } from "@nw/components/fleet/fleet-vehicle";
import { Skeleton } from "@nw/components/ui/skeleton";
import { useCashCompany } from "@nw/hooks/use-cash-company";
import { useTenantBranding } from "@nw/hooks/use-tenant-branding";
import { useVehicles } from "@nw/hooks/use-vehicles";
import { cn } from "@nw/lib/utils";
import type { QuoteResult } from "@nw/lib/quote/types";
import type { Vehicle } from "@nw/lib/vehicles/types";
import { IllustratedCar } from "@nw/site-v2/illustrations/home-scenes";

import { PRIMARY_BUTTON, QUIET_LINK } from "../book/steps/step-shell";
import { prettyDate } from "../book/trip-calendar";
import type { BookingFlow } from "../book/use-booking-flow";
import { CarDialog } from "./car-dialog";
import { DeliveryAddress, type DeliverySetup } from "./delivery-address";
import { BAR_FIELD, PlacePicker, TO_ME } from "./place-picker";
import { PhoneHeading, TripPanel } from "./trip-panel";

/** A car on screen: priced for the trip once there are dates, by the day before. */
export interface CarItem {
  vehicle: Vehicle;
  fleet: FleetVehicle;
  quote: QuoteResult | null;
}

/** One place the car can be collected from. `id` null is the company's own address. */
export interface PlaceOption {
  id: string | null;
  label: string;
  address: string | null;
  /** What using it adds to the bill: the pickup and the return, each at the company's own price. */
  fee: number;
  /** The fee is the lowest it can be: the real one needs the address. */
  from?: boolean;
  /** Set when the car does not come back here: where it goes instead. */
  returnTo?: string | null;
}

/** The rental itself: the deposit is money the customer gets back, so it is never mixed into the price. */
export const rentalPrice = (quote: QuoteResult) => quote.grandTotal - quote.chargedSecurityDeposit;
export const depositOf = (quote: QuoteResult) => quote.chargedSecurityDeposit || quote.depositHeldAmount;

type SortKey = "cheap" | "dear" | "new";

/**
 * Screen 1: the place, the dates and the cars in one window on a computer.
 * Six cars fit; with more, the page itself scrolls and the line that sums the
 * trip up stays at its foot with "Continue to payment". Nothing scrolls inside
 * a box, and no car is ever picked for the customer.
 */
export function ChooseScreen({ flow, places, placeId, onPlace, delivery, vehicleId, onSelect, presetVehicleId, onContinue }: {
  flow: BookingFlow;
  places: readonly PlaceOption[];
  placeId: string | null;
  onPlace: (id: string | null) => void;
  /** The customer's own address, when they chose to have the car brought to them. */
  delivery: DeliverySetup;
  vehicleId: string | null;
  onSelect: (id: string) => void;
  /** The car the customer came from: first in the list. */
  presetVehicleId?: string;
  onContinue: () => void;
}) {
  const { formatCurrency } = useTenantBranding();
  // A company that takes cash for now has no payment step on its website (feat-030, spec 06).
  const cashSite = useCashCompany(useStaffBooking() === null) === true;
  const hasDates = flow.tripTouched && flow.tripValid;
  // The portal's New Rental. On a phone it also has a top bar and a bottom menu,
  // so nothing here may hold on to the little room between them.
  const staff = useStaffBooking() !== null;

  // The dates open above the cars, and the cars follow every change at once:
  // what the calendar shows is always what the list is filtered by.
  const [open, setOpen] = useState(false);
  const openDates = () => {
    if (!hasDates) flow.updateTrip({});
    setOpen(true);
  };

  // While the calendar is on screen the foot steps out of its way (staff, phone).
  const panelRef = useRef<HTMLDivElement>(null);
  const [panelSeen, setPanelSeen] = useState(false);
  useEffect(() => {
    const panel = panelRef.current;
    if (!staff || !open || !panel) return;
    setPanelSeen(true);
    const watch = new IntersectionObserver(([entry]) => setPanelSeen(entry.isIntersecting));
    watch.observe(panel);
    return () => {
      watch.disconnect();
      setPanelSeen(false);
    };
  }, [staff, open]);

  // Opening the dates from the foot, or closing them from below, would leave the
  // person somewhere down the cars: bring the place and the dates back into view.
  const barRef = useRef<HTMLDivElement>(null);
  const wasOpen = useRef(open);
  useEffect(() => {
    if (wasOpen.current === open) return;
    wasOpen.current = open;
    if (staff && window.innerWidth < 1024) barRef.current?.scrollIntoView({ block: "nearest" });
  }, [staff, open]);

  // Before dates: everything the company has online, priced by the day.
  const fleet = useVehicles({ enabled: !hasDates });
  const current = useMemo<CarItem[]>(
    () =>
      hasDates
        ? flow.cars.map((car) => ({ vehicle: car.vehicle, fleet: car.fleet, quote: car.quote }))
        : fleet.vehicles.map((vehicle) => ({ vehicle, fleet: toFleetVehicle(vehicle), quote: null })),
    [hasDates, flow.cars, fleet.vehicles],
  );
  const loading = hasDates ? flow.carsLoading : fleet.isLoading;
  const failed = hasDates ? flow.carsError : fleet.isError;
  // While new dates are being checked the last cars stay, dimmed, instead of
  // the list blinking away. Nothing can be paid for until the new answer is in.
  const last = useRef<CarItem[] | null>(null);
  if (!loading && !failed) last.current = current;
  const checking = loading && last.current !== null;
  const priced = checking && last.current ? last.current : current;

  /* ── filters ─────────────────────────────────────────────────────────── */
  const [type, setType] = useState<string | null>(null);
  const [fuel, setFuel] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<SortKey>("cheap");

  // A car kept at one branch is only offered there.
  const known = useMemo(() => new Set(places.map((p) => p.id)), [places]);
  const here = useMemo(
    () =>
      priced.filter(({ vehicle }) => {
        const pinned = vehicle.pickupLocationId;
        return !pinned || !known.has(pinned) || pinned === placeId;
      }),
    [priced, known, placeId],
  );

  const types = useMemo(() => optionsOf(here, (car) => car.fleet.categoryLabel), [here]);
  // "Electric" is often a type and a fuel: one chip is enough.
  const fuels = useMemo(() => optionsOf(here, (car) => car.fleet.fuelType).filter((value) => !types.includes(value)), [here, types]);

  const shown = useMemo(() => {
    const price = (car: CarItem) => (car.quote ? rentalPrice(car.quote) : (openingRate(car.fleet)?.amount ?? Number.POSITIVE_INFINITY));
    const found = new Set(filterVehicles(here.map((car) => car.fleet), { ...EMPTY_FILTERS, search }).map((v) => v.id));
    return here
      .filter(
        (car) =>
          found.has(car.vehicle.id) &&
          (!type || car.fleet.categoryLabel === type) &&
          (!fuel || car.fleet.fuelType === fuel),
      )
      .sort((a, b) => {
        if (a.vehicle.id === presetVehicleId) return -1;
        if (b.vehicle.id === presetVehicleId) return 1;
        if (sort === "new") return (b.vehicle.year ?? 0) - (a.vehicle.year ?? 0);
        return sort === "cheap" ? price(a) - price(b) : price(b) - price(a);
      });
  }, [here, search, type, fuel, sort, presetVehicleId]);

  // Free cars that are only kept at another place: said, not hidden.
  const elsewhere = useMemo(() => {
    const counts = new Map<string, number>();
    for (const { vehicle } of priced) {
      const pinned = vehicle.pickupLocationId;
      if (pinned && pinned !== placeId && known.has(pinned)) counts.set(pinned, (counts.get(pinned) ?? 0) + 1);
    }
    return [...counts].flatMap(([id, count]) => {
      const place = places.find((p) => p.id === id);
      return place ? [{ place, count }] : [];
    });
  }, [priced, places, placeId, known]);

  const [details, setDetails] = useState<string | null>(null);
  const detailsCar = priced.find((car) => car.vehicle.id === details) ?? null;

  /* ── the chosen car, and the line that sums it up ────────────────────── */
  const chosen = vehicleId ? (here.find((car) => car.vehicle.id === vehicleId) ?? null) : null;
  const chosenName = chosen?.fleet.name ?? null;
  const [lastName, setLastName] = useState<string | null>(null);
  useEffect(() => {
    if (chosenName) setLastName(chosenName);
  }, [chosenName]);
  const notFree = hasDates && !loading && !failed && vehicleId !== null && chosen === null;
  const place = places.find((p) => p.id === placeId) ?? places[0];
  const toMe = placeId === TO_ME;
  const needsAddress = toMe && delivery.address === "";
  const { trip } = flow;
  const tripLabel = `${prettyDate(trip.pickupDate)} to ${prettyDate(trip.dropoffDate)} (${flow.days} ${flow.days === 1 ? "day" : "days"})`;

  const cost = (quote: QuoteResult) => (
    <>
      <Strong>{formatCurrency(rentalPrice(quote))}</Strong>
      {depositOf(quote) > 0 ? <>, plus a {formatCurrency(depositOf(quote))} refundable deposit</> : null}
    </>
  );

  let overview: React.ReactNode;
  if (!hasDates) overview = "Pick your dates to see which cars are free and the full price.";
  else if (loading) overview = "Checking which cars are free…";
  else if (notFree) overview = `${lastName ?? "That car"} isn't free here on those dates. Choose another car.`;
  else if (chosen && needsAddress) overview = "Pick your address above to see the full price.";
  else if (chosen?.quote && toMe) {
    overview = (
      <>
        We bring the <Strong>{chosen.fleet.name}</Strong> to <Strong>{delivery.address}</Strong> on{" "}
        <Strong>{prettyDate(trip.pickupDate)} at {formatClockLabel(trip.pickupTime)}</Strong> and collect it there on{" "}
        <Strong>{prettyDate(trip.dropoffDate)} at {formatClockLabel(trip.dropoffTime)}</Strong> for {cost(chosen.quote)}.
      </>
    );
  } else if (chosen?.quote) {
    overview = (
      <>
        You will pick up the <Strong>{chosen.fleet.name}</Strong> from <Strong>{place?.label ?? "the company's address"}</Strong> on{" "}
        <Strong>{prettyDate(trip.pickupDate)} at {formatClockLabel(trip.pickupTime)}</Strong> until{" "}
        <Strong>{prettyDate(trip.dropoffDate)} at {formatClockLabel(trip.dropoffTime)}</Strong>
        {place?.returnTo ? <>, return it to <Strong>{place.returnTo}</Strong>,</> : null} for {cost(chosen.quote)}.
      </>
    );
  } else if (failed) overview = tripLabel;
  else if (here.length === 0) overview = `No cars are free here, ${tripLabel}.`;
  else overview = `${here.length} ${here.length === 1 ? "car is" : "cars are"} free here, ${tripLabel}. Choose a car.`;

  return (
    // In the portal on a phone the page already has its 16px sides (feat-044, 02.27).
    <div className={cn("mx-auto flex w-full max-w-[64rem] flex-1 flex-col px-5 sm:px-8", staff && "max-md:px-0 max-md:sm:px-0")}>
      <h1 className="mb-3 pr-12 text-[24px] font-medium tracking-[-0.03em] text-pv-fg sm:text-[28px]">Choose your car</h1>

      <div
        ref={barRef}
        className={
          staff
            ? "grid gap-2 pb-3 pt-2 sm:grid-cols-2 lg:pt-0"
            : "sticky top-0 z-20 -mx-5 grid gap-2 bg-pv-bg/20 px-5 pb-3 pt-2 backdrop-blur-2xl sm:-mx-8 sm:grid-cols-2 sm:px-8 lg:static lg:mx-0 lg:bg-transparent lg:px-0 lg:pt-0 lg:backdrop-blur-none"
        }
      >
        <PlacePicker places={places} placeId={placeId} onPlace={onPlace} />
        <button
          type="button"
          aria-expanded={open}
          onClick={open ? () => setOpen(false) : openDates}
          className={cn(BAR_FIELD, "cursor-pointer text-left", open && "border-pv-primary")}
          // Grows for the return date, which takes a second line on a phone.
          style={{ height: "auto", minHeight: 54, paddingBlock: 6 }}
        >
          <CalendarDays aria-hidden className="size-[18px] shrink-0 text-pv-primary" />
          <span className="min-w-0 flex-1">
            <span className="block text-[12px] font-medium text-pv-muted-fg">Dates and times</span>
            <span className="block text-[15px] font-semibold text-pv-fg">
              {open || hasDates ? (
                <>
                  <span style={{ whiteSpace: "nowrap" }}>{prettyDate(trip.pickupDate)}, {formatClockLabel(trip.pickupTime)} to</span>{" "}
                  <span style={{ whiteSpace: "nowrap" }}>{prettyDate(trip.dropoffDate)}, {formatClockLabel(trip.dropoffTime)}</span>
                </>
              ) : (
                "Pick your dates"
              )}
            </span>
          </span>
          <ChevronDown aria-hidden className={cn("size-4 shrink-0 text-pv-muted-fg transition-transform duration-200", open && "rotate-180")} />
        </button>
      </div>

      {toMe ? <DeliveryAddress {...delivery} /> : null}
      {open ? (
        <div ref={panelRef}>
          <TripPanel
            flow={flow}
            onClear={() => {
              flow.replaceTrip(null);
              setOpen(false);
            }}
            onClose={() => setOpen(false)}
            done={staff ? (hasDates && !loading && here.length > 0 ? `See ${here.length} free ${here.length === 1 ? "car" : "cars"}` : "Done") : undefined}
          />
        </div>
      ) : null}
      {/* Staff on a phone: four boxes in view at once, not a row that runs off the side. */}
      {staff ? (
        <div className="pb-3.5 pt-1 sm:hidden">
          <PhoneHeading icon={CarFront} title="Cars" note={loading || failed ? undefined : hasDates ? `${here.length} free` : `${here.length} in all`} />
          <div className="grid grid-cols-2 gap-2">
            <label className="flex h-12 min-w-0 items-center gap-2 rounded-2xl border border-pv-fg/[0.09] bg-pv-card px-3 focus-within:border-pv-primary">
              <Search aria-hidden className="size-3.5 shrink-0 text-pv-muted-fg" />
              <input
                type="search"
                value={search}
                placeholder="Search cars"
                aria-label="Search cars"
                onChange={(event) => setSearch(event.target.value)}
                className="min-w-0 flex-1 bg-transparent text-[16px] text-pv-fg outline-none placeholder:text-pv-muted-fg"
              />
            </label>
            <FilterSelect label="Sort by" value={sort} options={SORTS} onChange={(value) => setSort(value as SortKey)} />
            {types.length > 1 ? (
              <FilterSelect
                label="Type"
                value={type ?? ""}
                options={[["", "All types"], ...types.map((value) => [value, value] as const)]}
                onChange={(value) => setType(value || null)}
                wide={fuels.length === 0}
              />
            ) : null}
            {types.length + fuels.length > 1 && fuels.length > 0 ? (
              <FilterSelect
                label="Fuel"
                value={fuel ?? ""}
                options={[["", "All fuels"], ...fuels.map((value) => [value, value] as const)]}
                onChange={(value) => setFuel(value || null)}
                wide={types.length < 2}
              />
            ) : null}
          </div>
        </div>
      ) : null}
      <div className={cn("flex items-center gap-2 overflow-x-auto pb-2.5 pt-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden", staff && "max-sm:hidden")}>
        <label className="flex h-9 w-[10.5rem] shrink-0 items-center gap-2 rounded-full border border-pv-fg/[0.09] bg-pv-card/70 px-3.5 focus-within:border-pv-primary">
          <Search aria-hidden className="size-3.5 shrink-0 text-pv-muted-fg" />
          <input
            type="search"
            value={search}
            placeholder="Search cars"
            aria-label="Search cars"
            onChange={(event) => setSearch(event.target.value)}
            className="min-w-0 flex-1 bg-transparent text-[16px] text-pv-fg outline-none placeholder:text-pv-muted-fg sm:text-[13px]"
          />
        </label>
        <Chip on={sort === "cheap"} onClick={() => setSort("cheap")}>Cheapest</Chip>
        <Chip on={sort === "dear"} onClick={() => setSort("dear")}>Most expensive</Chip>
        <Chip on={sort === "new"} onClick={() => setSort("new")}>Newest</Chip>
        {types.length > 1 || fuels.length > 0 ? <span aria-hidden className="h-5 w-px shrink-0 bg-pv-fg/10" /> : null}
        {types.length > 1
          ? types.map((value) => (
              <Chip key={value} on={type === value} onClick={() => setType(type === value ? null : value)}>{value}</Chip>
            ))
          : null}
        {types.length + fuels.length > 1
          ? fuels.map((value) => (
              <Chip key={value} on={fuel === value} onClick={() => setFuel(fuel === value ? null : value)}>{value}</Chip>
            ))
          : null}
      </div>

      {/* Three across and two down. On a phone the foot stays at the bottom of the window. */}
      <div className="flex-1 pb-4 lg:flex-none">
        {loading && !checking ? (
          <div aria-busy aria-label="Loading cars" className={GRID}>
            {[0, 1, 2, 3, 4, 5].map((n) => <Skeleton key={n} className="min-h-[240px] rounded-3xl bg-pv-fg/[0.06]" />)}
          </div>
        ) : failed ? (
          <Empty title="We couldn't load the cars" body="Please try again in a moment." />
        ) : shown.length > 0 ? (
          <ul aria-label="Cars" aria-busy={checking} className={cn(GRID, "transition-opacity duration-200", checking && "opacity-50")}>
            {shown.map((car) => (
              <CarCard
                key={car.vehicle.id}
                car={car}
                selected={vehicleId === car.vehicle.id}
                onOpen={() => setDetails(car.vehicle.id)}
                onSelect={() => onSelect(car.vehicle.id)}
              />
            ))}
          </ul>
        ) : here.length > 0 ? (
          <Empty
            title="No cars match"
            body={hasDates ? "Other cars are free on these dates." : "Try another search or filter."}
            action={{ label: "Show all cars", onClick: () => { setType(null); setFuel(null); setSearch(""); } }}
          />
        ) : elsewhere.length > 0 ? (
          <Empty
            title={`Nothing is free at ${place?.label ?? "this address"}`}
            body={`There ${elsewhere[0].count === 1 ? "is 1 car" : `are ${elsewhere[0].count} cars`} at ${elsewhere[0].place.label}.`}
            action={{ label: elsewhere[0].count === 1 ? "Show it" : "Show them", onClick: () => onPlace(elsewhere[0].place.id) }}
          />
        ) : (
          <Empty title="Nothing is free then" body="Try moving your trip by a day or two." action={open ? undefined : { label: "Change dates", onClick: openDates }} />
        )}
      </div>
      {!loading && here.length > 0 && elsewhere.length > 0 ? (
        <p className="flex shrink-0 flex-wrap justify-center gap-x-5 gap-y-1 pb-3">
          {elsewhere.map(({ place: other, count }) => (
            <button key={other.id} type="button" onClick={() => onPlace(other.id)} className={cn(QUIET_LINK, "text-[13.5px] text-pv-primary underline hover:text-pv-primary-hover")}>
              {carsAt(count, other.label)}
            </button>
          ))}
        </p>
      ) : null}

      <div
        // Wider than the cars by its own side padding at every size, so its words and
        // button line up with them and never touch the edge of the bar.
        className={cn(
          "sticky bottom-0 z-20 -mx-5 flex flex-col gap-3 border-t border-pv-fg/[0.08] bg-pv-bg/90 px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3.5 backdrop-blur-md sm:-mx-8 sm:px-8 lg:flex-row lg:items-center lg:justify-between lg:gap-8 lg:pb-3 lg:pt-3",
          // Edge to edge, and down onto the portal's bottom menu (61px of the 72px the page leaves for it).
          staff && "max-md:-bottom-[11px] max-md:-mx-4 max-md:-mb-[11px] max-md:gap-2.5 max-md:px-4 max-md:pb-3 max-md:pt-3 max-md:sm:-mx-4 max-md:sm:px-4",
          staff && open && panelSeen && "max-lg:static",
        )}
      >
        <p aria-live="polite" className={cn("text-pretty text-[14px] leading-snug text-pv-muted-fg lg:max-w-[42rem]", notFree && "text-pv-danger")}>
          {overview}
        </p>
        <button
          type="button"
          disabled={hasDates && (!chosen?.quote || loading || needsAddress)}
          onClick={hasDates ? onContinue : openDates}
          className={cn(PRIMARY_BUTTON, "shrink-0 lg:w-auto lg:px-9")}
        >
          {hasDates ? (cashSite ? "Continue" : "Continue to payment") : "Pick your dates"}
        </button>
      </div>

      <CarDialog
        car={detailsCar}
        tripLabel={tripLabel}
        selected={detailsCar?.vehicle.id === vehicleId}
        hasDates={hasDates}
        minimumAge={flow.rules.minimumAge}
        onClose={() => setDetails(null)}
        onSelect={() => {
          if (details) onSelect(details);
          setDetails(null);
        }}
        onPickDates={() => {
          if (details) onSelect(details);
          setDetails(null);
          openDates();
        }}
      />
    </div>
  );
}

const GRID = "grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3";
/** 16:9, like a camera. On a computer it gives up height first, so two rows fit a short window. */
const PHOTO = "aspect-[16/9] w-full lg:aspect-auto lg:h-[clamp(8.25rem,calc((100dvh-30.5rem)/2),10.875rem)]";

const carsAt = (count: number, place: string) => `${count} more ${count === 1 ? "car" : "cars"} at ${place}`;

function Strong({ children }: { children: React.ReactNode }) {
  return <b className="font-semibold text-pv-fg">{children}</b>;
}

function optionsOf(cars: readonly CarItem[], pick: (car: CarItem) => string | null): string[] {
  return [...new Set(cars.map(pick).filter((value): value is string => !!value))].sort((a, b) => a.localeCompare(b));
}

const SORTS = [["cheap", "Cheapest"], ["dear", "Most expensive"], ["new", "Newest"]] as const satisfies readonly (readonly [SortKey, string])[];

/** One filter as a box that says its name and its answer; a tap opens the phone's own list. */
function FilterSelect({ label, value, options, onChange, wide = false }: {
  label: string;
  value: string;
  options: readonly (readonly [string, string])[];
  onChange: (value: string) => void;
  /** Across both columns, when it would stand alone. */
  wide?: boolean;
}) {
  return (
    <label className={cn("relative flex h-12 min-w-0 items-center gap-1.5 rounded-2xl border border-pv-fg/[0.09] bg-pv-card px-3 focus-within:border-pv-primary", wide && "col-span-2")}>
      <span className="min-w-0 flex-1">
        <span className="block text-[11px] font-medium leading-tight text-pv-muted-fg">{label}</span>
        <span className="block truncate text-[13px] font-semibold leading-tight text-pv-fg">{options.find(([key]) => key === value)?.[1] ?? options[0][1]}</span>
      </span>
      <ChevronDown aria-hidden className="size-3.5 shrink-0 text-pv-muted-fg" />
      <select aria-label={label} value={value} onChange={(event) => onChange(event.target.value)} className="absolute inset-0 size-full cursor-pointer text-[16px] opacity-0">
        {options.map(([key, text]) => <option key={key} value={key}>{text}</option>)}
      </select>
    </label>
  );
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        "h-9 shrink-0 cursor-pointer rounded-full border px-4 text-[13px] font-medium transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pv-primary/40",
        on ? "border-pv-primary bg-pv-primary/[0.06] text-pv-primary" : "border-pv-fg/[0.09] bg-pv-card/70 text-pv-fg hover:bg-pv-card",
      )}
    >
      {children}
    </button>
  );
}

function CarCard({ car, selected, onOpen, onSelect }: {
  car: CarItem;
  selected: boolean;
  onOpen: () => void;
  onSelect: () => void;
}) {
  const { formatCurrency } = useTenantBranding();
  const rate = openingRate(car.fleet);
  const price = car.quote ? rentalPrice(car.quote) : rate?.amount;
  const deposit = car.quote ? depositOf(car.quote) : 0;
  // A photo that no longer loads falls back to the drawing, never to an empty box.
  const [broken, setBroken] = useState(false);
  return (
    <li
      className={cn(
        "relative isolate flex flex-col overflow-hidden rounded-3xl border bg-pv-card transition-colors duration-200",
        selected ? "border-pv-primary ring-1 ring-pv-primary" : "border-pv-fg/[0.08] hover:border-pv-fg/20",
      )}
    >
      {/* The whole card opens the details; Select sits above this. */}
      <button
        type="button"
        onClick={onOpen}
        aria-label={`Details of ${car.fleet.name}`}
        className="absolute inset-0 z-10 cursor-pointer rounded-3xl focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-pv-primary/40"
      />
      <span className={cn("relative block overflow-hidden bg-pv-tint/50", PHOTO)}>
        {car.fleet.photoUrl && !broken ? (
          // eslint-disable-next-line @next/next/no-img-element -- operator-supplied hosts
          <img
            src={car.fleet.photoUrl}
            alt=""
            loading="lazy"
            onError={() => setBroken(true)}
            // A little below the middle: the wheels matter more than the sky.
            className="absolute inset-0 size-full object-cover object-[50%_60%]"
          />
        ) : (
          <span className="absolute inset-0 grid place-items-center">
            <IllustratedCar id={`sb${car.vehicle.id.replace(/[^a-zA-Z0-9]/g, "")}`} className="h-[80%] w-auto max-w-[80%]" />
          </span>
        )}
        {selected ? (
          <span className="absolute right-3 top-3 grid size-7 place-items-center rounded-full bg-pv-primary text-pv-primary-fg">
            <Check aria-hidden className="size-4" strokeWidth={2.5} />
          </span>
        ) : null}
      </span>
      <span className="flex shrink-0 items-center justify-between gap-3 px-4 py-2.5">
        <span className="min-w-0">
          <span className="block truncate text-[15px] font-semibold tracking-[-0.01em] text-pv-fg">{car.fleet.name}</span>
          <span className="block truncate text-[12.5px] text-pv-muted-fg">
            {[...new Set([car.fleet.year, car.fleet.categoryLabel, car.fleet.fuelType].filter(Boolean))].join(" · ")}
          </span>
          {price ? (
            <span className="mt-0.5 block text-[14px] font-semibold tabular-nums text-pv-fg">
              {formatCurrency(price)} <span className="font-normal text-pv-muted-fg">{car.quote ? "total" : rate ? RATE_PERIOD_EACH[rate.period] : null}</span>
            </span>
          ) : null}
          {deposit > 0 ? <span className="block text-[12px] tabular-nums text-pv-muted-fg">+ {formatCurrency(deposit)} refundable deposit</span> : null}
        </span>
        <button
          type="button"
          aria-pressed={selected}
          aria-label={selected ? `${car.fleet.name}, selected` : `Select ${car.fleet.name}`}
          onClick={onSelect}
          className={cn(
            "relative z-20 h-9 shrink-0 cursor-pointer rounded-full px-4 text-[13px] font-semibold transition-colors duration-200 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-pv-primary/30",
            selected ? "bg-pv-primary text-pv-primary-fg" : "bg-pv-primary/[0.08] text-pv-primary hover:bg-pv-primary/[0.14]",
          )}
        >
          {selected ? "Selected" : "Select"}
        </button>
      </span>
    </li>
  );
}

function Empty({ title, body, action }: { title: string; body: string; action?: { label: string; onClick: () => void } }) {
  return (
    <div className="flex min-h-[16rem] flex-col items-center justify-center text-center">
      <p className="text-[17px] font-semibold text-pv-fg">{title}</p>
      <p className="mt-1 text-[14px] text-pv-muted-fg">{body}</p>
      {action ? <button type="button" onClick={action.onClick} className={cn(PRIMARY_BUTTON, "mt-5 w-auto")}>{action.label}</button> : null}
    </div>
  );
}
