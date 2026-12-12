/**
 * The tenant's booking rules, resolved once.
 *
 * Every fallback in here is a decision, and the decisions are ported from v1 —
 * where they are scattered across three files that do not agree with each
 * other. Pulling them into one pure function is the point: the sidebar, the
 * validator and the calendar all ask the same object, so they cannot drift.
 */

import type { Tenant } from "@nw/contexts/TenantContext";
import type { PickupLocation } from "@nw/lib/vehicles/types";

import { buildTimeSlots, normalizeClock } from "./time-utils";
import type { DeliveryOption } from "@nw/lib/stores/booking-store";

/**
 * Fallback minimum driver age when `tenants.minimum_rental_age` is unset.
 *
 * v1 disagrees with itself: `apps/booking/src/app/booking/page.tsx:147` uses
 * `|| 18`, while `MultiStepBookingWidget.tsx:3550` — the validator that
 * actually blocks the booking in the live multi-step flow — uses `|| 21`.
 *
 * v2 picks 21, once, here. The two failure modes are not symmetrical: refusing
 * a 19-year-old an operator would have accepted costs a booking the operator
 * can recover by setting the column; renting to someone under an operator's
 * (unset) policy is an insurance and compliance problem that cannot be undone.
 * The conservative floor is the right default for a value nobody configured.
 *
 * Note `??`, not `||`: `||` would treat a deliberate 0 as unset.
 */
export const DEFAULT_MINIMUM_RENTAL_AGE = 21;

/** v1's fallbacks for the duration and notice rules. */
export const DEFAULT_MAX_RENTAL_DAYS = 90;
export const DEFAULT_LEAD_TIME_HOURS = 24;
export const DEFAULT_MONTHLY_TIER_DAYS = 30;

export interface DeliveryModeAvailability {
  fixed: boolean;
  location: boolean;
  area: boolean;
  /** Every enabled mode, in presentation order. */
  enabled: DeliveryOption[];
  /**
   * True when the customer has a real choice to make. With one enabled mode
   * there is nothing to ask — v1 renders the plain address fields instead of a
   * radio group with a single option in it.
   */
  showChooser: boolean;
}

export interface DayHours {
  open: string;
  close: string;
  slots: readonly string[];
}

export interface BookingRules {
  /**
   * Minimum billable hours: `max(1, min_rental_days * 24 + min_rental_hours)`.
   * Ported verbatim from MultiStepBookingWidget.tsx:2545 and :3151.
   */
  minRentalHours: number;
  maxRentalDays: number;
  leadTimeHours: number;
  minimumAge: number;
  monthlyTierDays: number;
  /** The OPERATOR's zone — lead time is judged there, not in the customer's. */
  operatorTimezone: string;
  /** Selectable pickup / return times, bounded by working hours when enforced. */
  timeSlots: string[];
  workingHours: { open: string; close: string } | null;
  /**
   * Each weekday's own hours, Sunday first; null is a closed day. Only the
   * simple booking (feat-025) sets it, and only when the company is not open
   * around the clock. Read it through `slotsOn`.
   */
  week?: readonly (DayHours | null)[];
  /** Staff (`forStaff`): no notice needed, and all of today can be picked. */
  fromToday?: boolean;
  bufferMinutes: number;
  installmentsEnabled: boolean;
  smsConsentRequired: boolean;
  /**
   * Whether money is taken at the end of this form.
   *
   * Always true today, and the constant is deliberate. v1's "enquiry" tenants —
   * who are quoted a total but charged nothing until key handover — are chosen
   * by a HARDCODED ID LIST in `apps/booking/src/config/tenant-config.ts`
   * (`isEnquiryBasedTenant`), not by any column. `tenants.enquiries_enabled` is
   * a different setting entirely: it shows an "Enquiry" button in v1's nav for
   * customers whose dates have no availability, and it is on by default. Wiring
   * this to that column would silently stop collecting payment from every
   * tenant who has it on — which is most of them.
   *
   * The field exists so the payment workstream has one place to make this real
   * once there is a column that means it. See the handoff.
   */
  collectPaymentUpfront: boolean;
  fixedPickupAddress: string | null;
  fixedReturnAddress: string | null;
}

/**
 * `America/Chicago` is v1's hardcoded last resort (MultiStepBookingWidget.tsx:3174)
 * when neither the customer nor the tenant names a zone. Kept so a lead-time
 * rejection here matches one there.
 */
const FALLBACK_TIMEZONE = "America/Chicago";

export function deriveBookingRules(tenant: Tenant | null): BookingRules {
  const minDays = tenant?.min_rental_days ?? 0;
  const minHours = tenant?.min_rental_hours ?? 1;

  const enforceWorkingHours =
    tenant?.working_hours_enabled === true &&
    tenant?.working_hours_always_open !== true;

  const open = normalizeClock(tenant?.working_hours_open);
  const close = normalizeClock(tenant?.working_hours_close);

  return {
    minRentalHours: Math.max(1, minDays * 24 + minHours),
    maxRentalDays: tenant?.max_rental_days ?? DEFAULT_MAX_RENTAL_DAYS,
    leadTimeHours: tenant?.booking_lead_time_hours ?? DEFAULT_LEAD_TIME_HOURS,
    minimumAge: tenant?.minimum_rental_age ?? DEFAULT_MINIMUM_RENTAL_AGE,
    monthlyTierDays:
      tenant?.monthly_tier_days && tenant.monthly_tier_days > 0
        ? tenant.monthly_tier_days
        : DEFAULT_MONTHLY_TIER_DAYS,
    operatorTimezone: tenant?.timezone ?? FALLBACK_TIMEZONE,
    // Quarter hours (:00 / :15 / :30 / :45) — the booking flow and the vehicle
    // page both offer every slot in here, so they must share the one step.
    timeSlots: buildTimeSlots({ enforceWorkingHours, open, close, stepMinutes: 15 }),
    workingHours: enforceWorkingHours && open && close ? { open, close } : null,
    bufferMinutes: tenant?.buffer_time_minutes ?? 0,
    installmentsEnabled: tenant?.installments_enabled === true,
    smsConsentRequired: tenant?.integration_twilio_sms === true,
    collectPaymentUpfront: true,
    fixedPickupAddress: nonEmpty(tenant?.fixed_pickup_address),
    fixedReturnAddress: nonEmpty(tenant?.fixed_return_address),
  };
}

/** The notice a company asks for is for customers. Its hours still apply. */
export function forStaff(rules: BookingRules): BookingRules {
  return { ...rules, leadTimeHours: 0, fromToday: true };
}

/** The times offered on one day: that weekday's own, or the same list every day. */
export function slotsOn(rules: BookingRules, isoDate: string): readonly string[] {
  if (!rules.week) return rules.timeSlots;
  return hoursOn(rules, isoDate)?.slots ?? [];
}

/** One day's opening hours; null when it is closed, or when no hours apply. */
export function hoursOn(rules: BookingRules, isoDate: string): DayHours | null {
  return rules.week?.[new Date(`${isoDate}T00:00:00Z`).getUTCDay()] ?? null;
}

/**
 * The simple booking's rules: half hours only, and the hours of each day as
 * the portal's Availability page saves them. `working_hours_open` / `_close`
 * are an older single pair which that page no longer writes, so a company
 * that opened its evenings there still showed 9 to 5 here. A missing value
 * reads as it does on the older booking site (`hooks/useWorkingHours.ts`).
 */
export function deriveSimpleBookingRules(tenant: Tenant | null): BookingRules {
  const base = deriveBookingRules(tenant);
  const halfHours = (slots: readonly string[]) => slots.filter((slot) => /:(00|30)$/.test(slot));
  const allDay = halfHours(buildTimeSlots({ enforceWorkingHours: false, open: null, close: null, stepMinutes: 15 }));
  if (!tenant || (tenant.working_hours_always_open ?? true) || tenant.working_hours_enabled === false) {
    return { ...base, timeSlots: allDay, workingHours: null };
  }
  const day = (
    enabled: boolean | null,
    from: string | null,
    to: string | null,
    usual: { enabled: boolean; open: string; close: string },
  ): DayHours | null => {
    if (!(enabled ?? usual.enabled)) return null;
    const open = normalizeClock(from) ?? usual.open;
    const close = normalizeClock(to) ?? usual.close;
    return { open, close, slots: halfHours(buildTimeSlots({ enforceWorkingHours: true, open, close, stepMinutes: 15 })) };
  };
  const weekday = { enabled: true, open: "09:00", close: "17:00" };
  const weekend = { enabled: false, open: "10:00", close: "14:00" };
  return {
    ...base,
    timeSlots: allDay,
    workingHours: null,
    week: [
      day(tenant.sunday_enabled, tenant.sunday_open, tenant.sunday_close, weekend),
      day(tenant.monday_enabled, tenant.monday_open, tenant.monday_close, weekday),
      day(tenant.tuesday_enabled, tenant.tuesday_open, tenant.tuesday_close, weekday),
      day(tenant.wednesday_enabled, tenant.wednesday_open, tenant.wednesday_close, weekday),
      day(tenant.thursday_enabled, tenant.thursday_open, tenant.thursday_close, weekday),
      day(tenant.friday_enabled, tenant.friday_open, tenant.friday_close, weekday),
      day(tenant.saturday_enabled, tenant.saturday_open, tenant.saturday_close, weekend),
    ],
  };
}

function nonEmpty(raw: string | null | undefined): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  return trimmed === "" ? null : trimmed;
}

/**
 * Which of the three pickup/return arrangements this tenant actually offers.
 *
 * Ported from apps/booking/src/app/booking/page.tsx:437-445. Two details carry
 * real weight:
 *
 *  - `fixed` defaults to TRUE when the column is null. A tenant with nothing
 *    configured still has to be bookable from their own address, and an empty
 *    mode list would take the vehicle off sale.
 *  - `location` needs BOTH the flag and at least one location row. The flag on
 *    its own would render an empty picker the customer cannot satisfy — and
 *    this tenant has three location rows with the flag OFF, which is precisely
 *    the case that would go wrong if the rows alone were consulted.
 */
export function resolveDeliveryModes(
  tenant: Tenant | null,
  pickupLocations: readonly PickupLocation[],
): DeliveryModeAvailability {
  const fixed = tenant?.fixed_address_enabled ?? true;
  const location =
    tenant?.multiple_locations_enabled === true && pickupLocations.length > 0;
  const area = tenant?.area_around_enabled === true;

  const enabled: DeliveryOption[] = [];
  if (fixed) enabled.push("fixed");
  if (location) enabled.push("location");
  if (area) enabled.push("area");

  // Nothing enabled at all is a broken configuration; self-pickup is the only
  // arrangement that needs no extra setting, so it is the safe floor.
  if (enabled.length === 0) {
    return {
      fixed: true,
      location: false,
      area: false,
      enabled: ["fixed"],
      showChooser: false,
    };
  }

  return { fixed, location, area, enabled, showChooser: enabled.length > 1 };
}
