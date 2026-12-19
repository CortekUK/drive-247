"use client";

import { useState, useMemo, useEffect, useCallback, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Eye, Plus, Search, BarChart3, ChevronDown, X, ShieldCheck, Download } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui-v2/hover-card";
import { cn } from "@/lib/utils";
import { EmptyState } from "@/components/shared/data-display/empty-state";
import { AddVehicleDialog } from "@/components/vehicles/add-vehicle-dialog";
import { AddVehicleDialogV2 } from "@/components/vehicles-v2/add-vehicle-dialog-v2";
import { FleetSummaryCards } from "@/components/vehicles/fleet-summary-cards";
import { VehicleStatusBadge, resolveVehicleStatus } from "@/components/vehicles/vehicle-status-badge";
import { VehiclePhotoThumbnail } from "@/components/vehicles/vehicle-photo-thumbnail";
import type { InshurEligibilityState } from "@/components/vehicles/inshur-eligibility-badge";
import {
  INSHUR_VEHICLE_FILTERS,
  InshurEligibilityBadge,
  deriveInshurEligibilityState,
  useInshurEligibilityConfig,
  useInshurEligibilityMap,
  useInshurRecheck,
} from "@/components/vehicles/inshur-eligibility-badge";
import { VehicleStatus, VehiclePLData } from "@/lib/vehicle-utils";
import { useToast } from "@/hooks/use-toast";
import { useTenant } from "@/contexts/TenantContext";
import { useIsAreaHidden, useIsLean } from "@/lib/lean-context";
import { VehiclesTeachingEmptyState } from "@/components/empty-states/lean-empty-states";
import { useForcedEmptyState } from "@/hooks/use-forced-empty-state";
import {
  LIST_CLASSES,
  ListBody,
  ListCell,
  ListFooter,
  ListHead,
  ListMetaChip,
  ListRow,
  ListStatusText,
  ListTable,
  ListTableHeader,
  useProgressiveRows,
  type ListTone,
} from "@/components/shared/list-table-v2";
import { usePickupLocations } from "@/hooks/use-pickup-locations";
import { useManagerPermissions } from "@/hooks/use-manager-permissions";
import { useVehicleOwners } from "@/hooks/use-vehicle-owners";
import { useFleetHealth, useFleetHealthEnabled } from "@/hooks/use-fleet-health";
import { HealthStatusChip } from "@/components/fleet-health/health-status-chip";
import type { VehicleHealthStatus } from "@/types/fleet-health";
import { TabTourButton } from "@/components/onboarding/tab-tour-button";
import { HEADER_ACTIONS_V2, HeaderIconButton } from "@/components/shared/header-icon-button-v2";
import { csvDate, csvFilename, downloadCsv } from "@/lib/csv-export";
import { useV2 } from "@/lib/v2-context";
import { usePageSearch } from "@/components/shared/layout/page-search-slot";
import { OverviewFlip } from "@/components/shared/layout/overview-flip";
import { VehiclesFilterPanel, countActiveVehicleFilters } from "@/components/vehicles-v2/vehicles-filter-panel";
import { VehiclesOverview } from "@/components/vehicles-v2/vehicles-overview";
import { HiddenFromWebsite, hiddenBecause } from "@/components/vehicles-v2/hidden-from-website";
import { tenantToday } from "@/components/timeline-v2/model";
import { useVehiclesOnRentV2 } from "@/hooks/use-vehicles-on-rent-v2";
import { AutoSkeleton } from "@/components/skeleton-v2/auto-skeleton";
import { skeletonRows } from "@/lib/skeleton-data";
import { useSkeletonLoading } from "@/hooks/use-skeleton-loading";

interface VehiclePhoto {
  photo_url: string;
  display_order: number | null;
}

interface Vehicle {
  id: string;
  reg: string;
  make: string;
  model: string;
  colour: string;
  year?: number;
  acquisition_type: string;
  purchase_price?: number;
  mot_due_date?: string;
  tax_due_date?: string;
  warranty_start_date?: string;
  warranty_end_date?: string;
  is_disposed: boolean;
  disposal_date?: string;
  status: string;
  photo_url?: string;
  vehicle_photos?: VehiclePhoto[];
  has_logbook?: boolean;
  has_service_plan?: boolean;
  has_spare_key?: boolean;
  spare_key_holder?: string | null;
  spare_key_notes?: string | null;
  description?: string;
  owner_id?: string | null;
  vehicle_owners?: { full_name: string } | null;
  pickup_location_id?: string | null;
  vin?: string | null;
  garaging_state?: string | null;
}

/** Placeholder cars for the v2 skeleton: only their shapes are ever seen. */
const SKELETON_VEHICLES: Vehicle[] = skeletonRows(8, (f) => ({
  id: f.id,
  reg: f.word(6, 8),
  make: f.word(4, 8),
  model: f.text(1, 2),
  colour: f.word(3, 7),
  year: 2020,
  acquisition_type: '',
  is_disposed: false,
  status: 'Available',
  vehicle_photos: [],
}));

type SortField = 'reg' | 'make_model' | 'year' | 'status';
type SortDirection = 'asc' | 'desc';

/**
 * v2 status colours for the vehicles table: coloured text, the rentals list's
 * palette. Keyed by the lowercased label `resolveVehicleStatus` returns.
 */
const VEHICLE_STATUS_TONE: Record<string, ListTone> = {
  available: 'success',
  rented: 'info',
  reserved: 'info',
  maintenance: 'warning',
  paused: 'warning',
  unavailable: 'danger',
  disposed: 'muted',
};
type PerformanceFilter = 'all' | 'profitable' | 'loss';
/** `needs_attention` is the roll-up (not_road_legal + overdue + attention); the rest are exact statuses. */
type HealthFilter = 'all' | 'needs_attention' | 'not_road_legal' | 'overdue' | 'unknown';

interface FiltersState {
  search: string;
  status: string;
  make: string;
  year: string;
  performance: PerformanceFilter;
  servicePlan: string;
  spareKey: string;
  ownership: string; // 'all' | 'own' | 'managed' | <owner_id>
  health: HealthFilter;
}

function VehicleFilterPopover({
  label, active, activeLabel, options, value, onChange, className
}: {
  label: string;
  active: boolean;
  activeLabel?: string;
  options: { value: string; label: string }[];
  value: string;
  onChange: (v: string) => void;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className={cn("gap-1.5", active && "border-primary", className)}
        >
          {active ? (
            <span className="text-primary truncate max-w-[80px]">{activeLabel}</span>
          ) : (
            label
          )}
          <ChevronDown className="h-3 w-3 text-muted-foreground" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-2 max-h-[280px] overflow-y-auto" align="start">
        <div className="flex flex-col gap-1">
          {options.map(({ value: v, label: l }) => {
            const isActive = value === v;
            return (
              <button
                key={v}
                onClick={() => { onChange(v); setOpen(false); }}
                className={cn(
                  "inline-flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium transition-colors text-left whitespace-nowrap",
                  isActive ? "bg-primary/10 text-primary" : "hover:bg-muted"
                )}
              >
                {l}
              </button>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}

/**
 * v2: a vehicle's registration, linking to its record. When the car has a cover
 * photo, hovering the registration (or focusing it from the keyboard) shows
 * that photo large in a card beside it; with no photo it is the plain link, and
 * no empty card opens. The row carries no thumbnail of its own.
 *
 * The photo is only fetched once the card opens (Radix mounts the content on
 * open). Clicks inside the card stop there: React bubbles portal events through
 * the component tree, so without it a click on the photo would reach the row's
 * `onOpen` and navigate. A photo that fails to load says so in one muted line
 * rather than showing a broken image, and the failure is remembered per URL so
 * a replaced cover gets a fresh try.
 */
/** v1's stand-in for <AutoSkeleton>: renders the region as it always was. */
function PlainRegion({ children }: { loading: boolean; className?: string; children: ReactNode }) {
  return <>{children}</>;
}

function VehicleRegLink({
  vehicleId,
  reg,
  photoUrl,
  className,
}: {
  vehicleId: string;
  reg: string;
  photoUrl?: string | null;
  className?: string;
}) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const link = (
    <Link href={`/vehicles/${vehicleId}`} onClick={(e) => e.stopPropagation()} className={className}>
      {reg}
    </Link>
  );
  if (!photoUrl) return link;
  return (
    <HoverCard openDelay={150} closeDelay={80}>
      <HoverCardTrigger asChild>{link}</HoverCardTrigger>
      <HoverCardContent
        side="right"
        align="start"
        className="w-72 p-1.5"
        onClick={(e) => e.stopPropagation()}
      >
        {failedUrl === photoUrl ? (
          <p className="px-3 py-2 text-sm text-muted-foreground">Photo unavailable</p>
        ) : (
          <img
            src={photoUrl}
            alt={`Photo of ${reg}`}
            className="aspect-[16/10] w-full rounded-[18px] object-cover"
            onError={() => setFailedUrl(photoUrl)}
          />
        )}
      </HoverCardContent>
    </HoverCard>
  );
}

export default function VehiclesListEnhanced() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { tenant, tenantSlug } = useTenant();
  // v2 chrome (northwind only; fails closed to v1). Read up here because the
  // sort below depends on it; see the usePageSearch call for what else it
  // switches. A context read, so moving it changes no hook order.
  const v2Chrome = useV2("chrome");
  // The Owner column and the Ownership filter are behind no feature flag --
  // every tenant gets them today, whatever `vehicle_owners_enabled` says. The
  // column also renders a live `/vehicle-owners/{id}` link, which would walk
  // straight into the area the routes above now 404 for the canary. Hidden for
  // the canary only; the query, the filter logic and vehicles.owner_id stay.
  const ownersHidden = useIsAreaHidden("owners");
  const { canEdit } = useManagerPermissions();
  const { data: vehicleOwnersList = [] } = useVehicleOwners({ includeInactive: false });
  const { locations: pickupLocationsList } = usePickupLocations();
  const locationNameById = useMemo(
    () => new Map((pickupLocationsList || []).map((l) => [l.id, l.name])),
    [pickupLocationsList]
  );
  const hasPickupLocations = (pickupLocationsList || []).length > 0;

  // Fleet Health — one cached read for the whole list, keyed by vehicle for O(1) row lookup.
  // Gated on the tenant flag: the column defaults to off, and without this every
  // tenant would see an "Unknown" chip on every row for a feature they never enabled.
  const fleetHealthEnabled = useFleetHealthEnabled();
  const { data: fleetHealth = [] } = useFleetHealth();
  const healthByVehicle = useMemo(
    () => new Map(fleetHealth.map((h) => [h.vehicle_id, h])),
    [fleetHealth]
  );
  /**
   * A vehicle with no cache row has never been evaluated — that is `unknown`, not `ok`.
   * Defaulting to `ok` here would quietly assert a car is fine because we never looked.
   */
  const healthStatusFor = (vehicleId: string): VehicleHealthStatus =>
    healthByVehicle.get(vehicleId)?.status ?? 'unknown';

  // INSHUR Period Z — cached eligibility only. The list never fires N checks.
  const inshurConfig = useInshurEligibilityConfig();
  // Hidden from the lean canary and that tenant alone. Folded into one derived
  // flag rather than gating each of the four render sites separately, so the
  // column header, the badge cell, the derived state map and the deep-link
  // filter below can never disagree about whether INSHUR is on.
  const inshurHidden = useIsAreaHidden("inshur");
  const inshurEnabled = inshurConfig.enabled && !inshurHidden;
  const { byVehicleId: inshurEligibilityByVehicle } = useInshurEligibilityMap(inshurEnabled);
  const { recheck: recheckInshur, pendingVehicleId: inshurPendingVehicleId, failedVehicleIds: inshurFailedVehicleIds } = useInshurRecheck();

  // Deep-linked from the dashboard metric and Settings' fleet-readiness counters.
  // `?inshur=` must not resurrect the filter bar for a gated tenant either.
  const inshurFilter = inshurHidden ? null : searchParams.get('inshur');
  const inshurFilterSpec = inshurFilter ? INSHUR_VEHICLE_FILTERS[inshurFilter] : undefined;

  // State from URL params
  const [filters, setFilters] = useState<FiltersState>({
    search: searchParams.get('search') || '',
    status: searchParams.get('status') || 'all',
    make: searchParams.get('make') || 'all',
    year: searchParams.get('year') || 'all',
    performance: (searchParams.get('performance') as PerformanceFilter) || 'all',
    servicePlan: searchParams.get('servicePlan') || 'all',
    spareKey: searchParams.get('spareKey') || 'all',
    ownership: searchParams.get('ownership') || 'all',
    health: (searchParams.get('health') as HealthFilter) || 'all',
  });

  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  // Sync pagination state with URL params
  useEffect(() => {
    const urlCurrentPage = parseInt(searchParams.get('page') || '1');
    const urlPageSize = parseInt(searchParams.get('limit') || '25');

    setCurrentPage(urlCurrentPage);
    setPageSize(urlPageSize);
  }, [searchParams]);

  // Read sort params directly from URL. v2 lists cannot be re-ordered (team
  // lead, Sep 2026): the v2 table has no sort controls and always shows the
  // query's order, newest added first, so an old `?sort=` link is ignored there
  // (and, being null, is not written back by updateFilters either).
  const sortField = v2Chrome ? null : (searchParams.get('sort') as SortField | null);
  const sortDirection: SortDirection = v2Chrome ? 'asc' : (searchParams.get('dir') as SortDirection) || 'asc';

  // Update URL params when filters change
  const updateFilters = (newFilters: Partial<FiltersState>) => {
    const updatedFilters = { ...filters, ...newFilters };
    setFilters(updatedFilters);

    const params = new URLSearchParams();
    Object.entries(updatedFilters).forEach(([key, value]) => {
      if (value && value !== 'all') params.set(key, value);
    });
    if (sortField) params.set('sort', sortField);
    if (sortDirection !== 'asc') params.set('dir', sortDirection);
    // Not part of FiltersState, so it would otherwise be dropped by any filter change.
    if (inshurFilter) params.set('inshur', inshurFilter);
    if (currentPage !== 1) params.set('page', currentPage.toString());
    if (pageSize !== 25) params.set('limit', pageSize.toString());

    router.push(`?${params.toString()}`);
  };

  // Data fetching
  const { data: loadedVehicles = [], isLoading: vehiclesLoading } = useQuery({
    queryKey: ["vehicles-list", tenant?.id],
    queryFn: async () => {
      let query = supabase
        .from("vehicles")
        .select(`
          *,
          vehicle_photos (
            photo_url,
            display_order
          ),
          vehicle_owners ( full_name )
        `);

      if (tenant?.id) {
        query = query.eq("tenant_id", tenant.id);
      }

      const { data, error } = await query.order("created_at", { ascending: false });

      if (error) throw error;

      // Transform to get only the first photo (by display_order) for each vehicle
      const transformedData = data?.map(vehicle => ({
        ...vehicle,
        vehicle_photos: vehicle.vehicle_photos
          ?.sort((a: { display_order: number | null }, b: { display_order: number | null }) =>
            (a.display_order ?? 999) - (b.display_order ?? 999)
          )
          .slice(0, 1) || []
      })) || [];

      return transformedData as unknown as Vehicle[];
    },
    enabled: !!tenant,
  });

  // Which cars have a rental RUNNING right now, as opposed to merely booked.
  // vehicles.status is flipped to 'Rented' the moment a rental row is created --
  // the New Rental handler does it explicitly "even for pending rentals" -- so
  // the column alone cannot tell "someone is driving it" from "someone has
  // booked it for next week". Only the badge consumes this; no count, KPI or
  // utilisation figure reads it, so nothing on this page moves except the label.
  const { data: activeRentalVehicleIds } = useQuery({
    queryKey: ["vehicles-active-rental-ids", tenant?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("rentals")
        .select("vehicle_id")
        .eq("tenant_id", tenant!.id)
        .eq("status", "Active")
        .not("vehicle_id", "is", null);
      if (error) throw error;
      return new Set((data ?? []).map((r: { vehicle_id: string }) => r.vehicle_id));
    },
    enabled: !!tenant,
  });

  // Undefined while that query is in flight. Returning undefined (not false)
  // matters: `has_active_rental === false` is what triggers the 'Reserved'
  // split, so before the data lands every car keeps its existing label and the
  // badge never flickers Rented -> Reserved -> Rented.
  const withRentalSignal = useCallback(
    (v: Vehicle) => ({
      ...v,
      has_active_rental: activeRentalVehicleIds
        ? activeRentalVehicleIds.has((v as { id: string }).id)
        : undefined,
    }),
    [activeRentalVehicleIds]
  );

  const { data: plData = [], isLoading: plLoading } = useQuery({
    queryKey: ["vehicles-pl", tenant?.id],
    queryFn: async () => {
      let query = supabase
        .from("view_pl_by_vehicle")
        .select("*");

      if (tenant?.id) {
        query = query.eq("tenant_id", tenant.id);
      }

      const { data, error } = await query;

      if (error) throw error;
      return data as VehiclePLData[];
    },
    enabled: !!tenant,
  });

  const isLoading = useSkeletonLoading(vehiclesLoading || plLoading);

  // v2: while the fleet loads, the page renders these placeholder cars through
  // its real overview and table, and <AutoSkeleton> turns that into the
  // skeleton. v1 keeps its own loading block below.
  const vehicles = v2Chrome && isLoading ? SKELETON_VEHICLES : loadedVehicles;

  // Combine vehicle data with P&L
  const enhancedVehicles = useMemo(() => {
    return vehicles.map(vehicle => {
      const plEntry = plData.find(pl => pl.vehicle_id === vehicle.id);

      return {
        ...vehicle,
        pl_data: plEntry || {
          total_revenue: 0,
          total_costs: 0,
          net_profit: 0,
          revenue_rental: 0,
          revenue_fees: 0,
          cost_acquisition: 0,
          cost_service: 0,
          cost_fines: 0,
        },
      };
    });
  }, [vehicles, plData]);

  // Derived once for the whole page so the filter and the badges can never disagree.
  const inshurStateByVehicle = useMemo(() => {
    const map = new Map<string, InshurEligibilityState>();
    if (!inshurEnabled) return map;
    vehicles.forEach(vehicle => {
      map.set(vehicle.id, deriveInshurEligibilityState({
        vin: vehicle.vin,
        garagingState: vehicle.garaging_state,
        row: inshurEligibilityByVehicle.get(vehicle.id),
        statesAllowed: inshurConfig.statesAllowed,
        lastCheckFailed: inshurFailedVehicleIds.has(vehicle.id),
      }));
    });
    return map;
  }, [vehicles, inshurEnabled, inshurConfig.statesAllowed, inshurEligibilityByVehicle, inshurFailedVehicleIds]);

  // Filter and sort vehicles
  const filteredVehicles = useMemo(() => {
    let filtered = enhancedVehicles;

    // Search filter
    if (filters.search) {
      const search = filters.search.toLowerCase();
      filtered = filtered.filter(vehicle =>
        vehicle.reg.toLowerCase().includes(search) ||
        vehicle.make?.toLowerCase().includes(search) ||
        vehicle.model?.toLowerCase().includes(search) ||
        vehicle.colour?.toLowerCase().includes(search)
      );
    }

    // Status filter. `paused` is a separate boolean column rather than a
    // `status` value, because status is machine-owned — closing a rental
    // unconditionally resets it to 'Available' and would silently un-pause.
    if (filters.status !== 'all') {
      // Match on the RESOLVED status so the filter agrees with the badge the
      // operator can see. Filtering on the raw column made 'Unavailable'
      // unselectable and hid paused cars under 'Available'.
      filtered = filtered.filter(
        vehicle => resolveVehicleStatus(withRentalSignal(vehicle)).toLowerCase() === filters.status.toLowerCase()
      );
    }

    // Make filter
    if (filters.make !== 'all') {
      filtered = filtered.filter(vehicle => vehicle.make === filters.make);
    }

    // Year filter
    if (filters.year !== 'all') {
      filtered = filtered.filter(vehicle => vehicle.year?.toString() === filters.year);
    }

    // Performance filter
    if (filters.performance !== 'all') {
      filtered = filtered.filter(vehicle => {
        const net = vehicle.pl_data.net_profit;
        return filters.performance === 'profitable' ? net > 0 : net < 0;
      });
    }

    // Service Plan filter
    if (filters.servicePlan !== 'all') {
      filtered = filtered.filter(vehicle => {
        const hasServicePlan = vehicle.has_service_plan || false;
        return filters.servicePlan === 'yes' ? hasServicePlan : !hasServicePlan;
      });
    }

    // Spare Key filter
    if (filters.spareKey !== 'all') {
      filtered = filtered.filter(vehicle => {
        const hasSpareKey = vehicle.has_spare_key || false;
        if (filters.spareKey === 'none') return !hasSpareKey;
        if (filters.spareKey === 'company') return hasSpareKey && vehicle.spare_key_holder === 'Company';
        if (filters.spareKey === 'customer') return hasSpareKey && vehicle.spare_key_holder === 'Customer';
        return true;
      });
    }

    // Ownership filter
    if (filters.ownership !== 'all') {
      filtered = filtered.filter(vehicle => {
        if (filters.ownership === 'own') return !vehicle.owner_id;
        if (filters.ownership === 'managed') return !!vehicle.owner_id;
        // specific owner_id
        return vehicle.owner_id === filters.ownership;
      });
    }

    // Health filter. "Needs attention" is the same roll-up useFleetHealthStats reports
    // (not_road_legal + overdue + attention) — the "what do I act on today?" question.
    // The exact-status options sit underneath it as narrower cuts.
    if (filters.health !== 'all') {
      filtered = filtered.filter(vehicle => {
        const status = healthStatusFor(vehicle.id);
        if (filters.health === 'needs_attention') {
          return status === 'not_road_legal' || status === 'overdue' || status === 'attention';
        }
        return status === filters.health;
      });
    }

    // INSHUR eligibility filter — deep-linked, not part of the filter bar
    if (inshurFilterSpec) {
      filtered = filtered.filter(vehicle => {
        const state = inshurStateByVehicle.get(vehicle.id);
        return !!state && inshurFilterSpec.states.includes(state);
      });
    }

    // Sort - only apply client-side sorting if user has explicitly selected a sort field
    // Otherwise, keep the database order (created_at DESC)
    if (sortField) {
      filtered.sort((a, b) => {
        let aVal: any = '';
        let bVal: any = '';

        switch (sortField) {
          case 'reg':
            aVal = a.reg;
            bVal = b.reg;
            break;
          case 'make_model':
            aVal = `${a.make} ${a.model}`;
            bVal = `${b.make} ${b.model}`;
            break;
          case 'year':
            aVal = a.year || 0;
            bVal = b.year || 0;
            break;
          case 'status':
            aVal = a.status;
            bVal = b.status;
            break;
          default:
            aVal = a.reg;
            bVal = b.reg;
        }

        if (typeof aVal === 'string') {
          return sortDirection === 'asc'
            ? aVal.localeCompare(bVal)
            : bVal.localeCompare(aVal);
        } else {
          return sortDirection === 'asc' ? aVal - bVal : bVal - aVal;
        }
      });
    }

    console.log('Filtered and sorted vehicles:', filtered.map(v => ({ reg: v.reg, status: v.status, sortField, sortDirection })));
    return filtered;
  }, [enhancedVehicles, filters, sortField, sortDirection, searchParams, inshurFilterSpec, inshurStateByVehicle, healthByVehicle]);

  // Pagination
  const totalPages = Math.ceil(filteredVehicles.length / pageSize);
  const paginatedVehicles = useMemo(() => {
    const startIndex = (currentPage - 1) * pageSize;
    const paginated = filteredVehicles.slice(startIndex, startIndex + pageSize);
    console.log(`Paginated vehicles (page ${currentPage}):`, paginated.map(v => ({ reg: v.reg, status: v.status })));
    return paginated;
  }, [filteredVehicles, currentPage, pageSize, searchParams]);

  // Get unique makes for filter
  const uniqueMakes = useMemo(() => {
    const makes = [...new Set(vehicles.map(v => v.make).filter(Boolean))];
    return makes.sort();
  }, [vehicles]);

  // Get unique years for filter
  const uniqueYears = useMemo(() => {
    const years = [...new Set(vehicles.map(v => v.year).filter(Boolean))] as number[];
    return years.sort((a, b) => b - a); // Sort descending (newest first)
  }, [vehicles]);

  const currencyCode = tenant?.currency_code || 'USD';

  const handleRowClick = (vehicleId: string) => {
    router.push(`/vehicles/${vehicleId}`);
  };

  // Teach only when the fleet is genuinely empty, never when a filter simply
  // matched nothing — hence `vehicles`, the raw query result, and not
  // `filteredVehicles`. Lean canary only; every other tenant keeps the
  // "no vehicles match your filters" state unchanged.
  //
  // `devForceEmpty` is the /dev preview switch (lib/dev-overrides.ts): inert
  // outside development, and INSIDE the slug gate so it reaches nobody else.
  const devForceEmpty = useForcedEmptyState("vehicles");
  const teachEmptyFleet = useIsLean() && (vehicles.length === 0 || devForceEmpty);

  /**
   * v2 chrome (northwind only; fails closed to v1): the search field and the
   * filter button move into the top bar, and the filter panel becomes the BACK
   * of the stat-cards row. Every other tenant registers nothing — `null` hands
   * the bar back its global search pill — and renders the inline bar below,
   * untouched.
   *
   * Placed AFTER every value it reads (filters, updateFilters, the owner/health
   * gates) and BEFORE the loading early-return, so the hook order is stable.
   *
   * No debounce here: this page never debounced its search — `updateFilters`
   * pushes the URL per keystroke — so the top bar's 400ms debounce is the only
   * one, and `onChange` is the raw setter.
   *
   * (`v2Chrome` itself is read at the top of the component.)
   */
  // v2 only: the rentals behind the overview's "Cars on rent" graph. With v2
  // chrome off the query is disabled, so no other tenant issues the request.
  const onRentV2 = useVehiclesOnRentV2(v2Chrome);
  const [filtersOpen, setFiltersOpen] = useState(false);

  /**
   * v2 (northwind) has no pager: the table grows 25 rows at a time as it is
   * scrolled, like the rentals list. `filteredVehicles` already holds every row
   * the filters return, in sort order, so this is a bigger slice and no new
   * query. The fill resets when the result set changes.
   */
  const vehicleRows = useProgressiveRows(
    filteredVehicles,
    // No sort in the key: v2 has no sort (see `sortField`).
    `${JSON.stringify(filters)}|${inshurFilter}`,
  );
  // No search or filters on an empty fleet (lean only, via teachEmptyFleet):
  // there is nothing to search, and the empty state is the page's one job.
  usePageSearch(
    v2Chrome && !teachEmptyFleet
      ? {
          placeholder: "Search vehicles…",
          scopeLabel: "Vehicles",
          resultCount: isLoading ? undefined : filteredVehicles.length,
          value: filters.search,
          onChange: (next) => updateFilters({ search: next }),
          filters: {
            open: filtersOpen,
            onOpenChange: setFiltersOpen,
            activeCount: countActiveVehicleFilters(filters, {
              showOwnership: !ownersHidden,
              showHealth: fleetHealthEnabled,
            }),
          },
        }
      : null,
  );

  if (isLoading && !v2Chrome) {
    // v2 (switch row alignment): the loaded page's 24px top padding at md, so this
    // skeleton starts where the title does (y=74, title centred on the sidebar
    // switch's row at 92) instead of at y=50 under the 64px top bar. v1 keeps
    // "space-y-6" byte for byte.
    return (
      <div className={`space-y-6${v2Chrome ? " md:pt-6" : ""}`}>
        <div className="flex justify-between items-start">
          <div>
            <Skeleton className="h-8 w-48 mb-2" />
            <Skeleton className="h-4 w-96" />
          </div>
          <Skeleton className="h-10 w-32" />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {[...Array(4)].map((_, i) => (
            <Skeleton key={i} className="h-10" />
          ))}
        </div>

        <Card>
          <CardContent className="p-0">
            <div className="space-y-2">
              {[...Array(5)].map((_, i) => (
                <Skeleton key={i} className="h-16 w-full" />
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  // v2 header export: the cars the table is showing, filters and search
  // applied, with the Status the table's column shows (Rented vs Reserved).
  const handleExportVehiclesCsv = () => {
    downloadCsv(
      csvFilename('vehicles'),
      ['Registration', 'Make', 'Model', 'Year', 'Colour', 'Status', 'Owner', 'VIN', 'Added'],
      filteredVehicles.map((vehicle) => [
        vehicle.reg,
        vehicle.make,
        vehicle.model,
        vehicle.year ?? '',
        vehicle.colour,
        resolveVehicleStatus(withRentalSignal(vehicle)),
        vehicle.vehicle_owners?.full_name ?? '',
        vehicle.vin ?? '',
        csvDate((vehicle as { created_at?: string | null }).created_at),
      ]),
    );
  };

  // v2 wraps the data half of the page in the auto skeleton; v1's markup stays
  // exactly as it was.
  const SkeletonRegion = v2Chrome ? AutoSkeleton : PlainRegion;

  return (
    <div className="container mx-auto p-4 sm:p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-3">
        <div className="min-w-0" data-tour="page-header">
          <h1 className="text-2xl sm:text-3xl font-bold">Fleet Management</h1>
          <p className="text-muted-foreground text-sm sm:text-base">
            Manage your vehicle fleet and track performance
          </p>
        </div>
        {/* v2: every control is 32px and the cluster sits on the subtitle line
            (HEADER_ACTIONS_V2, team lead Sep 16 2026). v1 keeps its classes byte
            for byte. */}
        <div className={`flex items-center gap-2${v2Chrome ? ` ${HEADER_ACTIONS_V2}` : ""}`}>
          {/* Renders only for the northwind canary — it self-gates on the
              resolved tenant's slug — so the other 56 tenants see this shared
              v1 header exactly as they do today. */}
          {/* Empty fleet (lean only): the empty state carries "Watch how", so
              the tour button, Export and the header Add all step aside. */}
          {!teachEmptyFleet && <TabTourButton tour="vehicles" size="h-10" />}
          {/* v2: one labelled button (Add Vehicle), every other control an icon. */}
          {v2Chrome && !teachEmptyFleet && (
            <HeaderIconButton
              label="Export CSV"
              size="icon-lg"
              onClick={handleExportVehiclesCsv}
              disabled={isLoading || filteredVehicles.length === 0}
            >
              <Download className="h-4 w-4" />
            </HeaderIconButton>
          )}
          {/* v2 has no Analytics tab: the overview graph stands in for it. The
              /vehicles/analytics route itself stays for every tenant. */}
          {!v2Chrome && (
          <>
          {vehicles.length > 0 && (
            <Link href="/vehicles/analytics" className="shrink-0">
              <Button variant="outline" size="icon" className="border-primary/20 hover:border-primary/40 hover:bg-primary/5">
                <BarChart3 className="h-4 w-4" />
              </Button>
            </Link>
          )}
          </>
          )}
          {canEdit('vehicles') && (
            // v2: AddVehicleDialog draws its own trigger for every tenant, so it
            // is shrunk from here to the HEADER_PRIMARY_V2 pill (32px, 13px
            // text, 14px icon) rather than inside the dialog.
            <div
              data-add-vehicle-trigger
              data-tour="add-vehicle"
              // Hidden, not unmounted, on an empty fleet: the empty state's
              // "Add your first vehicle" opens the dialog through this trigger.
              className={`flex-1 sm:flex-none [&>button]:w-full sm:[&>button]:w-auto${
                teachEmptyFleet ? " hidden" : ""
              }${
                v2Chrome
                  ? " [&>button]:h-8 [&>button]:gap-1.5 [&>button]:rounded-full [&>button]:px-3.5 [&>button]:text-[13px] [&>button_svg]:!size-3.5 [&>button_svg]:!mr-0"
                  : ""
              }`}
            >
              {/* v2 (northwind): the redesigned four-screen dialog. Same
                  save path; everyone else keeps v1's. */}
              {v2Chrome ? <AddVehicleDialogV2 /> : <AddVehicleDialog />}
            </div>
          )}
        </div>
      </div>

      <SkeletonRegion loading={isLoading} className="space-y-6">
      {/* Fleet Summary Cards — none on an empty fleet (a chart of zeros is noise). */}
      {v2Chrome ? (
        teachEmptyFleet ? null : (
        <OverviewFlip
          flipped={filtersOpen}
          onFlipBack={() => setFiltersOpen(false)}
          front={
            // One graph, "Cars on rent", and the Availability card, over the same
            // rows the table shows (every page of them). v1 keeps the six tiles.
            <VehiclesOverview
              vehicles={filteredVehicles}
              onRent={onRentV2}
              filtered={Object.values(filters).some((value) => !!value && value !== 'all') || !!inshurFilterSpec}
            />
          }
          back={
            <VehiclesFilterPanel
              filters={filters}
              onChange={updateFilters}
              onClear={() => updateFilters({ search: '', status: 'all', make: 'all', year: 'all', performance: 'all', ownership: 'all', health: 'all' })}
              onClose={() => setFiltersOpen(false)}
              makes={uniqueMakes}
              years={uniqueYears}
              showOwnership={!ownersHidden}
              owners={vehicleOwnersList}
              showHealth={fleetHealthEnabled}
            />
          }
        />
        )
      ) : (
      <FleetSummaryCards vehicles={filteredVehicles} currencyCode={currencyCode} />
      )}

      {/* Filters */}
      {!v2Chrome && !teachEmptyFleet && (() => {
        const statusOptions = [
          { value: 'all', label: 'All Status' },
          { value: 'available', label: 'Available' },
          { value: 'rented', label: 'Rented' },
          { value: 'paused', label: 'Paused' },
          { value: 'unavailable', label: 'Unavailable' },
          { value: 'disposed', label: 'Disposed' },
        ];
        const performanceOptions = [
          { value: 'all', label: 'All' },
          { value: 'profitable', label: 'Profitable' },
          { value: 'loss', label: 'Loss Making' },
        ];
        const activeStatusLabel = statusOptions.find(s => s.value === filters.status)?.label;
        const activeMakeLabel = filters.make !== 'all' ? filters.make : null;
        const activeYearLabel = filters.year !== 'all' ? filters.year : null;
        const healthOptions = [
          { value: 'all', label: 'All health' },
          { value: 'needs_attention', label: 'Needs attention' },
          { value: 'not_road_legal', label: 'Not road legal' },
          { value: 'overdue', label: 'Overdue' },
          { value: 'unknown', label: 'Unknown' },
        ];
        const activePerformanceLabel = performanceOptions.find(p => p.value === filters.performance)?.label;
        const activeHealthLabel = healthOptions.find(h => h.value === filters.health)?.label;
        const hasAnyFilter = filters.search || filters.status !== 'all' || filters.make !== 'all' || filters.year !== 'all' || filters.performance !== 'all';

        return (
          <div className="flex flex-col sm:flex-row sm:flex-wrap gap-3 sm:items-center">
            <div className="relative w-full sm:flex-1 sm:min-w-[200px]">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground h-4 w-4" />
              <Input
                placeholder="Search vehicles..."
                value={filters.search}
                onChange={(e) => updateFilters({ search: e.target.value })}
                className="pl-10 h-8 text-sm"
              />
            </div>

            {/* Status + Make + Year + Performance grouped */}
            <div className="grid grid-cols-4 w-full sm:w-auto sm:flex sm:items-center">
              <VehicleFilterPopover
                label="Status"
                active={filters.status !== 'all'}
                activeLabel={filters.status !== 'all' ? activeStatusLabel : undefined}
                options={statusOptions}
                value={filters.status}
                onChange={(v) => updateFilters({ status: v })}
                className="rounded-r-none border-r-0 w-full sm:w-auto"
              />
              <VehicleFilterPopover
                label="Make"
                active={filters.make !== 'all'}
                activeLabel={activeMakeLabel || undefined}
                options={[{ value: 'all', label: 'All Makes' }, ...uniqueMakes.map(m => ({ value: m, label: m }))]}
                value={filters.make}
                onChange={(v) => updateFilters({ make: v })}
                className="rounded-none border-r-0 w-full sm:w-auto"
              />
              <VehicleFilterPopover
                label="Year"
                active={filters.year !== 'all'}
                activeLabel={activeYearLabel || undefined}
                options={[{ value: 'all', label: 'All Years' }, ...uniqueYears.map(y => ({ value: y.toString(), label: y.toString() }))]}
                value={filters.year}
                onChange={(v) => updateFilters({ year: v })}
                className="rounded-none border-r-0 w-full sm:w-auto"
              />
              <VehicleFilterPopover
                label="P&L"
                active={filters.performance !== 'all'}
                activeLabel={filters.performance !== 'all' ? activePerformanceLabel : undefined}
                options={performanceOptions}
                value={filters.performance}
                onChange={(v) => updateFilters({ performance: v as PerformanceFilter })}
                className="rounded-l-none w-full sm:w-auto"
              />
            </div>

            {!ownersHidden && (() => {
              const ownershipOptions = [
                { value: 'all', label: 'All vehicles' },
                { value: 'own', label: 'Own fleet' },
                { value: 'managed', label: 'All managed' },
                ...vehicleOwnersList.map(o => ({ value: o.id, label: o.full_name })),
              ];
              const activeOwnershipLabel = ownershipOptions.find(o => o.value === filters.ownership)?.label;
              return (
                <VehicleFilterPopover
                  label="Ownership"
                  active={filters.ownership !== 'all'}
                  activeLabel={filters.ownership !== 'all' ? activeOwnershipLabel : undefined}
                  options={ownershipOptions}
                  value={filters.ownership}
                  onChange={(v) => updateFilters({ ownership: v })}
                  className="w-full sm:w-auto"
                />
              );
            })()}

            {fleetHealthEnabled && (
              <VehicleFilterPopover
                label="Health"
                active={filters.health !== 'all'}
                activeLabel={filters.health !== 'all' ? activeHealthLabel : undefined}
                options={healthOptions}
                value={filters.health}
                onChange={(v) => updateFilters({ health: v as HealthFilter })}
                className="w-full sm:w-auto"
              />
            )}

            {(hasAnyFilter || filters.ownership !== 'all' || filters.health !== 'all') && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => updateFilters({ search: '', status: 'all', make: 'all', year: 'all', performance: 'all', ownership: 'all', health: 'all' })}
                className="h-8 gap-1 text-muted-foreground hover:text-foreground self-start"
              >
                <X className="h-3.5 w-3.5" />
                Clear
              </Button>
            )}
          </div>
        );
      })()}

      {/* INSHUR deep-link filter — set by the dashboard metric and Settings' readiness counters */}
      {inshurFilterSpec && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-[#f1f5f9] bg-[#f8fafc] px-3 py-2 dark:border-gray-800 dark:bg-gray-900/40">
          <ShieldCheck className="h-4 w-4 text-[#6366f1]" />
          <span className="text-sm text-[#404040] dark:text-gray-300">
            Showing {filteredVehicles.length} vehicle{filteredVehicles.length === 1 ? '' : 's'} that {inshurFilterSpec.predicate}
          </span>
          <Button
            variant="ghost"
            size="sm"
            className="h-7 gap-1 text-muted-foreground hover:text-foreground"
            onClick={() => {
              const params = new URLSearchParams(searchParams.toString());
              params.delete('inshur');
              router.push(`?${params.toString()}`);
            }}
          >
            <X className="h-3.5 w-3.5" />
            Clear filter
          </Button>
        </div>
      )}

      {v2Chrome && !isLoading && !teachEmptyFleet && <HiddenFromWebsite cars={vehicles} today={tenantToday(tenant?.timezone)} />}

      {/* Table */}
      {filteredVehicles.length === 0 || teachEmptyFleet ? (
        teachEmptyFleet ? (
          <VehiclesTeachingEmptyState
            onAddVehicle={() => {
              // Same programmatic open as the button below — the dialog's
              // trigger owns its own state, so there is nothing to lift.
              const addButton = document.querySelector('[data-add-vehicle-trigger] button') as HTMLButtonElement;
              addButton?.click();
            }}
          />
        ) : (
        <EmptyState
          icon={Plus}
          title="No vehicles found"
          description="No vehicles match your current filters. Try adjusting your search criteria."
          actionLabel="Add Vehicle"
          onAction={() => {
            // Open add vehicle dialog programmatically
            const addButton = document.querySelector('[data-add-vehicle-trigger] button') as HTMLButtonElement;
            addButton?.click();
          }}
        />
        )
      ) : (
        v2Chrome ? (
          // v2: the rentals list's table (components/shared/list-table-v2). No
          // pager, rows arrive as it scrolls, and from md up the box fills the
          // window under it. No thumbnail and no View column: the photo opens
          // on hovering the registration, and the row opens the vehicle. No
          // sort controls: newest added first, always. No Location column.
          <ListTable
            rows={vehicleRows}
            fillViewport
            // Five columns fit the kit's 720px; the gated Owner, INSHUR and
            // Health columns need the room they had.
            minWidth={!ownersHidden || inshurEnabled || fleetHealthEnabled ? "min-w-[880px]" : undefined}
          >
            <ListTableHeader>
              <ListHead className="w-[22%]">Vehicle</ListHead>
              <ListHead className="w-[30%]">Make / model</ListHead>
              <ListHead className="w-[12%]">Year</ListHead>
              <ListHead className="w-[18%]">Color</ListHead>
              {!ownersHidden && <ListHead className="w-[12%]">Owner</ListHead>}
              {inshurEnabled && <ListHead className="w-[12%]">INSHUR</ListHead>}
              <ListHead className="w-[18%]">Status</ListHead>
              {fleetHealthEnabled && <ListHead className="w-[10%]">Health</ListHead>}
            </ListTableHeader>
            <ListBody>
              {vehicleRows.visible.map((vehicle, index) => {
                const status = resolveVehicleStatus(withRentalSignal(vehicle));
                const hidden = hiddenBecause(vehicle, tenantToday(tenant?.timezone));
                // Off sale: resolved 'Unavailable' only (every hire duration
                // switched off), not Paused, Maintenance or Disposed. The row
                // recedes and the car's name is struck through, while Status
                // keeps full strength so the red word still reads. Dimmed per
                // CELL, never on the row, so the row's purple hover stays at
                // full strength.
                const unavailable = (status || '').toLowerCase() === 'unavailable';
                const dim = unavailable ? 'opacity-60' : undefined;
                const struck = 'line-through decoration-muted-foreground';
                return (
                  <ListRow
                    key={vehicle.id}
                    // Anchor for the Vehicles tab tour: the FIRST row only.
                    data-tour={index === 0 ? 'vehicle-row' : undefined}
                    data-unavailable={unavailable || undefined}
                    onOpen={() => handleRowClick(vehicle.id)}
                  >
                    <ListCell className={dim}>
                      <div className="flex min-w-0 items-center">
                        {/* A real link, so the record stays reachable by keyboard. */}
                        <VehicleRegLink
                          vehicleId={vehicle.id}
                          reg={vehicle.reg}
                          photoUrl={vehicle.vehicle_photos?.[0]?.photo_url || vehicle.photo_url}
                          className={cn(
                            LIST_CLASSES.identifier,
                            'min-w-0 truncate',
                            unavailable ? struck : 'hover:underline',
                          )}
                        />
                      </div>
                    </ListCell>
                    {/* One line, like every rentals cell: two-line cells made
                        these rows a quarter taller than the rentals rows. */}
                    <ListCell className={dim}>
                      <span className={cn('block truncate', LIST_CLASSES.text, unavailable && struck)}>
                        {vehicle.make} <span className="font-normal text-muted-foreground">{vehicle.model}</span>
                      </span>
                    </ListCell>
                    <ListCell className={cn('tabular-nums', dim)}>
                      {vehicle.year ? (
                        <span className={LIST_CLASSES.text}>{vehicle.year}</span>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </ListCell>
                    <ListCell className={dim}>
                      {vehicle.colour ? (
                        <span className={`block truncate ${LIST_CLASSES.text}`}>{vehicle.colour}</span>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </ListCell>
                    {!ownersHidden && (
                      <ListCell className={dim}>
                        {vehicle.owner_id ? (
                          <Link
                            href={`/vehicle-owners/${vehicle.owner_id}`}
                            onClick={(e) => e.stopPropagation()}
                            className="block truncate text-sm font-medium text-primary hover:underline"
                          >
                            {vehicle.vehicle_owners?.full_name ?? "Owner"}
                          </Link>
                        ) : (
                          <ListMetaChip>Own fleet</ListMetaChip>
                        )}
                      </ListCell>
                    )}
                    {inshurEnabled && (
                      // The whole row navigates; the badge's re-check button must not.
                      <ListCell className={dim} onClick={(e) => e.stopPropagation()}>
                        {/* The badge with its re-check button is a flex row, and
                            a flex row starts at the start edge on its own. */}
                        <div className="flex">
                          <InshurEligibilityBadge
                            compact
                            state={inshurStateByVehicle.get(vehicle.id) ?? 'not_checked'}
                            sourceMode={inshurEligibilityByVehicle.get(vehicle.id)?.source_mode ?? inshurConfig.mode}
                            checkedAt={inshurEligibilityByVehicle.get(vehicle.id)?.checked_at}
                            vin={vehicle.vin}
                            vehicleState={vehicle.garaging_state}
                            statesAllowed={inshurConfig.statesAllowed}
                            isRechecking={inshurPendingVehicleId === vehicle.id}
                            onRecheck={vehicle.vin ? () => recheckInshur(vehicle.id) : undefined}
                          />
                        </div>
                      </ListCell>
                    )}
                    <ListCell>
                      {hidden && (status || '').toLowerCase() === 'available' ? (
                        <span title={`Hidden from your website: ${hidden}`}>
                          <ListStatusText tone="warning">Not on website</ListStatusText>
                        </span>
                      ) : (
                      <ListStatusText tone={VEHICLE_STATUS_TONE[(status || '').toLowerCase()] ?? 'muted'}>
                        {status ? status.charAt(0).toUpperCase() + status.slice(1) : '—'}
                      </ListStatusText>
                      )}
                    </ListCell>
                    {fleetHealthEnabled && (
                      <ListCell className={dim}>
                        <HealthStatusChip status={healthStatusFor(vehicle.id)} compact />
                      </ListCell>
                    )}
                  </ListRow>
                );
              })}
            </ListBody>
          </ListTable>
        ) : (
        <Card>
          <CardContent className="p-0">
            <div className="max-h-[calc(100vh-380px)] min-h-[300px] overflow-auto relative">
            <Table key={`${sortField || 'default'}-${sortDirection}`}>
               <TableHeader className="sticky top-0 z-10 bg-background">
                 <TableRow>
                   <TableHead>Photo</TableHead>
                   <TableHead>Registration</TableHead>
                  <TableHead>Make/Model</TableHead>
                  <TableHead>Year</TableHead>
                  <TableHead>Color</TableHead>
                  {!ownersHidden && <TableHead>Owner</TableHead>}
                  {hasPickupLocations && <TableHead>Location</TableHead>}
                  {inshurEnabled && <TableHead>INSHUR</TableHead>}
                  <TableHead>Status</TableHead>
                  {fleetHealthEnabled && <TableHead>Health</TableHead>}
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paginatedVehicles.map((vehicle, index) => {
                  console.log(`Rendering vehicle ${index}:`, vehicle.reg, vehicle.status);
                  return (
                    <TableRow
                      key={`${vehicle.id}-${sortField || 'default'}-${sortDirection}`}
                      // Anchor for the Vehicles tab tour (`lib/tab-tours/vehicles.ts`).
                      // The FIRST row only — one row is the anchor, never the table.
                      data-tour={index === 0 ? 'vehicle-row' : undefined}
                      className="cursor-pointer hover:bg-muted/50"
                       onClick={() => handleRowClick(vehicle.id)}
                     >
                     <TableCell>
                       <VehiclePhotoThumbnail
                         photoUrl={vehicle.vehicle_photos?.[0]?.photo_url || vehicle.photo_url}
                         vehicleReg={vehicle.reg}
                         size="sm"
                         onClick={() => router.push(`/vehicles/${vehicle.id}`)}
                       />
                     </TableCell>
                     <TableCell>
                      <Link
                        href={`/vehicles/${vehicle.id}`}
                        className="font-semibold text-foreground hover:text-primary hover:underline"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {vehicle.reg}
                      </Link>
                    </TableCell>
                    <TableCell>
                      <div className="space-y-1">
                        <div className="font-medium">{vehicle.make}</div>
                        <div className="text-sm text-muted-foreground truncate">
                          {vehicle.model}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>{vehicle.year || '—'}</TableCell>
                    <TableCell>{vehicle.colour}</TableCell>
                    {!ownersHidden && (
                    <TableCell>
                      {vehicle.owner_id ? (
                        <Link
                          href={`/vehicle-owners/${vehicle.owner_id}`}
                          onClick={(e) => e.stopPropagation()}
                          className="text-sm text-[#6366f1] hover:underline"
                        >
                          {vehicle.vehicle_owners?.full_name ?? "Owner"}
                        </Link>
                      ) : (
                        <Badge variant="outline" className="text-xs border-gray-300 text-[#737373]">Own fleet</Badge>
                      )}
                    </TableCell>
                    )}
                    {hasPickupLocations && (
                      <TableCell>
                        {vehicle.pickup_location_id ? (
                          <span className="text-sm text-foreground">{locationNameById.get(vehicle.pickup_location_id) ?? "—"}</span>
                        ) : (
                          <span className="text-sm text-muted-foreground">Any</span>
                        )}
                      </TableCell>
                    )}
                    {inshurEnabled && (
                      /* The whole row navigates; the badge's re-check button must not. */
                      <TableCell onClick={(e) => e.stopPropagation()}>
                        <InshurEligibilityBadge
                          compact
                          state={inshurStateByVehicle.get(vehicle.id) ?? 'not_checked'}
                          sourceMode={inshurEligibilityByVehicle.get(vehicle.id)?.source_mode ?? inshurConfig.mode}
                          checkedAt={inshurEligibilityByVehicle.get(vehicle.id)?.checked_at}
                          vin={vehicle.vin}
                          vehicleState={vehicle.garaging_state}
                          statesAllowed={inshurConfig.statesAllowed}
                          isRechecking={inshurPendingVehicleId === vehicle.id}
                          onRecheck={vehicle.vin ? () => recheckInshur(vehicle.id) : undefined}
                        />
                      </TableCell>
                    )}
                    <TableCell className="text-center">
                      <VehicleStatusBadge status={resolveVehicleStatus(withRentalSignal(vehicle))} />
                    </TableCell>
                    {fleetHealthEnabled && (
                      <TableCell>
                        <HealthStatusChip status={healthStatusFor(vehicle.id)} compact />
                      </TableCell>
                    )}
                     <TableCell className="text-right">
                       <Button
                         variant="ghost"
                         size="sm"
                         onClick={(e) => {
                           e.stopPropagation();
                           router.push(`/vehicles/${vehicle.id}`);
                         }}
                       >
                         <Eye className="h-4 w-4" />
                       </Button>
                     </TableCell>
                   </TableRow>
                   );
                 })}
               </TableBody>
            </Table>
            </div>
          </CardContent>
        </Card>
        )
      )}

      {/* Pagination */}
      {v2Chrome && filteredVehicles.length > 0 && !teachEmptyFleet && (
        <ListFooter rows={vehicleRows} one="vehicle" many="vehicles" />
      )}
      </SkeletonRegion>
      {!v2Chrome && (
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
        <div className="text-sm text-muted-foreground">
          Showing {paginatedVehicles.length} of {filteredVehicles.length} vehicles
        </div>
        <div className="flex items-center gap-4 w-full sm:w-auto flex-wrap justify-center sm:justify-end">
          <div className="flex items-center gap-2">
            <span className="text-sm text-muted-foreground">Rows per page:</span>
            <Select value={pageSize.toString()} onValueChange={(value) => {
              setPageSize(parseInt(value));
              setCurrentPage(1);
              const params = new URLSearchParams(searchParams.toString());
              params.set('limit', value);
              params.delete('page');
              router.push(`?${params.toString()}`);
            }}>
              <SelectTrigger className="w-20">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="25">25</SelectItem>
                <SelectItem value="50">50</SelectItem>
                <SelectItem value="100">100</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={currentPage === 1}
              onClick={() => {
                setCurrentPage(currentPage - 1);
                const params = new URLSearchParams(searchParams.toString());
                params.set('page', (currentPage - 1).toString());
                router.push(`?${params.toString()}`);
              }}
            >
              Previous
            </Button>

            <span className="text-sm text-muted-foreground whitespace-nowrap">
              Page {currentPage} of {totalPages || 1}
            </span>

            <Button
              variant="outline"
              size="sm"
              disabled={currentPage === totalPages || totalPages <= 1}
              onClick={() => {
                setCurrentPage(currentPage + 1);
                const params = new URLSearchParams(searchParams.toString());
                params.set('page', (currentPage + 1).toString());
                router.push(`?${params.toString()}`);
              }}
            >
              Next
            </Button>
          </div>
        </div>
      </div>
      )}
    </div>
  );
}
