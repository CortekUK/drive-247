import { useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { calculateDuration, getRentalStatus } from "@/lib/rental-utils";
import { useTenant } from "@/contexts/TenantContext";
import { countStatuses, openRentalStatus, owedCents, rentalDaysLate } from "@/components/rentals-v2/rental-late";

export interface RentalFilters {
  captureStatus?: string;
  search?: string;
  status?: string;
  paymentMode?: string;
  duration?: string;
  durationMin?: number;
  durationMax?: number;
  initialPayment?: string;
  startDateFrom?: Date;
  startDateTo?: Date;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
  page?: number;
  pageSize?: number;
  bonzahStatus?: string;
  /**
   * Deposit-hold cohort, set by the app-wide deposit banner's CTAs
   * (`/rentals?depositHold=unsecured`). Values match DepositCohortKey in
   * components/banners/sources/deposit-hold-banners.tsx.
   *
   * Exists for the same reason `bonzahStatus` does: a banner that counts N
   * rentals has to be able to hand the operator exactly those N rentals, or the
   * count is unverifiable and the CTA is a dead end.
   */
  depositHold?: string;
  extensionRequested?: boolean;
  cancellationRequested?: boolean;
}

export interface EnhancedRental {
  id: string;
  rental_number: string;
  start_date: string;
  end_date: string | null;
  pickup_time?: string | null;
  return_time?: string | null;
  rental_period_type?: string;
  monthly_amount: number;
  discount_applied: number | null;
  promo_code: string | null;
  protection_cost: number;
  total_amount: number;
  /**
   * What the rental has actually been charged: its Charge ledger entries,
   * refundable deposit left out. Null before any charge exists. Use this for a
   * "Total" column: `total_amount` (monthly_amount) is the grand total on a
   * booking-site rental but only the rental price on one made in the portal,
   * where tax, fees and extras are separate charges (QA R2.12).
   */
  billed_total: number | null;
  /** What is still to pay on those charges, in dollars. Null before any charge exists. */
  owed_total?: number | null;
  /** Whole days past its return and not back (0 when it is not late). Only with `showLate`. */
  days_late?: number;
  status: string;
  computed_status: string;
  approval_status?: string;
  payment_status?: string;
  duration_months: number;
  initial_payment: number | null;
  payment_mode?: string;
  created_at?: string;
  is_extended?: boolean;
  auto_extend_enabled?: boolean;
  auto_extend_status?: string | null;
  previous_end_date?: string | null;
  cancellation_requested?: boolean;
  bonzah_status?: string | null;
  review_status?: 'pending' | 'reviewed' | 'skipped' | null;
  review_rating?: number | null;
  customer: {
    id: string;
    name: string;
  };
  vehicle: {
    id: string;
    reg: string;
    make: string;
    model: string;
  };
}

export interface RentalStats {
  total: number;
  active: number;
  closed: number;
  pending: number;
  avgDuration: number;
}

const ITEMS_PER_PAGE = 25;

/** The API stops at 1,000 rows, so a long list of charges is read in pages. */
async function readAllCharges(tenantId: string, rentalIds: string[]) {
  const size = 1000;
  const all: { rental_id: string; amount: number; remaining_amount: number | null }[] = [];
  for (let from = 0; ; from += size) {
    const { data, error } = await (supabase as any)
      .from("ledger_entries")
      .select("rental_id, amount, remaining_amount")
      .eq("tenant_id", tenantId)
      .eq("type", "Charge")
      .neq("category", "Security Deposit")
      .in("rental_id", rentalIds)
      .order("id", { ascending: true })
      .range(from, from + size - 1);
    // Money we could not read is shown as a dash, never as "Paid".
    if (error) return null;
    all.push(...(data ?? []));
    if ((data ?? []).length < size) return all;
  }
}

/**
 * `showLate` (the v2 list, feat-044): a car past its return and not closed is
 * "Late", not "Completed". Everyone else keeps the words they had.
 */
export const useEnhancedRentals = (filters: RentalFilters = {}, { showLate = false }: { showLate?: boolean } = {}) => {
  const { tenant } = useTenant();
  const {
    search = "",
    status = "all",
    paymentMode = "all",
    duration = "all",
    durationMin,
    durationMax,
    initialPayment = "all",
    startDateFrom,
    startDateTo,
    sortBy = "start_date",
    sortOrder = "desc",
    page = 1,
    pageSize = ITEMS_PER_PAGE,
    captureStatus,
    bonzahStatus,
    depositHold,
    extensionRequested,
    cancellationRequested
  } = filters;

  // Create a stable query key by serializing Date objects to strings. Status and
  // page are not in it: they only pick from the rentals already read (below), so
  // changing them is instant and the status counts never blink out.
  const stableQueryKey = [
    "enhanced-rentals",
    tenant?.id,
    search,
    paymentMode,
    duration,
    durationMin,
    durationMax,
    initialPayment,
    startDateFrom?.toISOString(),
    startDateTo?.toISOString(),
    sortBy,
    sortOrder,
    captureStatus,
    bonzahStatus,
    depositHold,
    extensionRequested,
    cancellationRequested,
    showLate
  ];

  const pick = useCallback(
    (everyStatus: EnhancedRental[]) => {
      // The status filter comes last, so the counts say how many each status
      // button would show ('active' and 'Active' are both used).
      const statusCounts = countStatuses(everyStatus.map((r) => r.computed_status));
      const enhancedRentals =
        status === "all" ? everyStatus : everyStatus.filter((r) => r.computed_status.toLowerCase() === status.toLowerCase());
      // Late: the car that has been gone longest is the one to call first.
      if (status.toLowerCase() === "late") enhancedRentals.sort((a, b) => (b.days_late ?? 0) - (a.days_late ?? 0));

      // Paginate filtered results
      const startIndex = (page - 1) * pageSize;
      const paginatedRentals = enhancedRentals.slice(startIndex, startIndex + pageSize);

      // Calculate stats from ALL filtered data (not just current page)
      const stats: RentalStats = {
        total: enhancedRentals.length,
        active: enhancedRentals.filter(r => r.computed_status === "Active").length,
        closed: enhancedRentals.filter(r => r.computed_status === "Completed").length,
        pending: enhancedRentals.filter(r => r.computed_status === "Pending").length,
        avgDuration: enhancedRentals.length > 0
          ? Math.round(enhancedRentals.reduce((sum, r) => sum + r.duration_months, 0) / enhancedRentals.length)
          : 0
      };

      return {
        rentals: paginatedRentals,
        allRentals: enhancedRentals,
        everyRentals: everyStatus,
        stats,
        totalCount: enhancedRentals.length,
        statusCounts,
        totalPages: Math.ceil(enhancedRentals.length / pageSize)
      };
    },
    [status, page, pageSize],
  );

  return useQuery({
    select: pick,
    queryKey: stableQueryKey,
    queryFn: async () => {
      if (!tenant) throw new Error("No tenant context available");

      let query = supabase
        .from("rentals")
        .select(`
          id,
          rental_number,
          start_date,
          end_date,
          pickup_time,
          return_time,
          monthly_amount,
          discount_applied,
          promo_code,
          status,
          approval_status,
          payment_status,
          payment_mode,
          created_at,
          is_extended,
          auto_extend_enabled,
          auto_extend_status,
          previous_end_date,
          cancellation_requested,
          deposit_hold_status,
          customers!rentals_customer_id_fkey(id, name),
          vehicles!rentals_vehicle_id_fkey(id, reg, make, model)
        `, { count: 'exact' })
        .eq("tenant_id", tenant.id) as any;

      // Note: Customer type filter moved to client-side to work with regular joins

      // Apply date range filters
      if (startDateFrom) {
        query = query.gte("start_date", startDateFrom.toISOString().split('T')[0]);
      }
      if (startDateTo) {
        query = query.lte("start_date", startDateTo.toISOString().split('T')[0]);
      }

      // Apply sorting
      const ascending = sortOrder === "asc";
      if (sortBy === "rental_number") {
        query = query.order("rental_number", { ascending });
      } else if (sortBy === "monthly_amount") {
        query = query.order("monthly_amount", { ascending });
      } else if (sortBy === "end_date") {
        query = query.order("end_date", { ascending, nullsFirst: !ascending });
      } else {
        query = query.order(sortBy as any, { ascending });
      }

      const { data: rentalsData, error } = await query;

      if (error) throw error;

      // Get initial payments and bonzah policies for these rentals
      const rentalIds = rentalsData?.map((r: any) => r.id) || [];

      const [{ data: initialPayments }, { data: bonzahPolicies }, { data: rentalReviews }, charges] = await Promise.all([
        supabase
          .from("payments")
          .select("rental_id, amount, capture_status")
          .eq("tenant_id", tenant.id)
          .in("rental_id", rentalIds)
          .eq("payment_type", "InitialFee"),
        supabase
          .from("bonzah_insurance_policies")
          .select("rental_id, status")
          .eq("tenant_id", tenant.id)
          .in("rental_id", rentalIds),
        (supabase as any)
          .from("rental_reviews")
          .select("rental_id, rating, is_skipped")
          .eq("tenant_id", tenant.id)
          .in("rental_id", rentalIds),
        readAllCharges(tenant.id, rentalIds),
      ]);

      const billedMap = new Map<string, number>();
      const remainingMap = new Map<string, (number | null)[]>();
      for (const c of charges ?? []) {
        remainingMap.set(c.rental_id, [...(remainingMap.get(c.rental_id) ?? []), c.remaining_amount]);
        billedMap.set(c.rental_id, Math.round(((billedMap.get(c.rental_id) ?? 0) + Number(c.amount || 0)) * 100) / 100);
      }

      const initialPaymentMap = new Map(
        initialPayments?.map(p => [p.rental_id, { amount: p.amount, capture_status: p.capture_status }]) || []
      );

      const bonzahPolicyMap = new Map(
        bonzahPolicies?.map((p: any) => [p.rental_id, p.status]) || []
      );

      const reviewMap = new Map(
        rentalReviews?.map((r: any) => [r.rental_id, { rating: r.rating, is_skipped: r.is_skipped }]) || []
      );

      // Transform and filter data - skip rentals with missing customer or vehicle
      const everyStatus: EnhancedRental[] = (rentalsData || [])
        .filter((rental: any) => rental.customers && rental.vehicles)
        .map((rental: any) => {
          const periodType = 'Monthly';
          const durationMonths = calculateDuration(rental.start_date, rental.end_date, periodType);
          const clockStatus = getRentalStatus(rental.start_date, rental.end_date, rental.status, {
            returnTime: rental.return_time,
            autoExtendEnabled: rental.auto_extend_enabled,
            autoExtendStatus: rental.auto_extend_status,
          });
          const daysLate = showLate ? rentalDaysLate(rental, tenant.timezone) : 0;
          const computedStatus = showLate ? openRentalStatus(clockStatus, rental.status, daysLate) : clockStatus;
          const remaining = remainingMap.get(rental.id);
          const initialPaymentData = initialPaymentMap.get(rental.id);
          const initialPaymentAmount = initialPaymentData?.amount || null;
          const paymentCaptureStatus = initialPaymentData?.capture_status || null;
          const totalAmount = rental.monthly_amount;
          const protectionCost = 0; // Protection cost not stored separately in current schema

          return {
            id: rental.id,
            rental_number: rental.rental_number,
            start_date: rental.start_date,
            end_date: rental.end_date,
            pickup_time: rental.pickup_time ?? null,
            return_time: rental.return_time ?? null,
            rental_period_type: periodType,
            monthly_amount: rental.monthly_amount,
            discount_applied: rental.discount_applied ?? null,
            promo_code: rental.promo_code ?? null,
            protection_cost: protectionCost,
            total_amount: totalAmount,
            billed_total: billedMap.get(rental.id) ?? null,
            owed_total: remaining ? owedCents(remaining) / 100 : null,
            days_late: daysLate,
            status: rental.status,
            computed_status: computedStatus,
            approval_status: rental.approval_status,
            payment_status: rental.payment_status,
            duration_months: durationMonths,
            initial_payment: initialPaymentAmount,
            payment_capture_status: paymentCaptureStatus,
            created_at: rental.created_at,
            payment_mode: rental.payment_mode,
            is_extended: rental.is_extended,
            auto_extend_enabled: rental.auto_extend_enabled,
            auto_extend_status: rental.auto_extend_status,
            previous_end_date: rental.previous_end_date,
            cancellation_requested: rental.cancellation_requested,
            bonzah_status: bonzahPolicyMap.get(rental.id) || null,
            review_status: computedStatus === 'Completed'
              ? reviewMap.has(rental.id)
                ? reviewMap.get(rental.id)!.is_skipped ? 'skipped' : 'reviewed'
                : 'pending'
              : null,
            review_rating: reviewMap.get(rental.id)?.rating || null,
            customer: rental.customers as any,
            vehicle: rental.vehicles as any,
          };
        })
        .filter((rental: EnhancedRental) => {
          // Apply payment mode filter
          if (paymentMode !== "all") {
            if (rental.payment_mode !== paymentMode) return false;
          }

          // Apply search filter (client-side for related fields)
          if (search) {
            const searchLower = search.toLowerCase();
            const matchesRentalNumber = rental.rental_number?.toLowerCase().includes(searchLower);
            const matchesCustomer = rental.customer?.name?.toLowerCase().includes(searchLower);
            const matchesVehicle = rental.vehicle?.reg?.toLowerCase().includes(searchLower);
            if (!matchesRentalNumber && !matchesCustomer && !matchesVehicle) return false;
          }

          // Apply duration filter (custom range takes precedence)
          if (durationMin !== undefined || durationMax !== undefined) {
            const months = rental.duration_months;
            if (durationMin !== undefined && months < durationMin) return false;
            if (durationMax !== undefined && months > durationMax) return false;
          } else if (duration !== "all") {
            const months = rental.duration_months;
            if (duration === "≤3 mo" && months > 3) return false;
            if (duration === "3–6 mo" && (months <= 3 || months > 6)) return false;
            if (duration === "6–12 mo" && (months <= 6 || months > 12)) return false;
            if (duration === "12–18 mo" && (months <= 12 || months > 18)) return false;
            if (duration === "18–24 mo" && (months <= 18 || months > 24)) return false;
            if (duration === ">24 mo" && months <= 24) return false;
          }

          // Apply initial payment filter
          if (initialPayment !== "all") {
            if (initialPayment === "set" && !rental.initial_payment) return false;
            if (initialPayment === "missing" && rental.initial_payment) return false;
          }

          // Apply capture status filter
          if (captureStatus) {
            if (captureStatus === "requires_capture" && (rental as any).payment_capture_status !== "requires_capture") {
              return false;
            }
          }

          // Apply Bonzah status filter
          if (bonzahStatus) {
            if (bonzahStatus === 'ins_quoted') {
              if (rental.bonzah_status !== 'quoted') return false;
            } else if (bonzahStatus === 'ins_pending') {
              if (rental.bonzah_status !== 'insufficient_balance') return false;
            } else if (bonzahStatus === 'insufficient_balance') {
              if (rental.bonzah_status !== 'insufficient_balance') return false;
            } else {
              if (rental.bonzah_status !== bonzahStatus) return false;
            }
          }

          // Apply deposit-hold cohort filter.
          //
          // Mirrors the cohort assignment in the deposit banner. It is
          // DELIBERATELY coarse: the banner owns the precise classification, and
          // duplicating that logic here would let the two drift so the count in
          // the bar stopped matching the rows in the list. Each branch is the
          // widest predicate that still cannot include a rental from a different
          // cohort.
          if (depositHold) {
            const hs = (rental as any).deposit_hold_status as string | null;
            const finished = ['Closed', 'Completed', 'Cancelled', 'Canceled', 'Rejected']
              .includes(String(rental.status));
            // Every cohort describes a car that is still out. A finished rental
            // whose deposit was correctly returned must never appear here.
            if (finished) return false;

            if (depositHold === 'disputed') {
              if (hs !== 'disputed') return false;
            } else if (depositHold === 'needs_customer') {
              if (hs !== 'requires_action') return false;
            } else if (depositHold === 'unsecured' || depositHold === 'retrying') {
              // Both are "no money held". The banner splits them on whether a
              // retry is already scheduled; the list shows the union so a count
              // from either chip lands on a superset rather than an empty page.
              if (!(hs === null || hs === 'failed' || hs === 'expired' || hs === 'released')) {
                return false;
              }
            } else if (depositHold === 'unconfirmed') {
              if (!['needs_review', 'processing', 'refreshing', 'capturing'].includes(String(hs))) {
                return false;
              }
            } else if (depositHold === 'pre_handover') {
              if (String(rental.status).toLowerCase() !== 'pending') return false;
              if (hs === 'held') return false;
            }
          }

          // Apply extension requested filter
          if (extensionRequested) {
            if (!rental.is_extended) return false;
          }

          // Apply cancellation requested filter
          if (cancellationRequested) {
            if (!rental.cancellation_requested) return false;
          }

          return true;
        });

      return everyStatus as EnhancedRental[];
    },
    enabled: !!tenant,
    staleTime: 30000, // Consider data fresh for 30 seconds to prevent excessive refetches
    refetchOnWindowFocus: false, // Don't refetch on window focus
  });
};
