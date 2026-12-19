'use client';

import { useCallback, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';

import { supabase } from '@nw/integrations/supabase/client';
import { useTenant } from '@nw/contexts/TenantContext';
import { formatDateOnly, parseDateOnly, todayDateString } from '@nw/lib/domain';
import type { UnavailableReason } from '@nw/lib/vehicles/types';
import {
  FALLBACK_OPERATOR_TIMEZONE,
  heldDays,
  rentalInterval,
  timedClash,
  tripInterval,
  wallClockToMs,
  type HeldDays,
  type Interval,
  type TimedTrip,
} from '@nw/lib/vehicles/availability-time';
import { finishedRentalIds, proofFrom, type PastRental } from '@nw/lib/vehicles/finished-rentals';
import { useStaffBooking } from '@nw/components/booking/staff-booking';
import { isClockTime } from '@nw/components/booking/time-utils';

/* ══════════════════════════ the occupancy rule ══════════════════════════
 * Ported from apps/booking/src/lib/vehicle-availability.ts. Pure, so it can be
 * reused by the checkout guard and unit-tested without a client.
 */

/**
 * Rental statuses that still HOLD a vehicle — the car has not been released
 * back to the fleet. Anything outside this set (Cancelled, Rejected, Closed,
 * Completed) frees the car.
 */
export { OPEN_RENTAL_STATUSES } from '@nw/lib/vehicles/availability-rules';
import { OPEN_RENTAL_STATUSES, RELEASED_RENTAL_STATUSES, OUT_NOW_STATUSES, rentalOccupiesWindow as occupiesWindow, bufferOccupiesPickup, type OccupancyRental } from '@nw/lib/vehicles/availability-rules';
export type { OccupancyRental } from '@nw/lib/vehicles/availability-rules';
export function rentalOccupiesWindow(rental: OccupancyRental, reqStart: string, reqEnd: string, today: string = todayDateString()): boolean {
  return occupiesWindow(rental, reqStart, reqEnd, today);
}

/* ═════════════════════ fleet-wide availability filter ═════════════════════ */

interface AvailabilitySnapshot {
  unavailable: Map<string, UnavailableReason>;
  /** A block with `vehicle_id IS NULL` covers the window — nothing is bookable. */
  tenantWideBlock: boolean;
}

const EMPTY_SNAPSHOT: AvailabilitySnapshot = {
  unavailable: new Map(),
  tenantWideBlock: false,
};

const MINUTES_PER_DAY = 1440;

/**
 * The rentals that renew by themselves. Their end date is only the end of the
 * week already paid for, so here they are read as having no return date: the car
 * is not free until the renewals are paused or the rental is closed.
 */
async function loadRenewingRentals(tenantId: string): Promise<Set<string>> {
  const { data, error } = await (supabase as unknown as {
    rpc: (name: string, args: object) => PromiseLike<{ data: { id: string }[] | null; error: { message: string } | null }>;
  }).rpc('public_renewing_rentals', { p_tenant_id: tenantId });
  if (error) throw new Error(error.message || 'Failed to check availability');
  return new Set((data ?? []).map((row) => row.id));
}

/** Rentals closed lately: proof that a car which looks overdue has been out again since. */
async function loadRecentlyClosed(tenantId: string, today: string): Promise<PastRental[]> {
  const { data, error } = await supabase
    .rpc('public_vehicle_rentals', { p_tenant_id: tenantId })
    .select('id, vehicle_id, start_date, end_date, status')
    .in('status', ['Closed', 'Completed'])
    .not('vehicle_id', 'is', null)
    .gte('start_date', proofFrom(today));
  if (error) throw new Error(error.message || 'Failed to check availability');
  return (data ?? []) as PastRental[];
}

function shiftDays(dateString: string, days: number): string {
  const date = parseDateOnly(dateString);
  date.setDate(date.getDate() + days);
  return formatDateOnly(date);
}

export interface UseVehicleAvailabilityOptions {
  /** 'YYYY-MM-DD'. Both dates are required before anything is filtered. */
  startDate?: string | null;
  endDate?: string | null;
  /**
   * 'HH:MM' on the operator's clock. With both, a car is judged by the CLOCK:
   * one back at 10:00 is free again from 10:00 plus the turnaround buffer.
   * Without them the judgement is by whole days, as before.
   */
  pickupTime?: string | null;
  dropoffTime?: string | null;
  /** Escape hatch for callers that must defer the query. Defaults to true. */
  enabled?: boolean;
}

export interface UseVehicleAvailabilityResult {
  /** True unless something occupies this vehicle across the chosen window. */
  isAvailable: (vehicleId: string) => boolean;
  /** Why not, for a "Booked for these dates" badge. Null when available. */
  reasonFor: (vehicleId: string) => UnavailableReason | null;
  /**
   * Ids that are individually occupied. It does NOT include anything when
   * `tenantWideBlock` is set — the tenant blocked the whole fleet and we do not
   * know every id. Prefer `isAvailable` / `filterAvailable`, which fold that in.
   */
  unavailableVehicleIds: ReadonlySet<string>;
  /** Convenience for a grid that hides rather than greys out. */
  filterAvailable: <T extends { id: string }>(vehicles: readonly T[]) => T[];
  /** A tenant-wide block covers the window; nothing at all can be booked. */
  tenantWideBlock: boolean;
  /**
   * True when a complete date range was supplied, so the answers above are a
   * real judgement rather than the permissive default.
   */
  isFiltering: boolean;
  isLoading: boolean;
  isError: boolean;
  error: Error | null;
  refetch: () => Promise<void>;
}

/**
 * Which of the tenant's vehicles are free across a chosen date range.
 *
 * Three independent things can occupy a car, and all three are checked:
 *  1. an OPEN rental overlapping the window (see `rentalOccupiesWindow`);
 *  2. a `blocked_dates` row overlapping it — the operator marking the car out
 *     manually, e.g. listed on another platform. A row with `vehicle_id IS NULL`
 *     is tenant-wide and blocks the entire fleet;
 *  3. the tenant's turnaround buffer — pickup falling inside
 *     `buffer_time_minutes` after a completed rental handed the car back.
 *
 * WITH NO DATE RANGE THIS FILTERS NOTHING. The query does not even run. That is
 * deliberate: the fleet page lists the whole fleet before the customer has
 * chosen anything, and a hook that defaulted to "today" would quietly hide every
 * car that happens to be out this afternoon from a page whose job is to show
 * what the operator owns.
 *
 * It also fails OPEN while loading — an unresolved query reports everything
 * available rather than flashing the fleet as booked. This is a DISPLAY filter,
 * not the money boundary: the authoritative overlap check belongs at checkout,
 * where the DB can reject a double-booking it alone can see atomically.
 */
export function useVehicleAvailability(
  options: UseVehicleAvailabilityOptions = {},
): UseVehicleAvailabilityResult {
  const { tenant, isLoading: tenantLoading } = useTenant();
  const { startDate = null, endDate = null, pickupTime = null, dropoffTime = null, enabled = true } = options;

  // Staff are not stopped by the dates they blocked themselves.
  const staff = useStaffBooking() !== null;

  // A half-filled picker must not be treated as a one-day window.
  const hasRange = !!startDate && !!endDate;
  // Date columns are timezone-agnostic 'YYYY-MM-DD'; strip any time part rather
  // than parsing, so no timezone can shift the day.
  const reqStart = hasRange && startDate ? startDate.split('T')[0] : null;
  const reqEnd = hasRange && endDate ? endDate.split('T')[0] : null;

  const bufferMinutes = tenant?.buffer_time_minutes ?? 0;
  const timezone = tenant?.timezone ?? FALLBACK_OPERATOR_TIMEZONE;
  // Times only count as a pair; a lone one would make a half-day window.
  const timed = !!pickupTime && !!dropoffTime && isClockTime(pickupTime) && isClockTime(dropoffTime);
  const reqPickupTime = timed ? pickupTime : null;
  const reqDropoffTime = timed ? dropoffTime : null;
  const isFiltering = enabled && !!tenant && !!reqStart && !!reqEnd;

  const query = useQuery({
    queryKey: ['vehicle-availability', tenant?.id, reqStart, reqEnd, reqPickupTime, reqDropoffTime, bufferMinutes, timezone, staff],
    queryFn: async (): Promise<AvailabilitySnapshot> => {
      if (!tenant?.id || !reqStart || !reqEnd) return EMPTY_SNAPSHOT;

      const unavailable = new Map<string, UnavailableReason>();
      const today = todayDateString();

      const [openRentals, blocks, renewing, closed] = await Promise.all([
        supabase
          .rpc('public_vehicle_rentals', { p_tenant_id: tenant.id })
          .select('id, vehicle_id, start_date, pickup_time, end_date, return_time, status')
          .not('status', 'in', RELEASED_RENTAL_STATUSES)
          .not('vehicle_id', 'is', null),
        supabase
          .from('blocked_dates')
          .select('vehicle_id')
          .eq('tenant_id', tenant.id)
          // Overlap: block.start <= reqEnd AND block.end >= reqStart.
          .lte('start_date', reqEnd)
          .gte('end_date', reqStart),
        loadRenewingRentals(tenant.id),
        loadRecentlyClosed(tenant.id, today),
      ]);

      if (openRentals.error) {
        console.error('[useVehicleAvailability] Failed to load open rentals', {
          tenantId: tenant.id,
          message: openRentals.error.message,
          code: openRentals.error.code,
        });
        throw new Error(openRentals.error.message || 'Failed to check availability');
      }
      if (blocks.error) {
        console.error('[useVehicleAvailability] Failed to load blocked dates', {
          tenantId: tenant.id,
          message: blocks.error.message,
          code: blocks.error.code,
        });
        throw new Error(blocks.error.message || 'Failed to check availability');
      }

      // ── 1. open rentals ──
      const finished = finishedRentalIds([...((openRentals.data ?? []) as PastRental[]), ...closed], renewing, today);
      // With times, the customer's trip as an instant range in the operator's
      // zone; without, null, and the whole-day rule below applies.
      const trip: Interval | null =
        reqPickupTime && reqDropoffTime
          ? tripInterval(
              { pickupDate: reqStart, pickupTime: reqPickupTime, dropoffDate: reqEnd, dropoffTime: reqDropoffTime },
              timezone,
            )
          : null;
      // 'rented' is the firmer reason; it may replace 'buffer' but not the reverse.
      const mark = (vehicleId: string, reason: UnavailableReason) => {
        const had = unavailable.get(vehicleId);
        if (!had || (reason === 'rented' && had === 'buffer')) unavailable.set(vehicleId, reason);
      };
      for (const row of openRentals.data ?? []) {
        if (!row.vehicle_id || finished.has(row.id)) continue;
        const rental = renewing.has(row.id) ? { ...row, end_date: null, return_time: null } : row;
        if (trip) {
          const held = rentalInterval(rental, timezone, today);
          const clash = held ? timedClash(trip, held, bufferMinutes) : null;
          if (clash) mark(rental.vehicle_id, clash);
        } else if (rentalOccupiesWindow(rental, reqStart, reqEnd, today)) {
          mark(rental.vehicle_id, 'rented');
        }
      }

      // ── 2. manual blocks ──
      let tenantWideBlock = false;
      for (const block of staff ? [] : (blocks.data ?? [])) {
        if (!block.vehicle_id) {
          tenantWideBlock = true;
          continue;
        }
        // An existing 'rented' reason is the more fundamental one; keep it.
        if (!unavailable.has(block.vehicle_id)) {
          unavailable.set(block.vehicle_id, 'blocked');
        }
      }

      // ── 3. turnaround buffer ──
      if (bufferMinutes > 0) {
        // The buffer can only bite when a rental ended shortly BEFORE pickup, so
        // bound the scan to that window instead of pulling the tenant's entire
        // completed history (v1 fetches all of it, unbounded, on every search).
        // One extra day of slack absorbs the return_time-of-day component.
        const bufferDays = Math.ceil(bufferMinutes / MINUTES_PER_DAY) + 1;
        const scanFrom = shiftDays(reqStart, -bufferDays);

        const { data: completed, error: completedError } = await supabase
          .rpc('public_vehicle_rentals', { p_tenant_id: tenant.id })
          .select('vehicle_id, end_date, return_time')
          .eq('status', 'Completed')
          .not('vehicle_id', 'is', null)
          .gte('end_date', scanFrom)
          .lte('end_date', reqStart);

        if (completedError) {
          console.error('[useVehicleAvailability] Failed to load buffer window', {
            tenantId: tenant.id,
            message: completedError.message,
            code: completedError.code,
          });
          throw new Error(completedError.message || 'Failed to check availability');
        }

        // The pickup instant when the time is known; else local midnight of the
        // pickup day — the same parse the pricing engine uses, so the buffer
        // and the bill agree on which day "pickup" is.
        const pickupAt = trip ? trip.start : parseDateOnly(reqStart).getTime();

        for (const rental of completed ?? []) {
          if (!rental.vehicle_id || !rental.end_date) continue;
          if (unavailable.has(rental.vehicle_id)) continue;

          // With a timed trip, the return on the operator's clock, not the browser's.
          const endedAt = trip
            ? wallClockToMs(rental.end_date, rental.return_time, timezone, '23:59:59')
            : new Date(`${rental.end_date}T${rental.return_time ?? '23:59'}`).getTime();
          if (endedAt === null || Number.isNaN(endedAt)) continue;

          // Pickup lands after the car came back but before the buffer expires.
          if (bufferOccupiesPickup(pickupAt, endedAt, bufferMinutes)) {
            unavailable.set(rental.vehicle_id, 'buffer');
          }
        }
      }

      return { unavailable, tenantWideBlock };
    },
    enabled: isFiltering,
  });

  const snapshot = query.data ?? EMPTY_SNAPSHOT;
  const { unavailable, tenantWideBlock } = snapshot;

  const isAvailable = useCallback(
    (vehicleId: string): boolean => {
      if (!isFiltering) return true;
      if (tenantWideBlock) return false;
      return !unavailable.has(vehicleId);
    },
    [isFiltering, tenantWideBlock, unavailable],
  );

  const reasonFor = useCallback(
    (vehicleId: string): UnavailableReason | null => {
      if (!isFiltering) return null;
      if (tenantWideBlock) return 'tenant_blocked';
      return unavailable.get(vehicleId) ?? null;
    },
    [isFiltering, tenantWideBlock, unavailable],
  );

  const filterAvailable = useCallback(
    <T extends { id: string }>(vehicles: readonly T[]): T[] => {
      if (!isFiltering) return [...vehicles];
      if (tenantWideBlock) return [];
      return vehicles.filter((vehicle) => !unavailable.has(vehicle.id));
    },
    [isFiltering, tenantWideBlock, unavailable],
  );

  const unavailableVehicleIds = useMemo(
    () => new Set(unavailable.keys()),
    [unavailable],
  );

  const refetch = useCallback(async () => {
    await query.refetch();
  }, [query]);

  return {
    isAvailable,
    reasonFor,
    unavailableVehicleIds,
    filterAvailable,
    tenantWideBlock,
    isFiltering,
    isLoading:
      tenantLoading || (isFiltering && query.isPending && query.fetchStatus !== 'idle'),
    isError: query.isError,
    error: query.error,
    refetch,
  };
}

/* ═══════════════════ per-vehicle occupied dates (calendar) ═══════════════ */

/** How far forward an open-ended rental is painted as occupied. */
const OPEN_ENDED_HORIZON_DAYS = 365;

export type OccupiedRangeType = 'rented' | 'blocked';

export interface OccupiedRange {
  /** 'YYYY-MM-DD' */
  startDate: string;
  /** 'YYYY-MM-DD' — already resolved; open-ended ranges are capped. */
  endDate: string;
  type: OccupiedRangeType;
  /** True when the real end is unknown (open-ended) or stale (overdue and still out). */
  isOpenEnded: boolean;
  /** Short reason, safe to show a customer ("Booked", "Unavailable"). */
  label: string;
  /** When the car is held, on the clock; null for a date-only block. */
  interval: Interval | null;
  /** The days this range holds outright, and the boundary days it only touches. */
  held: HeldDays;
}

export interface UseVehicleBookedDatesResult {
  ranges: OccupiedRange[];
  /** 'YYYY-MM-DD' keys — the cheapest form to test a candidate date against. */
  occupiedDateKeys: ReadonlySet<string>;
  /** Local-midnight Dates, for a date picker's `disabled` matcher. */
  occupiedDates: Date[];
  isDateOccupied: (date: Date | string) => boolean;
  /**
   * Why this trip cannot have the car, or null. With both times it judges by
   * the clock, including the tenant's turnaround buffer on either side; with
   * only dates, by whole days.
   */
  clashFor: (trip: TimedTrip) => UnavailableReason | null;
  /** `clashFor(...) === null`, in the shape the validator takes. */
  isRangeAvailable: (startDate: string, endDate: string, startTime?: string, endTime?: string) => boolean;
  isLoading: boolean;
  isError: boolean;
  error: Error | null;
  refetch: () => Promise<void>;
}

function eachDayKey(start: string, end: string): string[] {
  const keys: string[] = [];
  const cursor = parseDateOnly(start);
  const last = parseDateOnly(end);
  // Hard stop so a corrupt end_date cannot spin forever painting a calendar.
  let guard = 0;
  while (cursor <= last && guard < OPEN_ENDED_HORIZON_DAYS * 2) {
    keys.push(formatDateOnly(cursor));
    cursor.setDate(cursor.getDate() + 1);
    guard += 1;
  }
  return keys;
}

/**
 * Every date one vehicle is already spoken for — the shape a date picker needs.
 *
 * Two sources, both required: open rentals and `blocked_dates` (including
 * tenant-wide blocks, which have `vehicle_id IS NULL`).
 *
 * Open-ended rentals matter more than they look. One has a NULL
 * end_date, and an Active rental whose end_date has gone stale is a car still
 * physically out. Both are painted forward to a 365-day horizon rather than
 * skipped — otherwise the picker offers dates that the checkout will refuse,
 * which is a worse experience than a car that shows as busy.
 */
export function useVehicleBookedDates(
  vehicleId: string | null | undefined,
): UseVehicleBookedDatesResult {
  const { tenant, isLoading: tenantLoading } = useTenant();
  const id = typeof vehicleId === 'string' ? vehicleId.trim() : '';
  const timezone = tenant?.timezone ?? FALLBACK_OPERATOR_TIMEZONE;
  const bufferMinutes = tenant?.buffer_time_minutes ?? 0;
  const staff = useStaffBooking() !== null;

  const query = useQuery({
    queryKey: ['vehicle-booked-dates', tenant?.id, id, timezone, staff],
    queryFn: async (): Promise<OccupiedRange[]> => {
      if (!tenant?.id || !id) return [];

      const today = todayDateString();

      const [rentals, blocks, renewing, closed] = await Promise.all([
        supabase
          .rpc('public_vehicle_rentals', { p_tenant_id: tenant.id })
          .select('id, vehicle_id, start_date, pickup_time, end_date, return_time, status')
          .eq('vehicle_id', id)
          .in('status', [...OPEN_RENTAL_STATUSES]),
        supabase
          .from('blocked_dates')
          .select('id, start_date, end_date, reason')
          .eq('tenant_id', tenant.id)
          // Past blocks cannot affect a future booking.
          .gte('end_date', today)
          .or(`vehicle_id.eq.${id},vehicle_id.is.null`),
        loadRenewingRentals(tenant.id),
        loadRecentlyClosed(tenant.id, today),
      ]);

      if (rentals.error) {
        console.error('[useVehicleBookedDates] Failed to load rentals', {
          vehicleId: id,
          message: rentals.error.message,
          code: rentals.error.code,
        });
        throw new Error(rentals.error.message || 'Failed to load booked dates');
      }
      if (blocks.error) {
        console.error('[useVehicleBookedDates] Failed to load blocks', {
          vehicleId: id,
          message: blocks.error.message,
          code: blocks.error.code,
        });
        throw new Error(blocks.error.message || 'Failed to load booked dates');
      }

      const horizon = shiftDays(today, OPEN_ENDED_HORIZON_DAYS);
      const ranges: OccupiedRange[] = [];
      const finished = finishedRentalIds([...((rentals.data ?? []) as PastRental[]), ...closed], renewing, today);

      for (const row of rentals.data ?? []) {
        if (finished.has(row.id)) continue;
        const rental = renewing.has(row.id) ? { ...row, end_date: null, return_time: null } : row;
        const isOut = !!rental.status && OUT_NOW_STATUSES.has(rental.status);
        // No end date at all, or an overdue Active rental whose date has
        // gone stale — either way the car has not come back.
        const isOpenEnded =
          rental.end_date === null || (isOut && rental.end_date < today);

        ranges.push({
          startDate: rental.start_date,
          endDate: isOpenEnded ? horizon : (rental.end_date ?? horizon),
          type: 'rented',
          isOpenEnded,
          // Deliberately generic. The customer does not need — and must not be
          // shown — another customer's rental reference.
          label: 'Booked',
          interval: rentalInterval(rental, timezone, today),
          held: heldDays(rental, today, horizon),
        });
      }

      for (const block of staff ? [] : (blocks.data ?? [])) {
        ranges.push({
          startDate: block.start_date,
          endDate: block.end_date,
          type: 'blocked',
          isOpenEnded: false,
          // `reason` is an internal operator note; never surface it verbatim.
          label: 'Unavailable',
          interval: null,
          held: { whole: eachDayKey(block.start_date, block.end_date), partial: [] },
        });
      }

      return ranges;
    },
    enabled: !!tenant && id !== '',
  });

  const ranges = useMemo(() => query.data ?? [], [query.data]);

  // Days the car is held outright — what a date picker greys out. A boundary
  // day a rental only touches (out at 10:00, back at 10:00) stays pickable;
  // whether the chosen TIMES clash is for `clashFor` to say.
  const occupiedDateKeys = useMemo(() => {
    const keys = new Set<string>();
    for (const range of ranges) {
      for (const key of range.held.whole) keys.add(key);
    }
    return keys;
  }, [ranges]);
  // Every day touched at all — the whole-day judgement, for callers without times.
  const touchedDateKeys = useMemo(() => {
    const keys = new Set<string>(occupiedDateKeys);
    for (const range of ranges) {
      for (const key of range.held.partial) keys.add(key);
    }
    return keys;
  }, [ranges, occupiedDateKeys]);

  const occupiedDates = useMemo(
    () => [...occupiedDateKeys].sort().map((key) => parseDateOnly(key)),
    [occupiedDateKeys],
  );

  const isDateOccupied = useCallback(
    (date: Date | string): boolean => {
      const key = date instanceof Date ? formatDateOnly(date) : date.split('T')[0];
      return occupiedDateKeys.has(key);
    },
    [occupiedDateKeys],
  );

  const clashFor = useCallback(
    (trip: TimedTrip): UnavailableReason | null => {
      const start = trip.pickupDate.split('T')[0];
      const end = trip.dropoffDate.split('T')[0];
      if (!start || !end) return null;
      const timed =
        isClockTime(trip.pickupTime) && isClockTime(trip.dropoffTime)
          ? tripInterval({ ...trip, pickupDate: start, dropoffDate: end }, timezone)
          : null;
      let reason: UnavailableReason | null = null;
      for (const range of ranges) {
        let hit: UnavailableReason | null = null;
        if (range.type === 'blocked' || !timed || !range.interval) {
          // Blocks are whole days; so is a rental when the times are not known.
          const days = range.type === 'blocked' ? range.held.whole : [...range.held.whole, ...range.held.partial];
          if (days.some((key) => key >= start && key <= end)) hit = range.type === 'blocked' ? 'blocked' : 'rented';
        } else {
          hit = timedClash(timed, range.interval, bufferMinutes);
        }
        // The firmest reason wins: rented, then blocked, then buffer.
        if (hit === 'rented') return 'rented';
        if (hit === 'blocked') reason = 'blocked';
        else if (hit === 'buffer' && reason === null) reason = 'buffer';
      }
      return reason;
    },
    [ranges, timezone, bufferMinutes],
  );

  const isRangeAvailable = useCallback(
    (startDate: string, endDate: string, startTime?: string, endTime?: string): boolean => {
      if (!startDate || !endDate) return true;
      if (startTime && endTime && isClockTime(startTime) && isClockTime(endTime)) {
        return clashFor({ pickupDate: startDate, pickupTime: startTime, dropoffDate: endDate, dropoffTime: endTime }) === null;
      }
      return eachDayKey(startDate.split('T')[0], endDate.split('T')[0]).every(
        (key) => !touchedDateKeys.has(key),
      );
    },
    [clashFor, touchedDateKeys],
  );

  const refetch = useCallback(async () => {
    await query.refetch();
  }, [query]);

  return {
    ranges,
    occupiedDateKeys,
    occupiedDates,
    isDateOccupied,
    clashFor,
    isRangeAvailable,
    isLoading:
      tenantLoading ||
      (!!tenant && id !== '' && query.isPending && query.fetchStatus !== 'idle'),
    isError: query.isError,
    error: query.error,
    refetch,
  };
}
