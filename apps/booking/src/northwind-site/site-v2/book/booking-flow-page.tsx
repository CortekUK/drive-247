"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";

import { Skeleton } from "@nw/components/ui/skeleton";
import { useTenantBranding } from "@nw/hooks/use-tenant-branding";
import { useBookingStore, useHydrateBookingStore } from "@nw/lib/stores/booking-store";
import { cn } from "@nw/lib/utils";
import { SITE_CONTAINER } from "@nw/site-v2/kit";

import { CarList, carsForPlace } from "./steps/car-list";
import { CheckoutSteps } from "./steps/checkout-steps";
import { STEP_ORDER, StepBar, StepHeading, StepNotice, StepProgress, type Step } from "./steps/step-shell";
import { WhenStep } from "./steps/when-step";
import { WhereStep, currentMode, deliveryLegsFor, describeWhere, useWhereSetup, whereComplete } from "./steps/where-step";
import { prettyDate } from "./trip-calendar";
import { useBookingFlow, type DeliveryLegs } from "./use-booking-flow";

/**
 * /booking (v2): one question per screen.
 *
 *   1  when     pickup and return, a date and a time each
 *   2  where    collect from us, a pickup point, or delivery
 *   3  car      the cars free for that trip, with the trip's total
 *   4  extras   anything to add to the car
 *   5  pay      who is driving, the bill, and the card
 *   →  after payment the customer sends their insurance document and
 *      verifies their ID, on the documents page, as before
 *
 * The screen lives in the URL (?step=) so the browser's back button moves
 * between them. The trip and the car come from `useBookingFlow`; where, extras
 * and pay go through the booking store and `useVehicleBooking`, the same code
 * the car page used, so the price and the payment are unchanged.
 *
 * `presetVehicleId` is set on /booking/<id> (a car chosen on the fleet page):
 * the same screens, with that car already picked.
 */

function isStep(value: string | null): value is Step {
  return value !== null && (STEP_ORDER as readonly string[]).includes(value);
}

export function BookingFlowPage({ presetVehicleId }: { presetVehicleId?: string } = {}) {
  const hydrated = useHydrateBookingStore();
  const store = useBookingStore();
  const where = useWhereSetup();
  // Each car is priced with how it is collected, so its total is the bill's.
  const { deliveryOption, pickupLocationId, returnLocationId, pickupAddress, returnAddress, sameAsPickup } = store;
  const deliveryFor = useCallback<DeliveryLegs>(
    (vehicle) =>
      deliveryLegsFor(
        vehicle,
        { ...useBookingStore.getState(), deliveryOption, pickupLocationId, returnLocationId, pickupAddress, returnAddress, sameAsPickup },
        where,
      ),
    [deliveryOption, pickupLocationId, returnLocationId, pickupAddress, returnAddress, sameAsPickup, where],
  );
  const flow = useBookingFlow({ deliveryFor });
  const { formatCurrency } = useTenantBranding();
  const searchParams = useSearchParams();

  // Back from the card's bank check, or a "finish your booking" email: open on pay.
  const [entry] = useState<Step | null>(() =>
    searchParams?.has("payment_intent") || searchParams?.has("redirect_status") || searchParams?.has("resume") ? "pay" : null,
  );
  const requested = searchParams?.get("step") ?? null;
  const step: Step = isStep(requested) ? requested : (entry ?? "when");

  // The step lives in the URL, changed in the browser only: no server trip, so
  // the next screen (or its skeleton) shows at once.
  const go = useCallback(
    (next: Step, options: { replace?: boolean } = {}) => {
      const params = new URLSearchParams(window.location.search);
      if (next === "when") params.delete("step");
      else params.set("step", next);
      const query = params.toString();
      const url = query === "" ? window.location.pathname : `${window.location.pathname}?${query}`;
      if (options.replace) window.history.replaceState(null, "", url);
      else window.history.pushState(null, "", url);
      if (window.scrollY > 0) window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
    },
    [],
  );

  // A car chosen on the fleet page starts the booking already picked.
  const presetDone = useRef(false);
  useEffect(() => {
    if (!presetVehicleId || !hydrated || !flow.restored || presetDone.current) return;
    presetDone.current = true;
    flow.chooseCar(presetVehicleId);
    if (entry === null) useBookingStore.getState().startVehicle(presetVehicleId);
  }, [presetVehicleId, hydrated, flow, entry]);

  /** The trip on screen, written where the checkout reads it. */
  const saveTrip = useCallback(() => {
    const s = useBookingStore.getState();
    s.patch({
      pickupDate: flow.trip.pickupDate,
      pickupTime: flow.trip.pickupTime,
      dropoffDate: flow.trip.dropoffDate,
      dropoffTime: flow.trip.dropoffTime,
    });
  }, [flow.trip]);

  const mode = currentMode(store.deliveryOption, where.modes);
  const cars = useMemo(
    () => carsForPlace(flow.results, mode, store.pickupLocationId, where.pickupLocations),
    [flow.results, mode, store.pickupLocationId, where.pickupLocations],
  );
  const chosen = flow.chosen && cars.some((c) => c.vehicle.id === flow.chosen?.vehicle.id) ? flow.chosen : null;
  const whereLine = hydrated ? describeWhere(where, store) : null;
  const tripLine = `${prettyDate(flow.trip.pickupDate)} to ${prettyDate(flow.trip.dropoffDate)} · ${flow.days} ${flow.days === 1 ? "day" : "days"}`;

  if (!flow.restored || !hydrated) return <BookingFlowSkeleton />;

  return (
    <div className={cn(SITE_CONTAINER, "pt-6 sm:pt-10")}>
      {step === "extras" || step === "pay" ? (
        store.vehicleId ? (
          <CheckoutSteps vehicleId={store.vehicleId} step={step} go={go} where={whereLine} />
        ) : (
          <>
            <StepProgress step={step} />
            <div className="mt-10">
              <StepNotice title="Choose a car first" body="Pick your car, then add extras and pay." action={{ label: "Choose a car", onClick: () => go("car") }} />
            </div>
          </>
        )
      ) : (
        <>
          <StepProgress step={step} />
          <div key={step} className="qb-screen">
            {step === "when" ? (
              <>
                <StepHeading title="When do you need it?" lead="Pick the day and time you collect the car, and when you bring it back." />
                <WhenStep flow={flow} />
              </>
            ) : step === "where" ? (
              <>
                <StepHeading title="Where do you want it?" lead="Tell us where you will collect the car." />
                {where.loading ? (
                  <Skeleton className="mx-auto mt-10 h-40 w-full max-w-xl rounded-2xl bg-pv-muted" />
                ) : (
                  <WhereStep setup={where} />
                )}
              </>
            ) : (
              <>
                <StepHeading title="Choose your car" lead={`Free from ${prettyDate(flow.trip.pickupDate)} to ${prettyDate(flow.trip.dropoffDate)}, priced for the whole trip.`} />
                {flow.tripValid && presetVehicleId && !flow.carsLoading && !cars.some((c) => c.vehicle.id === presetVehicleId) ? (
                  <p role="status" className="mx-auto mt-6 max-w-xl rounded-xl bg-pv-tint px-4 py-2.5 text-center text-[13px] text-pv-fg">
                    {flow.bookedCars.find((v) => v.id === presetVehicleId)?.name ?? "The car you chose"} isn&apos;t free on these dates. Change
                    the dates, or pick another car below.
                  </p>
                ) : null}
                {flow.tripValid ? (
                  <CarList
                    cars={cars}
                    loading={flow.carsLoading}
                    error={flow.carsError}
                    chosenId={chosen?.vehicle.id ?? null}
                    onChoose={(id) => flow.chooseCar(id)}
                    onChangeDates={() => go("when")}
                    onChangePlace={() => go("where")}
                    hiddenAt={
                      cars.length === 0 && flow.results.length > 0
                        ? (where.pickupLocations.find((l) => l.id === store.pickupLocationId)?.name ?? "this pickup point")
                        : null
                    }
                    pickupLocations={where.pickupLocations}
                  />
                ) : (
                  <div className="mt-8">
                    <StepNotice title="Choose your dates first" body="Pick when you need the car, then choose it." action={{ label: "Choose dates", onClick: () => go("when") }} />
                  </div>
                )}
              </>
            )}
          </div>

          {step === "when" ? (
            <StepBar
              summary={flow.tripValid ? tripLine : null}
              action={{
                label: "Continue",
                disabled: !flow.tripValid,
                onClick: () => {
                  saveTrip();
                  go("where");
                },
              }}
            />
          ) : step === "where" ? (
            <StepBar
              onBack={() => go("when")}
              summary={tripLine}
              action={{ label: "Continue", disabled: where.loading || !whereComplete(where, store), onClick: () => go("car") }}
            />
          ) : (
            <StepBar
              onBack={() => go("where")}
              summary={
                chosen ? (
                  <>
                    <span className="block truncate font-semibold text-pv-fg">{chosen.fleet.name}</span>
                    <span className="block truncate">{formatCurrency(chosen.quote.grandTotal)} for the trip</span>
                  </>
                ) : (
                  (whereLine ?? tripLine)
                )
              }
              action={{
                label: "Continue",
                disabled: !chosen || !flow.tripValid,
                onClick: () => {
                  if (!chosen) return;
                  saveTrip();
                  useBookingStore.getState().startVehicle(chosen.vehicle.id);
                  go("extras");
                },
              }}
            />
          )}
        </>
      )}
    </div>
  );
}

/** The page while it loads, shaped like the first screen so nothing jumps. */
export function BookingFlowSkeleton() {
  const bar = "bg-pv-muted";
  return (
    <div className={cn(SITE_CONTAINER, "pt-6 sm:pt-10")} aria-busy aria-label="Loading">
      <Skeleton className={cn("mx-auto h-1 w-[240px] rounded-full", bar)} />
      <div className="mx-auto mt-7 flex max-w-2xl flex-col items-center sm:mt-10">
        <Skeleton className={cn("h-10 w-3/4 max-w-[420px] rounded-xl", bar)} />
        <Skeleton className={cn("mt-3.5 h-4 w-full max-w-[420px]", bar)} />
      </div>
      <div className="mx-auto mt-8 w-full max-w-xl space-y-4 sm:mt-10">
        <Skeleton className={cn("h-[124px] w-full rounded-2xl", bar)} />
        <Skeleton className={cn("h-[124px] w-full rounded-2xl", bar)} />
      </div>
      <div aria-hidden className="h-24" />
    </div>
  );
}
