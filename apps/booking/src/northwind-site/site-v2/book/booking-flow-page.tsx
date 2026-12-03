"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";

import { Skeleton } from "@nw/components/ui/skeleton";
import { useRentalExtras } from "@nw/hooks/use-rental-extras";
import { useTenantBranding } from "@nw/hooks/use-tenant-branding";
import { useBookingStore, useHydrateBookingStore } from "@nw/lib/stores/booking-store";
import { cn } from "@nw/lib/utils";

import { CarList, carsForPlace } from "./steps/car-list";
import { CheckoutSteps } from "./steps/checkout-steps";
import { FLOW_COLUMN, FlowFrame, QUIET_LINK, STEP_ORDER, StepActions, StepHeading, StepNotice, type Step } from "./steps/step-shell";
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
  // The showroom always has a car on show: the cheapest, until another is tapped.
  useEffect(() => {
    if (step === "car" && !flow.carsLoading && cars.length > 0 && !chosen) flow.chooseCar(cars[0].vehicle.id);
  }, [step, flow, cars, chosen]);
  // The chosen car's extras, loaded here so Continue goes straight to the right
  // screen: extras when there is something to add, else your details.
  const chosenId = chosen?.vehicle.id ?? null;
  const chosenExtras = useRentalExtras({
    vehicleId: chosenId,
    startDate: flow.tripValid ? flow.trip.pickupDate : null,
    endDate: flow.tripValid ? flow.trip.dropoffDate : null,
  });
  const extrasPending = chosenId !== null && chosenExtras.isLoading;
  const [waitingForExtras, setWaitingForExtras] = useState(false);
  const afterCar = (car: NonNullable<typeof chosen>): Step =>
    chosenExtras.extras.length > 0 || car.quote.unlimitedMileage.available ? "extras" : "pay";
  // Continue was tapped before the extras arrived: move on once they do.
  useEffect(() => {
    if (!waitingForExtras || extrasPending || !chosen) return;
    setWaitingForExtras(false);
    go(afterCar(chosen));
  }, [waitingForExtras, extrasPending, chosen]); // eslint-disable-line react-hooks/exhaustive-deps
  const whereLine = hydrated ? describeWhere(where, store) : null;
  const tripLine = `${prettyDate(flow.trip.pickupDate)} to ${prettyDate(flow.trip.dropoffDate)} · ${flow.days} ${flow.days === 1 ? "day" : "days"}`;

  if (!flow.restored || !hydrated) return <BookingFlowSkeleton />;

  if (step === "extras" || step === "pay") {
    return (
      <FlowFrame step={step}>
        {store.vehicleId ? (
          <CheckoutSteps vehicleId={store.vehicleId} step={step} go={go} where={whereLine} />
        ) : (
          <StepNotice title="Choose a car first" body="Pick your car, then add extras and pay." action={{ label: "Choose a car", onClick: () => go("car") }} />
        )}
      </FlowFrame>
    );
  }

  return (
    <FlowFrame step={step}>
      <div key={step} className="qb-screen">
        {step === "when" ? (
          <>
            <StepHeading title="When do you need it?" lead="Pick the day and time you collect the car, and when you bring it back." />
            <WhenStep flow={flow} />
            <StepActions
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
          </>
        ) : step === "where" ? (
          <>
            <StepHeading title="Where do you want it?" lead="Tell us where you will collect the car." />
            {where.loading ? (
              <div className={cn(FLOW_COLUMN, "mt-10 space-y-3")}>
                <Skeleton className="h-16 w-full rounded-2xl bg-pv-fg/[0.06]" />
                <Skeleton className="h-16 w-full rounded-2xl bg-pv-fg/[0.06]" />
              </div>
            ) : (
              <WhereStep setup={where} />
            )}
            <StepActions
              onBack={() => go("when")}
              summary={tripLine}
              action={{ label: "Continue", disabled: where.loading || !whereComplete(where, store), onClick: () => go("car") }}
            />
          </>
        ) : (
          <>
            <StepHeading title="Choose your car" lead={`Free from ${prettyDate(flow.trip.pickupDate)} to ${prettyDate(flow.trip.dropoffDate)}, priced for the whole trip.`} />
            {flow.tripValid && presetVehicleId && !flow.carsLoading && !cars.some((c) => c.vehicle.id === presetVehicleId) ? (
              <p role="status" className="mx-auto mt-6 max-w-xl text-center text-[13px] leading-relaxed text-pv-primary">
                {flow.bookedCars.find((v) => v.id === presetVehicleId)?.name ?? "The car you chose"} isn&apos;t free on these dates. Change
                the dates, or pick another car below.
              </p>
            ) : null}
            {flow.tripValid ? (
              <CarList
                cars={cars}
                loading={flow.carsLoading}
                error={flow.carsError}
                chosen={chosen}
                onChoose={(id) => flow.chooseCar(id)}
                continuing={waitingForExtras}
                onContinue={() => {
                  if (!chosen) return;
                  saveTrip();
                  useBookingStore.getState().startVehicle(chosen.vehicle.id);
                  if (extrasPending) setWaitingForExtras(true);
                  else go(afterCar(chosen));
                }}
                onBack={() => go("where")}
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
              <div className="mt-9">
                <StepNotice title="Choose your dates first" body="Pick when you need the car, then choose it." action={{ label: "Choose dates", onClick: () => go("when") }} />
              </div>
            )}
            {flow.tripValid && !flow.carsLoading && cars.length === 0 ? (
              <div className="mt-4 flex justify-center">
                <button type="button" onClick={() => go("where")} className={cn(QUIET_LINK, "px-2 py-1")}>
                  Back
                </button>
              </div>
            ) : null}
          </>
        )}
      </div>
    </FlowFrame>
  );
}

/** The page while it loads, shaped like the first screen so nothing jumps. */
export function BookingFlowSkeleton() {
  const bar = "bg-pv-fg/[0.06]";
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-5" aria-busy aria-label="Loading">
      <Skeleton className={cn("h-11 w-3/4 max-w-[460px] rounded-xl", bar)} />
      <Skeleton className={cn("mt-4 h-4 w-full max-w-[380px]", bar)} />
      <div className="mt-10 w-full max-w-[32rem] space-y-7">
        <Skeleton className={cn("h-12 w-full rounded-lg", bar)} />
        <Skeleton className={cn("h-12 w-full rounded-lg", bar)} />
      </div>
      <Skeleton className={cn("mt-9 h-12 w-full max-w-[28rem] rounded-full", bar)} />
    </div>
  );
}
