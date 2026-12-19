'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';

import { useTenant } from '@nw/contexts/TenantContext';
import { useVehicles } from '@nw/hooks/use-vehicles';
import {
  EMPTY_TRIP_INTENT,
  readTripIntentFromLocation,
  stripTripIntent,
  type TripIntent,
} from '@nw/lib/booking/trip-intent';
import { canSearchByRegistration } from '@nw/lib/domain';

import { formatMoney, formatResultCount } from '@nw/components/fleet/format';
import {
  DEFAULT_SORT,
  EMPTY_FILTERS,
  activeFilters,
  buildFleetFacets,
  countActiveFilters,
  filterVehicles,
  sortVehicles,
  type ActiveFilter,
  type FleetFilters,
  type FleetSort,
} from '@nw/components/fleet/fleet-filters';
import { openingPeriod, rateForPeriod, toFleetVehicle, type FleetSeed, type FleetVehicle, type RatePeriod } from '@nw/components/fleet/fleet-vehicle';
import { useFleetView } from '@nw/components/fleet/use-fleet-view';

const NO_VEHICLES: FleetVehicle[] = [];

/**
 * The fleet browser's state, with no markup — the same wiring as v1's
 * `components/fleet/fleet-browser.tsx` (seed-until-live source, facets, sort,
 * period, trip intent read after mount, plate-aware search placeholder), over
 * the same logic modules. The v2 browser is markup on top of this.
 *
 * The reasoning behind each choice is documented in the v1 file; it is not
 * repeated here so the two cannot drift into different explanations. (v1 could
 * adopt this hook unchanged.)
 */
/** The operator's arrangement from the CMS: their order, and the cars kept off the page. */
export type FleetLayout = { car_order: string[]; hidden_cars: string[] };

export function useFleetBrowser(seed: FleetSeed | null, layout?: FleetLayout, editing = false) {
  const { tenant } = useTenant();
  const { vehicles, isLoading, isError, error, refetch } = useVehicles();

  const [filters, setFilters] = useState<FleetFilters>(EMPTY_FILTERS);
  const [sort, setSort] = useState<FleetSort>(DEFAULT_SORT);
  // Null until the customer picks a tab.
  const [pickedPeriod, setPeriod] = useState<RatePeriod | null>(null);
  const { view, setView } = useFleetView();

  // Seeded empty on server and first client pass; read from the URL after mount.
  const [tripIntent, setTripIntent] = useState<TripIntent>(EMPTY_TRIP_INTENT);
  useEffect(() => {
    setTripIntent(readTripIntentFromLocation());
  }, []);

  const clearTripIntent = useCallback(() => {
    setTripIntent(EMPTY_TRIP_INTENT);
    if (typeof window === 'undefined') return;
    const { pathname, search, hash } = window.location;
    window.history.replaceState(null, '', `${pathname}${stripTripIntent(search)}${hash}`);
  }, []);

  const live = useMemo(() => vehicles.map(toFleetVehicle), [vehicles]);
  const all = live.length > 0 ? live : (seed?.vehicles ?? NO_VEHICLES);
  // A hidden car is left out, except in the editor, where it stays so it can be shown again.
  const hiddenKey = (layout?.hidden_cars ?? []).join(',');
  const source = useMemo(() => {
    const hidden = new Set(hiddenKey ? hiddenKey.split(',') : []);
    return editing ? all : all.filter((vehicle) => !hidden.has(vehicle.id));
  }, [all, hiddenKey, editing]);

  const period = useMemo(() => pickedPeriod ?? openingPeriod(source), [pickedPeriod, source]);

  const currencyCode = tenant?.currency_code ?? seed?.currencyCode ?? null;
  const distanceUnit = tenant?.distance_unit ?? seed?.distanceUnit ?? null;

  const facets = useMemo(() => buildFleetFacets(source, filters), [source, filters]);
  // The Daily / Weekly / Monthly tab is a question the customer is asking
  // ("what can I hire by the week?"), so a car not offered for that length is
  // left out rather than listed as "Not offered weekly".
  const offeredForPeriod = useMemo(
    () => source.filter((vehicle) => rateForPeriod(vehicle, period).offered),
    [source, period],
  );
  const results = useMemo(
    () => {
      const sorted = sortVehicles(filterVehicles(offeredForPeriod, filters), sort);
      // "Recommended" is the operator's own order; cars they have not placed follow by name.
      const order = layout?.car_order ?? [];
      if (sort !== 'recommended' || order.length === 0) return sorted;
      const rank = new Map(order.map((id, index) => [id, index]));
      return [...sorted].sort((a, b) => (rank.get(a.id) ?? Infinity) - (rank.get(b.id) ?? Infinity));
    },
    [offeredForPeriod, filters, sort, layout?.car_order],
  );

  const chips = useMemo(
    () =>
      activeFilters(filters, facets.priceBounds, {
        category: (value) => facets.categories.find((facet) => facet.value === value)?.label ?? value,
        price: (min, max) => `${formatMoney(min, currencyCode)} – ${formatMoney(max, currencyCode)} / day`,
      }),
    [filters, facets, currencyCode],
  );

  const activeFilterCount = countActiveFilters(filters, facets.priceBounds);
  const clearAll = useCallback(() => setFilters(EMPTY_FILTERS), []);
  const removeChip = useCallback((chip: ActiveFilter) => setFilters((current) => chip.remove(current)), []);
  const setSearch = useCallback((value: string) => setFilters((current) => ({ ...current, search: value })), []);

  const searchPlaceholder = canSearchByRegistration(tenant)
    ? 'Search brand, model, color or plate…'
    : 'Search brand, model, or color…';

  return {
    filters,
    setFilters,
    setSearch,
    sort,
    setSort,
    period,
    setPeriod,
    view,
    setView,
    tripIntent,
    clearTripIntent,
    source,
    offeredForPeriod,
    results,
    facets,
    chips,
    activeFilterCount,
    clearAll,
    removeChip,
    currencyCode,
    distanceUnit,
    searchPlaceholder,
    resultLabel: formatResultCount(results.length, offeredForPeriod.length),
    error,
    refetch,
    showSkeleton: isLoading && source.length === 0,
    showError: isError && source.length === 0,
    fleetIsEmpty: !isLoading && !isError && source.length === 0,
  };
}
