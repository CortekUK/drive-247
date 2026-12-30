"use client";

import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { X } from "lucide-react-nw";

import { useStaffBooking } from "@nw/components/booking/staff-booking";
import { supabase } from "@nw/integrations/supabase/client";
import { useTenant } from "@nw/contexts/TenantContext";
import { useVehicles } from "@nw/hooks/use-vehicles";
import { getEffectiveDeliveryRadius, getTierFeeRange, resolveDeliveryFee, type DeliveryTierConfig } from "@nw/lib/domain";
import type { DeliveryCircle } from "@nw/lib/google-places";
import { useBookingStore, useHydrateBookingStore, type BookingFormState } from "@nw/lib/stores/booking-store";
import { cn } from "@nw/lib/utils";

import { deliveryLegsFor, useWhereSetup } from "../book/steps/where-step";
import { useBookingFlow, type DeliveryLegs } from "../book/use-booking-flow";
import { CodeScreen, RequestScreen, StepsScreen } from "./after-pay";
import { ChooseScreen, type PlaceOption } from "./choose-screen";
import { emailProved } from "./email-proof";
import { readBooking, readDraft, writeBooking, writeDraft, type PaidBooking } from "./paid-stash";
import { PaySkeleton } from "./pay-form";
import { PayScreen } from "./pay-screen";
import { TO_ME } from "./place-picker";

const CLOSE =
  "absolute right-4 top-4 z-30 grid size-10 cursor-pointer place-items-center rounded-full text-pv-muted-fg transition-colors duration-200 hover:bg-pv-fg/[0.05] hover:text-pv-fg focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-pv-primary/25 sm:right-8 sm:top-5";
const NO_ADDRESS = "The company will confirm the address";

/** The address picked from the list, kept for this tab. One that was only typed is never in here. */
const ADDRESS_KEY = "drive247-v2-delivery-address";
interface PickedAddress {
  text: string;
  /** Kilometres from the company, which a price by distance is worked out from. */
  km: number | null;
}
const NOWHERE: PickedAddress = { text: "", km: null };
const readAddress = (): PickedAddress => {
  try {
    const saved = JSON.parse(window.sessionStorage.getItem(ADDRESS_KEY) ?? "null") as Partial<PickedAddress> | null;
    return typeof saved?.text === "string" ? { text: saved.text, km: typeof saved.km === "number" ? saved.km : null } : NOWHERE;
  } catch {
    return NOWHERE;
  }
};
const same = (a: string | null, b: string | null) => !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * The simple booking (feat-025, Northwind only): choose, pay, confirm the
 * email, then finish the rest on the rental's own page in the portal.
 *
 *   /booking              place, dates and car
 *   /booking?step=pay     details and card; the code and the list follow on the
 *                         same screen once it is paid
 *
 * Every company on this site books here, whoever takes its payments. It runs on
 * the same trip, price and booking code as the older five-screen flow in `../book`.
 *
 * The portal's New Rental is this same page with staff around it
 * (`staff-booking.tsx`): a change made here shows in both places.
 */
export function SimpleBookingPage({ presetVehicleId }: { presetVehicleId?: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const staff = useStaffBooking();
  const searchParams = useSearchParams();
  const hydrated = useHydrateBookingStore();
  const where = useWhereSetup();
  const pickupLocationId = useBookingStore((s) => s.pickupLocationId);
  const deliveryOption = useBookingStore((s) => s.deliveryOption);

  /* ── the place: one choice, returned to the same one ─────────────────── */

  /**
   * Where a car collected at this point comes back. A company can list one place
   * twice, with one price to hand the car over there and another to collect it
   * ($65 and $10 at the same airport): the return is then the second of the two.
   * Null: this point hands cars over and does not take them back, so the car
   * returns to the company's own address and only the pickup is charged for.
   */
  const returnIdFor = useCallback(
    (pickupId: string): string | null => {
      const pickup = where.pickupLocations.find((l) => l.id === pickupId);
      if (!pickup || pickup.isReturnEnabled) return pickupId;
      const twin =
        where.returnLocations.find((l) => same(l.address, pickup.address)) ??
        where.returnLocations.find((l) => same(l.name, pickup.name));
      return twin?.id ?? null;
    },
    [where],
  );
  const base = where.rules.fixedReturnAddress ?? where.rules.fixedPickupAddress;

  // "Deliver to my address", at the company's one price each way, or at the price
  // its distance bands give the address that was picked.
  const { tenant } = useTenant();
  const prices = useMemo<DeliveryTierConfig>(
    () => ({
      delivery_tiers_enabled: tenant?.delivery_tiers_enabled,
      delivery_distance_tiers: tenant?.delivery_distance_tiers,
      area_delivery_fee: Number(tenant?.area_delivery_fee ?? 0) || 0,
      delivery_max_distance_km: tenant?.delivery_max_distance_km,
    }),
    [tenant?.delivery_tiers_enabled, tenant?.delivery_distance_tiers, tenant?.area_delivery_fee, tenant?.delivery_max_distance_km],
  );
  const reachKm = useMemo(() => {
    const set = Number(tenant?.pickup_area_radius_km ?? tenant?.return_area_radius_km ?? 0) || 0;
    const own = getEffectiveDeliveryRadius(prices, set);
    return own.allowOutOfRadius ? Number.POSITIVE_INFINITY : own.radiusKm;
  }, [prices, tenant?.pickup_area_radius_km, tenant?.return_area_radius_km]);
  const circle = useMemo<DeliveryCircle | null>(() => {
    const lat = Number(tenant?.area_center_lat ?? NaN);
    const lon = Number(tenant?.area_center_lon ?? NaN);
    return reachKm > 0 && Number.isFinite(lat) && Number.isFinite(lon) ? { lat, lon, radiusKm: reachKm } : null;
  }, [tenant?.area_center_lat, tenant?.area_center_lon, reachKm]);
  // Without a centre there is no distance, so nothing to price by.
  const toMe = where.modes.area && (!where.tiersActive || circle !== null);
  const miles = tenant?.distance_unit !== "km";
  const reach =
    circle && Number.isFinite(reachKm) ? `${Number((miles ? reachKm * 0.621371 : reachKm).toFixed(1))} ${miles ? "miles" : "km"} of us` : null;
  const [picked, setAddress] = useState<PickedAddress>(NOWHERE);
  const address = picked.text;
  useEffect(() => setAddress(readAddress()), []);

  const places = useMemo<PlaceOption[]>(() => {
    const own = where.rules.fixedPickupAddress;
    const points: PlaceOption[] = where.modes.location
      ? where.pickupLocations.map((l) => {
          const back = returnIdFor(l.id);
          return {
            id: l.id,
            label: l.name,
            address: l.address,
            fee: l.deliveryFee + (back === null ? 0 : (where.locationsById.get(back)?.deliveryFee ?? l.deliveryFee)),
            returnTo: back === null ? base : null,
          };
        })
      : [];
    const list = where.modes.fixed && own ? [{ id: null, label: own, address: own, fee: 0 }, ...points] : points;
    // Never the only choice: then there is nowhere to open on before an address is picked.
    if (!toMe || list.length === 0) return list;
    const unknown = where.tiersActive && picked.km === null;
    const each = unknown ? (getTierFeeRange(prices)?.min ?? 0) : resolveDeliveryFee(picked.km, prices).fee;
    return [...list, { id: TO_ME, label: "Deliver to my address", address: reach ? `Within ${reach}` : null, fee: each * 2, from: unknown }];
  }, [where, returnIdFor, base, toMe, prices, picked.km, reach]);
  /*
    Nothing chosen yet: the car they came for decides, else the first place that
    has any cars. A company can keep every car at its branches and none at its
    own address, and opening on an empty list would look like a closed shop.
  */
  const fleet = useVehicles();
  const firstPlace = useMemo(() => {
    const wanted = fleet.vehicles.find((v) => v.id === presetVehicleId)?.pickupLocationId;
    const choice =
      places.find((p) => p.id !== null && p.id === wanted) ??
      places.find((p) => fleet.vehicles.some((v) => !v.pickupLocationId || v.pickupLocationId === p.id)) ??
      places[0];
    return choice?.id ?? null;
  }, [fleet.vehicles, places, presetVehicleId]);
  const chosenPlace =
    deliveryOption === "fixed"
      ? places.find((p) => p.id === null)
      : deliveryOption === "area"
        ? places.find((p) => p.id === TO_ME)
        : places.find((p) => p.id !== null && p.id === pickupLocationId);
  const placeId = chosenPlace ? chosenPlace.id : firstPlace;
  const placesReady = !where.loading && !fleet.isLoading;
  const place = places.find((p) => p.id === placeId);
  const placeLabel =
    placeId === TO_ME ? `Delivered to ${address}` : place ? (place.returnTo ? `${place.label}. Return to ${place.returnTo}` : place.label) : NO_ADDRESS;

  /** One place, as the booking keeps it. */
  const whereFor = useCallback(
    (id: string | null): Partial<BookingFormState> => {
      if (id === TO_ME) {
        return {
          deliveryOption: "area",
          pickupLocationId: null,
          returnLocationId: null,
          sameAsPickup: true,
          returnToBase: false,
          pickupAddress: picked.text,
          deliveryKm: picked.km,
        };
      }
      const back = id === null ? null : returnIdFor(id);
      return {
        deliveryOption: id === null ? "fixed" : "location",
        pickupLocationId: id,
        returnLocationId: back === id ? null : back,
        sameAsPickup: back === id,
        returnToBase: id !== null && back === null,
        deliveryKm: null,
      };
    },
    [picked, returnIdFor],
  );
  const setPlace = useCallback((id: string | null) => useBookingStore.getState().patch(whereFor(id)), [whereFor]);
  const pickAddress = useCallback((text: string, km: number | null) => {
    const next = { text, km };
    try {
      window.sessionStorage.setItem(ADDRESS_KEY, JSON.stringify(next));
    } catch {
      // Storage blocked: the address still works until the page is reloaded.
    }
    setAddress(next);
  }, []);
  // Hold what is on screen in the store, which is what the booking is written from.
  useEffect(() => {
    if (!hydrated || !placesReady) return;
    const s = useBookingStore.getState();
    const wanted = whereFor(placeId);
    if (Object.entries(wanted).some(([key, value]) => s[key as keyof BookingFormState] !== value)) s.patch(wanted);
    // Nothing else is sold before payment here.
    if (Object.keys(s.selectedExtras).length > 0 || s.addUnlimitedMileage) {
      s.patch({ selectedExtras: {}, addUnlimitedMileage: false });
    }
  }, [hydrated, placesReady, placeId, whereFor]);

  const deliveryFor = useCallback<DeliveryLegs>(
    (vehicle) =>
      deliveryLegsFor(
        vehicle,
        { ...useBookingStore.getState(), ...whereFor(placeId) },
        where,
      ),
    [placeId, where, whereFor],
  );
  const flow = useBookingFlow({ deliveryFor, simple: true });
  const { chooseCar, replaceTrip, restored } = flow;

  /* ── the screen ──────────────────────────────────────────────────────── */

  const [paid, setPaid] = useState<PaidBooking | null>(null);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    // A plain visit to /booking (no step in the address) is a new booking: the
    // last one paid in this tab is forgotten, or the tab stayed on "Almost there".
    const fresh = !searchParams?.get("step") && !["payment_intent", "redirect_status", "resume"].some((key) => searchParams?.has(key));
    if (fresh) writeBooking("paid", null);
    setPaid(fresh ? null : readBooking("paid"));
    setLoaded(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Read once: the address changes under us, and these say how they arrived.
  const [arrivedToPay] = useState(
    () => !!searchParams && ["payment_intent", "redirect_status", "resume"].some((key) => searchParams.has(key)),
  );
  const requested = searchParams?.get("step") ?? null;
  // "extras" and "code" are kept so old and shared links still land somewhere sensible.
  const wantsPay = requested === null ? arrivedToPay : ["pay", "extras", "code"].includes(requested);
  const payVehicle = arrivedToPay && presetVehicleId ? presetVehicleId : flow.vehicleId;
  const canPay = payVehicle !== null && (flow.tripTouched || arrivedToPay) && (placeId !== TO_ME || address !== "");

  // While a card may be being charged the screen stays, even on the browser's Back.
  const [paying, setPaying] = useState(false);
  const step: "choose" | "pay" = payVehicle !== null && (paying || (wantsPay && canPay)) ? "pay" : "choose";

  const go = useCallback((next: "choose" | "pay") => {
    window.history.pushState(null, "", next === "pay" ? `${window.location.pathname}?step=pay` : window.location.pathname);
    window.scrollTo(0, 0);
  }, []);

  // Straight from a car's own page: that car is already picked.
  const presetDone = useRef(false);
  useEffect(() => {
    if (!presetVehicleId || !restored || presetDone.current) return;
    if (!placesReady) return;
    presetDone.current = true;
    chooseCar(presetVehicleId);
    // Open where that car is kept, whatever place an earlier visit left behind.
    setPlace(firstPlace);
  }, [presetVehicleId, restored, chooseCar, placesReady, firstPlace, setPlace]);

  const toPayment = () => {
    if (!flow.vehicleId) return;
    const s = useBookingStore.getState();
    s.startVehicle(flow.vehicleId);
    s.patch({
      pickupDate: flow.trip.pickupDate,
      pickupTime: flow.trip.pickupTime,
      dropoffDate: flow.trip.dropoffDate,
      dropoffTime: flow.trip.dropoffTime,
    });
    go("pay");
  };

  // Leaving the card screen with an unpaid booking made by a failed try: let
  // the car go, so it is free again for them and for everybody else.
  const letGo = useCallback(() => {
    const draft = readDraft();
    if (!draft || draft.unsure) return;
    const done = () => {
      writeDraft(null);
      void queryClient.invalidateQueries();
    };
    if (staff) {
      // The portal's New Rental: staff are signed in and may write their company's rentals.
      void supabase
        .from("rentals")
        .update({ status: "Cancelled", cancellation_reason: "customer_requested" })
        .eq("id", draft.rentalId)
        .eq("status", "Pending")
        .eq("payment_status", "pending")
        .then(({ error }) => {
          if (!error) done();
        });
      return;
    }
    // feat-024 privacy: a visitor cannot write rentals, so the booking site's server does it.
    void fetch("/api/booking/result", {
      method: "POST",
      headers: { "content-type": "application/json" },
      // Still sent when the page itself is going away.
      keepalive: true,
      body: JSON.stringify({ action: "release", rentalId: draft.rentalId }),
    })
      .then((res) => {
        if (res.ok) done();
      })
      .catch(() => {});
  }, [queryClient, staff]);

  const released = useRef(false);
  useEffect(() => {
    if (step === "pay") {
      released.current = false;
      return;
    }
    if (!loaded || paid || released.current) return;
    released.current = true;
    letGo();
  }, [step, loaded, paid, letGo]);

  // The same when they leave the page itself: the cross, a link, or closing the
  // tab. Never while a card may be being charged, nor back from the bank's page,
  // where the money can have moved before we know it.
  const onLeave = useRef(() => {});
  onLeave.current = () => {
    if (!paying && !paid && !arrivedToPay) letGo();
  };
  useEffect(() => {
    const leave = () => onLeave.current();
    window.addEventListener("pagehide", leave);
    return () => {
      window.removeEventListener("pagehide", leave);
      leave();
    };
  }, []);

  /* ── after the payment ───────────────────────────────────────────────── */

  const [opening, setOpening] = useState(false);
  const keepPaid = useCallback((next: PaidBooking) => {
    writeBooking("paid", next);
    writeBooking("pending", null);
    writeDraft(null);
    setPaid(next);
  }, []);

  const handlePaid = useCallback(
    (next: PaidBooking) => {
      if (staff) {
        // Staff are signed in already: straight to the rental.
        writeBooking("pending", null);
        writeDraft(null);
        setOpening(true);
        replaceTrip(null);
        chooseCar(null);
        staff.onPaid(next.rentalId, next.notice);
        return;
      }
      // Already signed in with a code, Google or Apple: nothing to prove again.
      keepPaid({ ...next, confirmed: emailProved(next.email) });
      window.history.replaceState(null, "", `${window.location.pathname}?step=pay`);
      window.scrollTo(0, 0);
    },
    [keepPaid, staff, replaceTrip, chooseCar],
  );

  // The trip is booked: forget it however they leave this screen, or the next
  // booking opens on the same car and days and says that car is not free.
  const paidRental = paid?.rentalId ?? null;
  useEffect(() => {
    if (!paidRental || !restored) return;
    replaceTrip(null);
    chooseCar(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paidRental, restored]);

  const openRental = () => {
    if (!paid) return;
    setOpening(true);
    writeBooking("paid", null);
    router.push(`/portal/rentals/${paid.rentalId}`);
  };

  /** A request whose car was let go before it was sent: back to the cars. */
  const chooseAgain = () => {
    writeBooking("paid", null);
    setPaid(null);
    go("choose");
  };

  const ready = hydrated && loaded && restored && placesReady;
  // In the portal on a phone the page already has its 16px sides (feat-044, 02.27).
  const side = staff && "max-md:px-0 max-md:sm:px-0";

  return (
    // On a phone the portal's page keeps room at its end for the bottom menu. This
    // box must grow with its content, or the last button lies behind that menu.
    <div className={cn("relative flex flex-col", staff ? "min-h-full flex-1 max-md:flex-[1_0_auto]" : "min-h-dvh")}>
      {staff ? (
        <button type="button" onClick={staff.onClose} aria-label="Close and go to rentals" title="Close" className={cn(CLOSE, "max-md:-right-2.5", step === "choose" && "max-sm:top-2")}>
          <X aria-hidden className="size-5" strokeWidth={1.75} />
        </button>
      ) : (
        <Link href="/" aria-label="Close and go to the home page" title="Close" className={CLOSE}>
          <X aria-hidden className="size-5" strokeWidth={1.75} />
        </Link>
      )}
      {!ready || (staff && opening) ? (
        <main className={cn("flex-1 px-5 pt-16 sm:px-8", side)}>
          <PaySkeleton />
        </main>
      ) : paid ? (
        <main className={cn("flex flex-1 flex-col px-5 pb-10 pt-16 sm:px-8 sm:pt-20", side)}>
          <div className="my-auto w-full">
            {paid.confirmed && paid.request ? (
              <RequestScreen paid={paid} onGo={openRental} onAgain={chooseAgain} opening={opening} />
            ) : paid.confirmed ? (
              <StepsScreen paid={paid} onGo={openRental} opening={opening} />
            ) : (
              <CodeScreen
                paid={paid}
                onAgain={chooseAgain}
                onEmail={(email) => {
                  useBookingStore.getState().set("customerEmail", email);
                  keepPaid({ ...paid, email });
                }}
                onSignedIn={() => keepPaid({ ...paid, confirmed: true })}
              />
            )}
          </div>
        </main>
      ) : step === "pay" && payVehicle ? (
        <main className={cn("flex-1 px-5 pb-10 pt-6 sm:px-8 sm:pt-8", side)}>
          <PayScreen vehicleId={payVehicle} placeLabel={placeLabel} onBack={() => go("choose")} onPaid={handlePaid} onBusyChange={setPaying} />
        </main>
      ) : (
        <main className="flex flex-1 flex-col pt-4">
          <ChooseScreen
            flow={flow}
            places={places}
            placeId={placeId}
            onPlace={setPlace}
            delivery={{ address, onAddress: pickAddress, circle, reach }}
            vehicleId={flow.vehicleId}
            onSelect={chooseCar}
            presetVehicleId={presetVehicleId}
            onContinue={toPayment}
          />
        </main>
      )}
    </div>
  );
}
