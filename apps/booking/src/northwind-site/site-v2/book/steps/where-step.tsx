"use client";

import { useEffect, useMemo } from "react";
import { MapPin } from "lucide-react-nw";

import { carPickupArrangement } from "@nw/components/booking/car-pickup-arrangement";
import { describeLocationOption, fixedReturnSecondary, requiredLegs } from "@nw/components/booking/booking-form-logic";
import { deriveBookingRules, resolveDeliveryModes, type BookingRules, type DeliveryModeAvailability } from "@nw/components/booking/booking-rules";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@nw/components/ui/select";
import { useTenant } from "@nw/contexts/TenantContext";
import { usePickupLocations } from "@nw/hooks/use-pickup-locations";
import { useTenantBranding } from "@nw/hooks/use-tenant-branding";
import { getTierFeeRange, hasActiveTiers } from "@nw/lib/domain";
import { useBookingStore, type BookingFormState, type DeliveryOption } from "@nw/lib/stores/booking-store";
import { cn } from "@nw/lib/utils";
import type { QuoteDeliverySelection } from "@nw/lib/quote/types";
import type { PickupLocation, Vehicle } from "@nw/lib/vehicles/types";
import {
  CheckboxRow,
  FIELD_TRIGGER_CLASS,
  FieldLabel,
  ModeCard,
  Pill,
  SELECT_CONTENT,
  SELECT_ITEM_CLASS,
  TextField,
} from "@nw/site-v2/booking/field-primitives";
import { ICON_TILE } from "@nw/site-v2/kit";

/**
 * Screen 2: where. How the customer gets the car (collect from us, a pickup
 * point, or delivery) and the place itself. Written straight into the booking
 * store, which the checkout reads, so nothing is asked twice. A car the
 * operator keeps at one location still overrides this at checkout.
 */

export interface WhereSetup {
  rules: BookingRules;
  modes: DeliveryModeAvailability;
  pickupLocations: readonly PickupLocation[];
  returnLocations: readonly PickupLocation[];
  locationsById: ReadonlyMap<string, PickupLocation>;
  /** Delivery priced by distance: no fee can be shown before the address is measured. */
  tiersActive: boolean;
  loading: boolean;
}

export function useWhereSetup(): WhereSetup {
  const { tenant } = useTenant();
  const { pickupLocations, returnLocations, byId, isLoading } = usePickupLocations();
  const rules = useMemo(() => deriveBookingRules(tenant), [tenant]);
  const modes = useMemo(() => resolveDeliveryModes(tenant, pickupLocations), [tenant, pickupLocations]);
  const tiersActive = hasActiveTiers({
    delivery_tiers_enabled: tenant?.delivery_tiers_enabled,
    delivery_distance_tiers: tenant?.delivery_distance_tiers,
    area_delivery_fee: tenant?.area_delivery_fee,
    delivery_max_distance_km: tenant?.delivery_max_distance_km,
  });
  return useMemo(
    () => ({ rules, modes, pickupLocations, returnLocations, locationsById: byId, tiersActive, loading: isLoading }),
    [rules, modes, pickupLocations, returnLocations, byId, tiersActive, isLoading],
  );
}

/**
 * The two legs a car's price is quoted with, worked out the way the checkout
 * does (`useVehicleBooking`): a car kept at one pickup point is collected
 * there, otherwise the customer's choice on this screen.
 */
export function deliveryLegsFor(vehicle: Vehicle, s: BookingFormState, setup: WhereSetup) {
  const pinned = carPickupArrangement(vehicle.pickupLocationId, setup.pickupLocations, setup.returnLocations);
  const mode: DeliveryOption = pinned ? "location" : currentMode(s.deliveryOption, setup.modes);
  const pickupId = pinned ? pinned.location.id : s.pickupLocationId;
  const sameAsPickup = pinned && pinned.returnLocations.length === 1 ? true : s.sameAsPickup;
  const leg = (locationId: string | null, address: string): QuoteDeliverySelection => {
    if (mode === "fixed") return { mode: "fixed" };
    if (mode === "location") {
      const location = locationId ? setup.locationsById.get(locationId) : undefined;
      return { mode: "location", fee: location ? location.deliveryFee : null };
    }
    return { mode: "area", addressSelected: !setup.tiersActive && address.trim() !== "", distanceKm: null };
  };
  const pickup = leg(pickupId, s.pickupAddress);
  return { pickup, return: sameAsPickup ? pickup : leg(s.returnLocationId, s.returnAddress) };
}

/** The arrangement on screen: the stored one while the tenant still offers it, else the first. */
export function currentMode(stored: DeliveryOption | null, modes: DeliveryModeAvailability): DeliveryOption {
  return stored && modes.enabled.includes(stored) ? stored : (modes.enabled[0] ?? "fixed");
}

/** Whether the answers on this screen are enough to go on. */
export function whereComplete(setup: WhereSetup, s: BookingFormState): boolean {
  const mode = currentMode(s.deliveryOption, setup.modes);
  const canChooseReturn = canChooseReturnLeg(mode, setup);
  const required = requiredLegs(mode, s.sameAsPickup || !canChooseReturn, setup.rules.fixedPickupAddress);
  if (mode === "location") {
    if (!s.pickupLocationId || !setup.pickupLocations.some((l) => l.id === s.pickupLocationId)) return false;
    if (required.return && !s.returnLocationId) return false;
    return true;
  }
  if (required.pickup && s.pickupAddress.trim() === "") return false;
  if (required.return && s.returnAddress.trim() === "") return false;
  return true;
}

function canChooseReturnLeg(mode: DeliveryOption, setup: WhereSetup) {
  return mode === "fixed" ? setup.rules.fixedPickupAddress === null : setup.returnLocations.length > 0 || mode === "area";
}

export function WhereStep({ setup }: { setup: WhereSetup }) {
  const { tenant } = useTenant();
  const { formatCurrency } = useTenantBranding();
  const form = useBookingStore();
  const { rules, modes, pickupLocations, returnLocations } = setup;
  const mode = currentMode(form.deliveryOption, modes);
  const canChooseReturn = canChooseReturnLeg(mode, setup);
  const required = requiredLegs(mode, form.sameAsPickup || !canChooseReturn, rules.fixedPickupAddress);

  // Hold the arrangement on screen in the store, so the checkout agrees with it.
  useEffect(() => {
    if (!setup.loading && form.deliveryOption !== mode) form.set("deliveryOption", mode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setup.loading, mode, form.deliveryOption]);

  const areaFee = useMemo(() => {
    const tiers = {
      delivery_tiers_enabled: tenant?.delivery_tiers_enabled,
      delivery_distance_tiers: tenant?.delivery_distance_tiers,
      area_delivery_fee: tenant?.area_delivery_fee,
      delivery_max_distance_km: tenant?.delivery_max_distance_km,
    };
    const range = getTierFeeRange(tiers);
    if (hasActiveTiers(tiers) && range) return `from ${formatCurrency(range.min)}`;
    const flat = tenant?.area_delivery_fee ?? 0;
    return flat > 0 ? `+${formatCurrency(flat)}` : "Free";
  }, [tenant, formatCurrency]);

  return (
    <div className="mx-auto mt-8 w-full max-w-xl space-y-5 sm:mt-10">
      {modes.showChooser ? (
        <div role="radiogroup" aria-label="How you get the car" className="grid grid-cols-1 gap-3">
          {modes.fixed ? (
            <ModeCard
              selected={mode === "fixed"}
              onSelect={() => form.set("deliveryOption", "fixed")}
              title="Collect from us"
              badge={<Pill tone="positive">Free</Pill>}
              description={rules.fixedPickupAddress ?? "Pick the car up from our location and bring it back there."}
            />
          ) : null}
          {modes.location ? (
            <ModeCard
              selected={mode === "location"}
              onSelect={() => form.set("deliveryOption", "location")}
              title="Choose a pickup point"
              description="Collect from one of our locations."
            />
          ) : null}
          {modes.area ? (
            <ModeCard
              selected={mode === "area"}
              onSelect={() => form.set("deliveryOption", "area")}
              title="Deliver to me"
              badge={<Pill>{areaFee}</Pill>}
              description="We bring the car to your address and collect it after."
            />
          ) : null}
        </div>
      ) : null}

      {mode === "fixed" && rules.fixedPickupAddress && !modes.showChooser ? (
        <div className="flex items-start gap-3 rounded-2xl border border-pv-border bg-pv-card p-4">
          <span aria-hidden className={ICON_TILE}>
            <MapPin strokeWidth={1.75} className="size-4" />
          </span>
          <div className="min-w-0">
            <p className="text-[12px] font-medium text-pv-muted-fg">Collect from and return to</p>
            <p className="mt-0.5 text-[15px] font-semibold text-pv-fg">{rules.fixedPickupAddress}</p>
            {fixedReturnSecondary(rules) ? <p className="mt-1 text-[12px] text-pv-muted-fg">Return to {fixedReturnSecondary(rules)}</p> : null}
          </div>
        </div>
      ) : null}

      {mode === "location" ? (
        <LocationSelect
          id="where-pickup-location"
          label="Pickup point"
          locations={pickupLocations}
          value={form.pickupLocationId}
          onChange={(id) => form.set("pickupLocationId", id)}
          formatCurrency={formatCurrency}
        />
      ) : mode === "area" ? (
        <TextField
          id="where-delivery-address"
          label="Delivery address"
          value={form.pickupAddress}
          onChange={(value) => form.set("pickupAddress", value)}
          placeholder="Street, city, postcode"
          autoComplete="street-address"
          required
        />
      ) : rules.fixedPickupAddress === null ? (
        <TextField
          id="where-pickup-address"
          label="Pickup address"
          value={form.pickupAddress}
          onChange={(value) => form.set("pickupAddress", value)}
          placeholder="Where should we meet you?"
          autoComplete="street-address"
          required
        />
      ) : null}

      {canChooseReturn ? (
        <CheckboxRow id="where-same-return" checked={form.sameAsPickup} onChange={(checked) => form.set("sameAsPickup", checked)}>
          Return to the same place
        </CheckboxRow>
      ) : null}

      {canChooseReturn && !form.sameAsPickup ? (
        mode === "location" ? (
          <LocationSelect
            id="where-return-location"
            label="Return point"
            locations={returnLocations}
            value={form.returnLocationId}
            onChange={(id) => form.set("returnLocationId", id)}
            formatCurrency={formatCurrency}
          />
        ) : (
          <TextField
            id="where-return-address"
            label={mode === "area" ? "Collection address" : "Return address"}
            value={form.returnAddress}
            onChange={(value) => form.set("returnAddress", value)}
            placeholder={rules.fixedReturnAddress ?? rules.fixedPickupAddress ?? "Street, city, postcode"}
            autoComplete="street-address"
            required={required.return}
            optional={!required.return}
          />
        )
      ) : null}

      {mode === "area" ? (
        <p className="text-center text-[12px] leading-relaxed text-pv-muted-fg">
          If your address is outside our area, we confirm we can reach it before you pay.
        </p>
      ) : null}
    </div>
  );
}

function LocationSelect({
  id,
  label,
  locations,
  value,
  onChange,
  formatCurrency,
}: {
  id: string;
  label: string;
  locations: readonly PickupLocation[];
  value: string | null;
  onChange: (id: string) => void;
  formatCurrency: (amount: number) => string;
}) {
  if (locations.length === 0) {
    return <p className="rounded-xl bg-pv-muted px-4 py-3 text-[13px] text-pv-muted-fg">No locations are open for this right now.</p>;
  }
  return (
    <div className="space-y-1.5">
      <FieldLabel htmlFor={id} required>
        {label}
      </FieldLabel>
      <Select value={value ?? undefined} onValueChange={onChange}>
        <SelectTrigger id={id} aria-required className={FIELD_TRIGGER_CLASS}>
          <SelectValue placeholder="Choose a location" />
        </SelectTrigger>
        <SelectContent className={cn(SELECT_CONTENT)}>
          {locations.map((location) => (
            <SelectItem key={location.id} value={location.id} className={SELECT_ITEM_CLASS}>
              {describeLocationOption(location, formatCurrency)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

/** One short line for the bottom bar: where the car is collected. */
export function describeWhere(setup: WhereSetup, s: BookingFormState): string | null {
  const mode = currentMode(s.deliveryOption, setup.modes);
  if (mode === "location") return setup.pickupLocations.find((l) => l.id === s.pickupLocationId)?.name ?? null;
  if (mode === "area") return s.pickupAddress.trim() ? `Delivered to ${s.pickupAddress.trim()}` : null;
  return setup.rules.fixedPickupAddress ?? (s.pickupAddress.trim() || null);
}
