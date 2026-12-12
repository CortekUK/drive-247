"use client";

import { LegacyDetailTimeline } from "@/components/timeline-v2/legacy-detail-timeline";
import { useState, useMemo, useRef, useEffect } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { ChevronLeft, Car, FileText, DollarSign, Wrench, Calendar, TrendingUp, TrendingDown, Plus, Shield, Clock, Trash2, Receipt, Users, Eye, EyeOff, Pencil, Ban, Upload, Lock, RefreshCw, Check, Gauge, X, AlertTriangle, Activity, ChevronDown, Settings2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { useRentalSettings } from "@/hooks/use-rental-settings";
import { getContractTotal } from "@/lib/vehicle-utils";
import { useTenant } from "@/contexts/TenantContext";
import { formatCurrency, getPerDayLabelLong, getPerWeekLabelLong, getPerMonthLabelLong, getUnlimitedLabel } from "@/lib/format-utils";
import type { DistanceUnit } from "@/lib/format-utils";
import { format } from "date-fns";
import { parseLocalDate } from "@/lib/date-utils";
import { startOfMonth, endOfMonth, parseISO } from "date-fns";
import { AcquisitionBadge } from "@/components/vehicles/acquisition-badge";
import { MOTTaxStatusChip } from "@/components/vehicles/mot-tax-status-chip";
import { WarrantyStatusChip } from "@/components/vehicles/warranty-status-chip";
import { ServicePlanChip } from "@/components/vehicles/service-plan-chip";
import { SpareKeyChip } from "@/components/vehicles/spare-key-chip";
import { MetricCard, MetricItem, MetricDivider } from "@/components/vehicles/metric-card";
import { VehicleStatusBadge, resolveVehicleStatus } from "@/components/vehicles/vehicle-status-badge";
import { VehiclePauseCard } from "@/components/vehicles/vehicle-pause-card";
import { EmptyState } from "@/components/shared/data-display/empty-state";
import { TruncatedCell } from "@/components/shared/data-display/truncated-cell";
import { useVehicleServices } from "@/hooks/use-vehicle-services";
import { useVehicleFiles } from "@/hooks/use-vehicle-files";
import { AddServiceRecordDialog } from "@/components/vehicles/add-service-record-dialog";
import { EditVehicleDialogEnhanced as EditVehicleDialog } from "@/components/vehicles/edit-vehicle-dialog-enhanced";
import { VehicleFileUpload } from "@/components/vehicles/vehicle-file-upload";
import { VehicleDisposalDialog } from "@/components/vehicles/vehicle-disposal-dialog";
import { VehicleUndoDisposalDialog } from "@/components/vehicles/vehicle-undo-disposal-dialog";
import { AddFineDialog } from "@/components/shared/dialogs/add-fine-dialog";
import { DateRangeFilter } from "@/components/vehicles/date-range-filter";
import { PLBreadcrumb } from "@/components/shared/data-display/pl-breadcrumb";
import { VehiclePhotoGallery } from "@/components/vehicles/vehicle-photo-gallery";
import { BlockedDatesManager } from "@/components/blocked-dates/blocked-dates-manager";
import { VehicleExtrasManager } from "@/components/vehicles/vehicle-extras-manager";
import { VehicleDynamicPricing } from "@/components/vehicles/vehicle-dynamic-pricing";
import { VehicleDailyPricingCalendar } from "@/components/vehicles/vehicle-daily-pricing-calendar";
import { TraxPriceSuggestion } from "@/components/trax/trax-price-suggestion";
import { TraxIcon } from "@/components/chat/TraxIcon";
import { VehicleOwnershipPanel } from "@/components/vehicles/vehicle-ownership-panel";
import { InshurEligibilityCard, useInshurEligibilityConfig } from "@/components/vehicles/inshur-eligibility-badge";
import { TeslaLogo } from "@/components/icons/tesla-logo";
import { useIsAreaHidden } from "@/lib/lean-context";
import { useV2 } from "@/lib/v2-context";
import { VehicleDetailV2 } from "@/components/vehicles-v2/vehicle-detail-v2";
import { Package, Loader2 as SpinnerIcon, Zap, CalendarRange, CalendarClock } from "lucide-react";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { useAuditLog } from "@/hooks/use-audit-log";
import { useManagerPermissions } from "@/hooks/use-manager-permissions";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { VehicleCompliancePanel } from "@/components/vehicles/vehicle-compliance-panel";
import { LastServiceCard } from "@/components/vehicles/last-service-card";
import { ServiceHistoryTable } from "@/components/vehicles/service-history-table";
import { HealthStatusChip } from "@/components/fleet-health/health-status-chip";
import { HealthReasonsList } from "@/components/fleet-health/health-reasons-list";
import { RecordOdometerDialog } from "@/components/fleet-health/record-odometer-dialog";
import { ScheduleMaintenanceDialog } from "@/components/fleet-health/schedule-maintenance-dialog";
import { ReportIssueDialog } from "@/components/fleet-health/report-issue-dialog";
import { MaintenanceRulesEditor } from "@/components/fleet-health/maintenance-rules-editor";
import { useVehicleHealth, useFleetHealthEnabled } from "@/hooks/use-fleet-health";
import { useMaintenanceJobs, useCompleteMaintenanceJob } from "@/hooks/use-maintenance-jobs";
import { confidenceLabel, JOB_PRIORITY_LABEL, JOB_STATUS_LABEL } from "@/types/fleet-health";
import type { MaintenanceJob, VehicleHealthStatus } from "@/types/fleet-health";
import { getDistanceUnitLong, getCurrencySymbol } from "@/lib/format-utils";
// Fleet Health stores every distance in miles; the operator sees their own unit.
// Anything read straight out of vehicles.current_mileage or vehicle_health_cache
// is therefore a miles value and must be converted before it is shown under a
// tenant-unit label — otherwise a km tenant reads 6,214 as "6,214 kilometres".
import { fromStoredMiles } from "@/lib/fleet-health-units";

interface Vehicle {
  id: string;
  reg: string;
  make: string;
  model: string;
  pickup_location_id?: string | null;
  year?: number;
  colour: string;
  fuel_type?: string;
  status: string;
  purchase_price: number;
  acquisition_date: string;
  acquisition_type: string;
  created_at: string;
  // Finance fields
  monthly_payment?: number;
  initial_payment?: number;
  term_months?: number;
  balloon?: number;
  finance_start_date?: string;
  // Rent fields
  daily_rent?: number;
  weekly_rent?: number;
  monthly_rent?: number;
  // Per-tier mileage allowance
  daily_mileage?: number | null;
  weekly_mileage?: number | null;
  monthly_mileage?: number | null;
  excess_mileage_rate?: number | null;
  // Unlimited mileage upgrade (paid add-on offered to customers)
  // Flat per-tier price — applied based on which tier the booking falls into.
  unlimited_mileage_available?: boolean | null;
  unlimited_mileage_price_daily?: number | null;
  unlimited_mileage_price_weekly?: number | null;
  unlimited_mileage_price_monthly?: number | null;
  // MOT & TAX fields
  mot_due_date?: string;
  tax_due_date?: string;
  // Warranty fields
  warranty_start_date?: string;
  warranty_end_date?: string;
  // Service fields
  last_service_date?: string;
  last_service_mileage?: number;
  // Cached odometer value. Written only by the handover flow and by
  // RecordOdometerDialog — a suspect (backwards) reading is stored but never
  // allowed to move this, so it can lag the newest row in vehicle_odometer_readings.
  current_mileage?: number | null;
  // Security fields
  has_ghost?: boolean;
  ghost_code?: string;
  has_tracker?: boolean;
  has_remote_immobiliser?: boolean;
  security_notes?: string;
  // Lockbox fields
  lockbox_code?: string | null;
  lockbox_instructions?: string | null;
  // Logbook field
  has_logbook?: boolean;
  // Service plan and spare key fields
  has_service_plan?: boolean;
  has_spare_key?: boolean;
  spare_key_holder?: string | null;
  spare_key_notes?: string | null;
  // Disposal fields
  is_disposed?: boolean;
  disposal_date?: string;
  sale_proceeds?: number;
  disposal_buyer?: string;
  disposal_notes?: string;
  // Photo field
  photo_url?: string;
  vehicle_photos?: any[];
  // Description field
  description?: string;
  // VIN field
  vin?: string;
  // US state the vehicle is garaged in — required on every INSHUR rental period
  garaging_state?: string | null;
  // Tesla Fleet API
  tesla_fleet_enabled?: boolean;
  tesla_fleet_vehicle_id?: string;
}

interface PLEntry {
  id: string;
  entry_date: string;
  side: string;
  category: string;
  amount: number;
  source_ref: string;
}

interface Rental {
  id: string;
  customer_id: string;
  start_date: string;
  end_date: string;
  monthly_amount: number;
  status: string;
  customers: {
    name: string;
  };
}

/**
 * Completing a job writes exactly one service_records row, which posts to P&L and
 * re-derives the vehicle's last-service fields. Cost and mileage are collected here
 * rather than defaulted, because a silent $0 / null-mileage record would both
 * understate the vehicle's running cost and leave the next interval without a
 * baseline to count from.
 *
 * Deliberately not React Hook Form + Zod: the schema would have to live in
 * client-schemas/ and this is a four-field confirmation, not a resource form.
 */
function CompleteJobDialog({
  job,
  currentMileage,
  currencySymbol,
  distanceUnit,
  onOpenChange,
  onConfirm,
  isSubmitting,
}: {
  job: MaintenanceJob | null;
  currentMileage: number | null;
  currencySymbol: string;
  distanceUnit: DistanceUnit;
  onOpenChange: (open: boolean) => void;
  onConfirm: (input: { serviceDate: string; mileage: number | null; cost: number; description: string | null }) => void;
  isSubmitting: boolean;
}) {
  const [serviceDate, setServiceDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [mileage, setMileage] = useState("");
  const [cost, setCost] = useState("");
  const [description, setDescription] = useState("");

  // Re-seed each time a different job is opened; the dialog instance is reused.
  useEffect(() => {
    if (!job) return;
    setServiceDate(new Date().toISOString().slice(0, 10));
    setMileage(currentMileage != null ? String(currentMileage) : "");
    setCost("");
    setDescription("");
  }, [job?.id]);

  return (
    <Dialog open={!!job} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[480px]">
        <DialogHeader>
          <DialogTitle>Complete job</DialogTitle>
          <DialogDescription>
            {job?.title} — this logs a service record against the vehicle and lifts the
            maintenance block, unless another block or open job is still holding it.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 py-2">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="job-complete-date" className="text-xs">Completed on</Label>
              <Input
                id="job-complete-date"
                type="date"
                value={serviceDate}
                onChange={(e) => setServiceDate(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="job-complete-mileage" className="text-xs">
                Odometer ({getDistanceUnitLong(distanceUnit)})
              </Label>
              <Input
                id="job-complete-mileage"
                type="number"
                min="0"
                placeholder="Not recorded"
                value={mileage}
                onChange={(e) => setMileage(e.target.value)}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="job-complete-cost" className="text-xs">Cost ({currencySymbol})</Label>
            <Input
              id="job-complete-cost"
              type="number"
              min="0"
              step="0.01"
              placeholder="0.00"
              value={cost}
              onChange={(e) => setCost(e.target.value)}
            />
            <p className="text-[11px] text-muted-foreground">
              Posted to this vehicle's P&amp;L as a Service cost. Leave blank if the work was free.
            </p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="job-complete-notes" className="text-xs">What was done</Label>
            <Textarea
              id="job-complete-notes"
              rows={3}
              placeholder="Parts replaced, garage, invoice reference…"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button
            disabled={isSubmitting || !serviceDate}
            onClick={() => {
              const parsedMileage = mileage.trim() === "" ? null : Number(mileage);
              const parsedCost = cost.trim() === "" ? 0 : Number(cost);
              onConfirm({
                serviceDate,
                mileage: parsedMileage != null && Number.isFinite(parsedMileage) ? parsedMileage : null,
                cost: Number.isFinite(parsedCost) ? parsedCost : 0,
                description: description.trim() || null,
              });
            }}
          >
            {isSubmitting ? "Saving…" : "Complete job"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Preserve each tenant's existing detail screen. The shared calendar is
 * available in its context tabs on V2, and an adjacent right rail on legacy. */
export default function VehicleDetailRoute() {
  const v2 = useV2("vehicles");
  const params = useParams();
  const id = params.id as string;
  return v2 ? <VehicleDetailV2 vehicleId={id} /> : <LegacyDetailTimeline kind="vehicle" id={id}><VehicleDetail /></LegacyDetailTimeline>;
}

function VehicleDetail() {
  const params = useParams();
  const id = params.id as string;
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const { logAction } = useAuditLog();
  const { tenant, tenantSlug } = useTenant();
  // Hidden from the lean canary only; every other tenant keeps the card.
  const teslaHidden = useIsAreaHidden('tesla');
  const queryClient = useQueryClient();
  const { settings: rentalSettings } = useRentalSettings();
  const { canEdit, canEditPrices } = useManagerPermissions();
  const inshurConfig = useInshurEligibilityConfig();
  // INSHUR Period Z, hidden from the lean canary and that tenant alone. The
  // hook, the eligibility cache and vehicles.garaging_state are untouched.
  const inshurHidden = useIsAreaHidden('inshur');
  // Hoisted rather than asked inline in the Ownership panel's JSX below:
  // `useIsAreaHidden` is a hook, so it cannot be called from inside a
  // conditional branch of the render tree.
  const ownersHidden = useIsAreaHidden('owners');
  const distanceUnit = (tenant?.distance_unit || 'miles') as DistanceUnit;
  const currencyCode = tenant?.currency_code || 'USD';
  const [showAddFineDialog, setShowAddFineDialog] = useState(false);
  const [showEditDialog, setShowEditDialog] = useState(false);
  const [showDisposeDialog, setShowDisposeDialog] = useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  // Guards the delete against double-submit while the request is in flight.
  const [isDeleting, setIsDeleting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Lockbox inline edit state
  const [lockboxCode, setLockboxCode] = useState('');
  const [lockboxEditing, setLockboxEditing] = useState(false);
  const [lockboxSaving, setLockboxSaving] = useState(false);
  const [mileageEditing, setMileageEditing] = useState(false);
  const [mileageSaving, setMileageSaving] = useState(false);
  const [mileageForm, setMileageForm] = useState({
    daily_mileage: '',
    weekly_mileage: '',
    monthly_mileage: '',
    excess_mileage_rate: '',
    unlimited_mileage_available: false,
    unlimited_mileage_price_daily: '',
    unlimited_mileage_price_weekly: '',
    unlimited_mileage_price_monthly: '',
  });

  // Tesla Fleet API state
  const [teslaChecking, setTeslaChecking] = useState(false);

  // Fleet Health dialogs
  const [showOdometerDialog, setShowOdometerDialog] = useState(false);
  const [showScheduleDialog, setShowScheduleDialog] = useState(false);
  const [showIssueDialog, setShowIssueDialog] = useState(false);
  const [completingJob, setCompletingJob] = useState<MaintenanceJob | null>(null);
  const [showRules, setShowRules] = useState(false);

  // Get date filtering from URL params
  const monthParam = searchParams.get('month');
  const selectedMonth = monthParam;
  const fromMonthlyDrilldown = searchParams.get('from') === 'monthly';

  // Parse month parameter if present (format: YYYY-MM)
  const dateFilter = useMemo(() => {
    if (monthParam) {
      const monthDate = parseISO(`${monthParam}-01`);
      return {
        startDate: startOfMonth(monthDate),
        endDate: endOfMonth(monthDate)
      };
    }
    return null;
  }, [monthParam]);

  // Service management hook
  const {
    serviceRecords,
    isLoading: isLoadingServices,
    addService,
    editService,
    deleteService,
    isAdding: isAddingService,
    isEditing: isEditingService,
    isDeleting: isDeletingService,
  } = useVehicleServices(id!);

  // Fleet Health
  const fleetHealthEnabled = useFleetHealthEnabled();
  const { data: health, isLoading: isLoadingHealth } = useVehicleHealth(id);
  const { data: openJobs = [], isLoading: isLoadingJobs } = useMaintenanceJobs({
    vehicleId: id,
    status: "open",
  });
  const completeJob = useCompleteMaintenanceJob();

  // Files management hook
  const {
    files,
    isLoading: isLoadingFiles,
    uploadFile,
    deleteFile,
    downloadFile,
    isUploading: isUploadingFile,
    isDeleting: isDeletingFile,
  } = useVehicleFiles(id!);

  // Fetch vehicle details
  const { data: vehicle, isPending: vehicleLoading } = useQuery({
    queryKey: ["vehicle", id, tenant?.id],
    queryFn: async () => {
      if (!id) throw new Error("Vehicle ID required");
      const { data, error } = await supabase
        .from("vehicles")
        .select(`
          *,
          vehicle_photos(id, photo_url, display_order)
        `)
        .eq("id", id)
        // The car must belong to the company signed in. By id alone, any
        // portal user who had another company's car link could open it.
        .eq("tenant_id", tenant!.id)
        .maybeSingle();

      if (error) throw error;

      // Debug logging
      console.log('Vehicle data from database:', data);
      console.log('Finance fields:', {
        acquisition_type: data?.acquisition_type,
        initial_payment: data?.initial_payment,
        monthly_payment: data?.monthly_payment,
        term_months: data?.term_months,
        balloon: data?.balloon
      });

      return data as unknown as Vehicle;
    },
    enabled: !!id && !!tenant?.id,
  });

  // Sync lockbox code from vehicle data
  useEffect(() => {
    if (vehicle) setLockboxCode(vehicle.lockbox_code || '');
  }, [vehicle?.lockbox_code]);

  const generateLockboxCode = () => {
    const length = rentalSettings?.lockbox_code_length || 4;
    const max = Math.pow(10, length);
    const code = Math.floor(Math.random() * max).toString().padStart(length, '0');
    setLockboxCode(code);
    setLockboxEditing(true);
  };

  const saveLockboxCode = async () => {
    if (!vehicle) return;
    setLockboxSaving(true);
    try {
      const { error } = await supabase
        .from('vehicles')
        .update({ lockbox_code: lockboxCode || null })
        .eq('id', vehicle.id);
      if (error) throw error;
      queryClient.invalidateQueries({ queryKey: ['vehicle', id] });
      setLockboxEditing(false);
      toast({ title: 'Lockbox code saved' });
    } catch {
      toast({ title: 'Failed to save lockbox code', variant: 'destructive' });
    } finally {
      setLockboxSaving(false);
    }
  };

  // Fetch P&L entries with optional date filtering
  const { data: plEntries } = useQuery({
    queryKey: ["plEntries", id, dateFilter?.startDate, dateFilter?.endDate],
    queryFn: async () => {
      if (!id) return [];

      let query = supabase
        .from("pnl_entries")
        .select("*")
        .eq("vehicle_id", id);

      // Apply date filtering if present
      if (dateFilter?.startDate) {
        query = query.gte("entry_date", dateFilter.startDate.toISOString().split('T')[0]);
      }
      if (dateFilter?.endDate) {
        query = query.lte("entry_date", dateFilter.endDate.toISOString().split('T')[0]);
      }

      const { data, error } = await query.order("entry_date", { ascending: false });

      if (error) throw error;
      return data as PLEntry[];
    },
    enabled: !!id,
  });

  // Fetch rentals
  const { data: rentals } = useQuery({
    queryKey: ["vehicle-rentals", id],
    queryFn: async () => {
      if (!id) return [];
      const { data, error } = await supabase
        .from("rentals")
        .select(`
          *,
          customers!rentals_customer_id_fkey(name)
        `)
        .eq("vehicle_id", id)
        .order("created_at", { ascending: false });

      if (error) throw error;
      return data as Rental[];
    },
    enabled: !!id,
  });

  // Active rentals holding this vehicle "Rented" — powers the recovery banner so
  // an operator can find & close a forgotten rental that's silently locking the car.
  const activeRentals = (rentals ?? []).filter((r: any) => r.status === 'Active');
  const todayStr = new Date().toISOString().slice(0, 10);

  // Pending rentals whose dates still touch today or the future. These are the
  // ones that hold the car while NOBODY is driving it: Pending is the
  // pre-key-handover state, so the car is on the forecourt but its dates are
  // claimed and check_rental_overlap will refuse a clashing booking.
  //
  // The banner above only fires on ACTIVE rentals, so a car held solely by a
  // Pending booking showed "Rented" with no explanation anywhere on the page --
  // which is exactly the report: "there is no booking on this car". There was a
  // booking; nothing surfaced it.
  //
  // Deliberately NOT auto-released. 31 of 32 live Pending rentals are
  // source='portal', i.e. staff-created real bookings (the single customer-origin
  // one carries a payment), so a sweep that freed them would double-book real
  // customers. The operator decides; this only makes the claim visible.
  const pendingHolds = (rentals ?? []).filter(
    (r: any) => r.status === 'Pending' && (!r.end_date || r.end_date >= todayStr)
  );

  // Fetch fines
  const { data: fines } = useQuery({
    queryKey: ["vehicle-fines", id],
    queryFn: async () => {
      if (!id) return [];
      const { data, error } = await supabase
        .from("fines")
        .select(`
          *,
          customers!fines_customer_id_fkey(name)
        `)
        .eq("vehicle_id", id)
        .order("issue_date", { ascending: false });

      if (error) throw error;
      return data;
    },
    enabled: !!id,
  });

  // Calculate P&L summary
  const plSummary = plEntries?.reduce(
    (acc, entry) => {
      const amount = Number(entry.amount);
      if (entry.side === 'Revenue') {
        acc.totalRevenue += amount;
        if (entry.category === 'Rental') acc.revenue_rental += amount;
        if (entry.category === 'Initial Fees') acc.revenue_initial_fees += amount;
        if (entry.category === 'Disposal') acc.revenue_disposal += amount;
        if (entry.category === 'Other') acc.revenue_other += amount;
      } else if (entry.side === 'Cost') {
        acc.totalCosts += amount;
        if (entry.category === 'Acquisition') acc.cost_acquisition += amount;
        if (entry.category === 'Service') acc.cost_service += amount;
        if (entry.category === 'Fines') acc.cost_fines += amount;
        if (entry.category === 'Plates') acc.cost_plates += amount;
        if (entry.category === 'Disposal') acc.cost_disposal += amount;
        if (entry.category === 'Other') acc.cost_other += amount;
      }
      return acc;
    },
    {
      totalRevenue: 0,
      revenue_rental: 0,
      revenue_initial_fees: 0,
      revenue_disposal: 0,
      revenue_other: 0,
      totalCosts: 0,
      cost_acquisition: 0,
      cost_service: 0,
      cost_plates: 0,
      cost_fines: 0,
      cost_disposal: 0,
      cost_other: 0,
    }
  ) || {
    totalRevenue: 0,
    revenue_rental: 0,
    revenue_initial_fees: 0,
    revenue_disposal: 0,
    revenue_other: 0,
    totalCosts: 0,
    cost_acquisition: 0,
    cost_service: 0,
    cost_plates: 0,
    cost_fines: 0,
    cost_disposal: 0,
    cost_other: 0,
  };

  const netProfit = plSummary.totalRevenue - plSummary.totalCosts;

  // `unknown` is a first-class status, not a fallback for "fine". A vehicle with no
  // cache row has never been evaluated, and must read that way rather than as OK.
  const healthStatus: VehicleHealthStatus = (health?.status as VehicleHealthStatus) ?? "unknown";
  const healthReasons = health?.reasons ?? [];
  const hasOdometer = vehicle?.current_mileage != null;
  const hasProjection =
    health?.next_due_date != null || health?.next_due_miles != null || health?.daily_burn != null;

  // Context-aware back navigation
  const getBackLink = () => {
    if (selectedMonth && fromMonthlyDrilldown) {
      return `/pl-dashboard/monthly/${selectedMonth}`;
    }
    if (selectedMonth) {
      return `/pl-dashboard/monthly/${selectedMonth}`;
    }
    return '/vehicles';
  };

  const getBackLabel = () => {
    if (selectedMonth && fromMonthlyDrilldown) {
      return `Back to ${format(parseLocalDate(selectedMonth + '-01'), 'MMMM yyyy')}`;
    }
    if (selectedMonth) {
      return `Back to ${format(parseLocalDate(selectedMonth + '-01'), 'MMMM yyyy')}`;
    }
    return 'Back to Vehicles';
  };

  // Breadcrumb items
  const getBreadcrumbItems = () => {
    const items = [];

    if (selectedMonth) {
      items.push(
        { label: "Global P&L Dashboard", href: "/pl-dashboard" },
        { label: format(parseLocalDate(selectedMonth + '-01'), 'MMMM yyyy'), href: `/pl-dashboard/monthly/${selectedMonth}` }
      );
    }

    items.push({
      label: `${vehicle?.reg} (${vehicle?.make} ${vehicle?.model})`,
      current: true
    });

    return items;
  };

  if (vehicleLoading) {
    return <div>Loading vehicle details...</div>;
  }

  if (!vehicle) {
    return <div>Vehicle not found</div>;
  }

  return (
    <div className="container mx-auto p-4 sm:p-6 space-y-6">
      {selectedMonth && <PLBreadcrumb items={getBreadcrumbItems()} />}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center space-x-4">
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="icon" onClick={() => router.push(getBackLink())}>
                  <ChevronLeft className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                <p>{getBackLabel()}</p>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold">{vehicle.reg}</h1>
            <p className="text-muted-foreground">
              {vehicle.make} {vehicle.model} • {vehicle.colour}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {/* Lockbox code */}
          {rentalSettings?.lockbox_enabled && (
            <div className="relative">
              <div className={`flex items-center h-10 rounded-xl overflow-hidden shadow-sm transition-opacity ${lockboxCode ? '' : 'opacity-40'}`} title={lockboxCode ? `Lockbox Code: ${lockboxCode}` : 'Lockbox Code — not set'}>
                <div className={`flex items-center gap-2.5 px-3.5 h-full bg-amber-500/15 border border-amber-500/30 ${canEdit('vehicles') ? 'rounded-l-xl' : 'rounded-xl'}`}>
                  {lockboxEditing && canEdit('vehicles') ? (
                    <input
                      value={lockboxCode}
                      onChange={(e) => {
                        const val = rentalSettings.lockbox_code_length
                          ? e.target.value.replace(/[^0-9]/g, '').slice(0, rentalSettings.lockbox_code_length)
                          : e.target.value;
                        setLockboxCode(val);
                      }}
                      className="w-20 bg-transparent font-mono tracking-[0.3em] text-sm font-bold text-amber-400 text-center outline-none placeholder:text-amber-500/30"
                      maxLength={rentalSettings.lockbox_code_length || undefined}
                      placeholder="----"
                      autoFocus
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') saveLockboxCode();
                        if (e.key === 'Escape') { setLockboxCode(vehicle.lockbox_code || ''); setLockboxEditing(false); }
                      }}
                    />
                  ) : (
                    <span
                      className="font-mono tracking-[0.3em] text-sm font-bold text-amber-400 cursor-pointer min-w-[3.5rem] text-center"
                      onClick={() => {
                        if (lockboxCode) {
                          navigator.clipboard.writeText(lockboxCode);
                          toast({ title: "Copied", description: "Lockbox code copied to clipboard" });
                        }
                      }}
                      title={lockboxCode ? "Click to copy" : undefined}
                    >
                      {lockboxCode || '----'}
                    </span>
                  )}
                </div>
                {canEdit('vehicles') && (
                  <>
                    {lockboxEditing ? (
                      <button
                        onClick={saveLockboxCode}
                        disabled={lockboxSaving}
                        className="flex items-center justify-center h-full w-10 bg-emerald-500/15 border-y border-emerald-500/30 hover:bg-emerald-500/25 transition-colors"
                        title="Save"
                      >
                        <Check className="h-4 w-4 text-emerald-400" />
                      </button>
                    ) : (
                      <button
                        onClick={() => setLockboxEditing(true)}
                        className="flex items-center justify-center h-full w-10 border-y border-border hover:bg-muted/60 transition-colors"
                        title="Edit code"
                      >
                        <Pencil className="h-3.5 w-3.5 text-muted-foreground" />
                      </button>
                    )}
                    <button
                      onClick={generateLockboxCode}
                      className="flex items-center justify-center h-full w-10 border border-border rounded-r-xl hover:bg-muted/60 transition-colors"
                      title="Generate new code"
                    >
                      <RefreshCw className="h-3.5 w-3.5 text-muted-foreground" />
                    </button>
                  </>
                )}
              </div>
              <span className="absolute -bottom-5 left-0 text-[10px] font-medium px-1 whitespace-nowrap text-white/70">
                {lockboxCode ? 'Lockbox enabled' : 'No lockbox code'}
              </span>
            </div>
          )}
          {canEdit('vehicles') && (
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="outline"
                    size="icon"
                    onClick={() => setShowEditDialog(true)}
                  >
                    <Pencil className="h-4 w-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>
                  <p>Edit Vehicle</p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          )}

          {!vehicle.is_disposed && (
            <>
              {canEdit('vehicles') && (
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant="outline"
                        size="icon"
                        onClick={() => setShowDisposeDialog(true)}
                      >
                        <Ban className="h-4 w-4" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>
                      <p>Dispose Vehicle</p>
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              )}

              {canEdit('vehicles') && (
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      {/* The span carries the hover: a disabled button gets none, so the reason would never show. */}
                      <span tabIndex={0}>
                        <Button
                          variant="outline"
                          size="icon"
                          onClick={() => setShowDeleteDialog(true)}
                          disabled={(rentals?.length ?? 0) > 0}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </span>
                    </TooltipTrigger>
                    <TooltipContent>
                      <p>{(rentals?.length ?? 0) > 0 ? "Can't delete: this car has bookings. Retire it instead." : 'Delete Vehicle'}</p>
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              )}
            </>
          )}
        </div>
      </div>

      {/* Main Content */}
      <div className="mt-6">
          {/* Vehicle Photo Gallery Section */}
          <div className="mb-6">
            <VehiclePhotoGallery
              vehicleId={vehicle.id}
              vehicleReg={vehicle.reg}
              fallbackPhotoUrl={vehicle.photo_url}
            />
          </div>

          {/* Fleet Health Section — placed above the commercial blocks because
              "what does this car need?" is the first question asked on this page.
              Gated on the tenant flag (defaults off) so tenants who never enabled
              the feature do not see an Unknown chip on every vehicle. */}
          {fleetHealthEnabled && (
          <div className="mb-6">
            <Card className="shadow-card rounded-lg">
              <CardHeader className="pb-3">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <CardTitle className="text-lg font-semibold flex items-center gap-2">
                      <Activity className="h-5 w-5" />
                      Fleet Health
                      {!isLoadingHealth && <HealthStatusChip status={healthStatus} />}
                    </CardTitle>
                    <CardDescription>
                      An operational record of what this vehicle needs. It is not a roadworthiness certification.
                    </CardDescription>
                  </div>
                  {canEdit('vehicles') && (
                    <div className="flex flex-wrap items-center gap-2">
                      <Button variant="outline" size="sm" onClick={() => setShowScheduleDialog(true)}>
                        <CalendarRange className="h-4 w-4 mr-2" />
                        Schedule maintenance
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => setShowIssueDialog(true)}>
                        <AlertTriangle className="h-4 w-4 mr-2" />
                        Report an issue
                      </Button>
                    </div>
                  )}
                </div>
              </CardHeader>
              <CardContent className="space-y-5">
                {isLoadingHealth ? (
                  <div className="space-y-2">
                    <Skeleton className="h-16 w-full" />
                    <Skeleton className="h-4 w-2/3" />
                    <Skeleton className="h-4 w-1/2" />
                  </div>
                ) : (
                  <>
                    {/* Odometer. This button is the only place in the product where a
                        human can enter or correct a reading, so it is deliberately the
                        loudest control on the card and the empty state is not quiet. */}
                    <div
                      className={`flex flex-col gap-3 rounded-lg border p-4 sm:flex-row sm:items-center sm:justify-between ${
                        hasOdometer
                          ? 'border-[#f1f5f9] dark:border-gray-800'
                          : 'border-amber-300 bg-amber-50 dark:border-amber-500/40 dark:bg-amber-500/10'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <Gauge className={`mt-0.5 h-5 w-5 shrink-0 ${hasOdometer ? 'text-[#6366f1]' : 'text-amber-600'}`} />
                        <div>
                          <p className="text-xs text-muted-foreground">Current mileage</p>
                          {hasOdometer ? (
                            <p className="text-2xl font-semibold tabular-nums text-[#080812] dark:text-gray-100">
                              {fromStoredMiles(vehicle.current_mileage, distanceUnit)!.toLocaleString()}{' '}
                              <span className="text-sm font-normal text-muted-foreground">
                                {getDistanceUnitLong(distanceUnit)}
                              </span>
                            </p>
                          ) : (
                            <>
                              <p className="text-base font-medium text-amber-800 dark:text-amber-300">
                                No reading on record
                              </p>
                              <p className="text-xs text-amber-700 dark:text-amber-400">
                                Mileage-based schedules cannot be checked for this vehicle until one is recorded.
                              </p>
                            </>
                          )}
                        </div>
                      </div>
                      {canEdit('vehicles') && (
                        <Button size="sm" className="shrink-0" onClick={() => setShowOdometerDialog(true)}>
                          <Plus className="h-4 w-4 mr-2" />
                          Record reading
                        </Button>
                      )}
                    </div>
                    {canEdit('vehicles') && (
                      <p className="-mt-3 text-xs text-muted-foreground">
                        Recording a reading here is the only way to enter or correct this vehicle's
                        odometer outside of key handover.
                      </p>
                    )}

                    {/* Why the vehicle is in the status above. */}
                    {healthReasons.length > 0 ? (
                      <HealthReasonsList reasons={healthReasons} />
                    ) : (
                      <div className="rounded-lg border border-[#f1f5f9] dark:border-gray-800 p-4">
                        <p className="text-sm font-medium text-[#080812] dark:text-gray-100">
                          Nothing evaluated yet
                        </p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {hasOdometer
                            ? "No maintenance schedule, inspection date or registration date is set for this vehicle, so there is nothing to check it against."
                            : "Record an odometer reading, and set the inspection and registration dates under Edit Vehicle, to give Fleet Health something to check."}
                        </p>
                      </div>
                    )}

                    {hasProjection && (
                      <div className="rounded-lg border border-[#f1f5f9] dark:border-gray-800 p-4">
                        <div className="flex flex-wrap items-baseline gap-x-10 gap-y-3">
                          <div>
                            <p className="text-xs text-muted-foreground">Next due</p>
                            <p className="text-sm font-medium text-[#080812] dark:text-gray-100">
                              {health?.next_due_date
                                ? format(parseLocalDate(health.next_due_date), "MM/dd/yyyy")
                                : '—'}
                            </p>
                          </div>
                          <div>
                            <p className="text-xs text-muted-foreground">Next due at</p>
                            <p className="text-sm font-medium tabular-nums text-[#080812] dark:text-gray-100">
                              {health?.next_due_miles != null
                                ? `${fromStoredMiles(Number(health.next_due_miles), distanceUnit)!.toLocaleString()} ${getDistanceUnitLong(distanceUnit)}`
                                : '—'}
                            </p>
                          </div>
                          {health?.daily_burn != null && (
                            <div>
                              <p className="text-xs text-muted-foreground">Average use</p>
                              <p className="text-sm font-medium tabular-nums text-[#080812] dark:text-gray-100">
                                {Math.round(fromStoredMiles(Number(health.daily_burn), distanceUnit)!).toLocaleString()}{' '}
                                {distanceUnit === 'miles' ? 'miles' : 'km'}/day
                              </p>
                            </div>
                          )}
                        </div>
                        {/* A projection is only as good as the data behind it — an estimate
                            from the platform median is a far weaker claim than one built from
                            this vehicle's own readings, and must say so next to the number. */}
                        <p className="mt-3 text-xs text-muted-foreground">
                          {confidenceLabel(health?.confidence)}
                        </p>
                      </div>
                    )}

                    {/* Open jobs */}
                    <div>
                      <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-muted-foreground">
                        <Wrench className="h-4 w-4" />
                        Open jobs {openJobs.length > 0 && `(${openJobs.length})`}
                      </h3>
                      <div className="overflow-x-auto rounded-md border border-[#f1f5f9] dark:border-gray-800">
                        <Table className="min-w-[640px]">
                          <TableHeader>
                            <TableRow className="bg-[#eef2ff] dark:bg-muted hover:bg-[#eef2ff] dark:hover:bg-muted">
                              <TableHead>Job</TableHead>
                              <TableHead>Category</TableHead>
                              <TableHead>Priority</TableHead>
                              <TableHead>Status</TableHead>
                              <TableHead>Scheduled</TableHead>
                              <TableHead className="w-[120px] text-right">Action</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {isLoadingJobs ? (
                              Array.from({ length: 2 }).map((_, i) => (
                                <TableRow key={i}>
                                  <TableCell colSpan={6}><Skeleton className="h-8 w-full" /></TableCell>
                                </TableRow>
                              ))
                            ) : openJobs.length === 0 ? (
                              <TableRow>
                                <TableCell colSpan={6} className="py-10 text-center text-muted-foreground">
                                  No open jobs for this vehicle.
                                </TableCell>
                              </TableRow>
                            ) : (
                              openJobs.map((job) => (
                                <TableRow key={job.id} className="hover:bg-muted/50">
                                  <TableCell className="font-medium">
                                    {job.title}
                                    {job.vendor_name && (
                                      <span className="block text-xs font-normal text-muted-foreground">
                                        {job.vendor_name}
                                      </span>
                                    )}
                                  </TableCell>
                                  <TableCell className="text-muted-foreground">{job.category || '—'}</TableCell>
                                  <TableCell>
                                    <span
                                      className={
                                        job.priority === 'critical'
                                          ? 'text-[#dc2626] font-medium'
                                          : job.priority === 'high'
                                            ? 'text-[#d97706] font-medium'
                                            : 'text-[#404040] dark:text-gray-300'
                                      }
                                    >
                                      {JOB_PRIORITY_LABEL[job.priority] ?? job.priority}
                                    </span>
                                  </TableCell>
                                  <TableCell className="text-[#404040] dark:text-gray-300">
                                    {JOB_STATUS_LABEL[job.status] ?? job.status}
                                  </TableCell>
                                  <TableCell className="whitespace-nowrap text-muted-foreground">
                                    {job.scheduled_start
                                      ? `${format(parseLocalDate(job.scheduled_start), "MM/dd/yyyy")}${
                                          job.scheduled_end
                                            ? ` → ${format(parseLocalDate(job.scheduled_end), "MM/dd/yyyy")}`
                                            : ''
                                        }`
                                      : 'Not scheduled'}
                                  </TableCell>
                                  <TableCell className="text-right">
                                    {canEdit('vehicles') && (
                                      <Button
                                        variant="outline"
                                        size="sm"
                                        onClick={() => setCompletingJob(job)}
                                      >
                                        <Check className="h-3.5 w-3.5 mr-1.5" />
                                        Complete
                                      </Button>
                                    )}
                                  </TableCell>
                                </TableRow>
                              ))
                            )}
                          </TableBody>
                        </Table>
                      </div>
                    </div>

                    {/* Schedules are opt-in and must not dominate: with none configured
                        Fleet Health still reports compliance dates and service age. */}
                    <Collapsible open={showRules} onOpenChange={setShowRules}>
                      <div className="border-t border-[#f1f5f9] dark:border-gray-800 pt-4">
                        <CollapsibleTrigger asChild>
                          <Button variant="ghost" size="sm" className="h-8 px-2 text-xs text-muted-foreground">
                            <Settings2 className="mr-1.5 h-3.5 w-3.5" />
                            Maintenance schedules
                            <ChevronDown
                              className={`ml-1.5 h-3.5 w-3.5 transition-transform ${showRules ? 'rotate-180' : ''}`}
                            />
                          </Button>
                        </CollapsibleTrigger>
                        <CollapsibleContent className="pt-4">
                          <MaintenanceRulesEditor vehicleId={vehicle.id} />
                        </CollapsibleContent>
                      </div>
                    </Collapsible>
                  </>
                )}
              </CardContent>
            </Card>
          </div>
          )}

          {/* Tesla Fleet API Section */}
          {tenant?.integration_tesla_fleet && !teslaHidden && (
            <div className="mb-6">
              <Card className="shadow-card rounded-lg border-red-200/50 dark:border-red-900/30">
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <CardTitle className="text-lg font-semibold flex items-center gap-2">
                        <div className="p-1.5 rounded-lg bg-red-500/10">
                          <TeslaLogo size={18} className="text-red-500" />
                        </div>
                        Tesla Fleet API
                      </CardTitle>
                      <CardDescription>Supercharger usage tracking for this vehicle</CardDescription>
                    </div>
                    {vehicle?.tesla_fleet_enabled ? (
                      <Badge className="bg-green-600 hover:bg-green-700 gap-1">
                        <Zap className="h-3 w-3" />
                        Enabled
                      </Badge>
                    ) : null}
                  </div>
                </CardHeader>
                <CardContent>
                  {vehicle?.tesla_fleet_enabled ? (
                    <div className="flex items-center gap-3 p-3 rounded-lg bg-green-50 dark:bg-green-950/20 border border-green-200 dark:border-green-900/30">
                      <TeslaLogo size={24} className="text-green-600 dark:text-green-400" />
                      <div>
                        <p className="text-sm font-medium text-green-800 dark:text-green-300">Supercharger Tracking Active</p>
                        <p className="text-xs text-green-600 dark:text-green-400">
                          Charging sessions will automatically appear on rental payment breakdowns
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {!vehicle?.vin ? (
                        <div className="flex items-center gap-3 p-3 rounded-lg bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/30">
                          <TeslaLogo size={20} className="text-amber-600" />
                          <p className="text-sm text-amber-800 dark:text-amber-300">
                            This vehicle needs a VIN number before checking Tesla Fleet API compatibility. Edit the vehicle to add a VIN.
                          </p>
                        </div>
                      ) : (
                        <>
                          {vehicle?.fuel_type === 'Electric' && (
                            <div className="flex items-center gap-2 p-2 rounded-lg bg-blue-50 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-900/30">
                              <Zap className="h-4 w-4 text-blue-500" />
                              <p className="text-xs text-blue-700 dark:text-blue-300">
                                This electric vehicle may be compatible with Tesla Fleet API
                              </p>
                            </div>
                          )}
                          <Button
                            variant="outline"
                            className="gap-2"
                            disabled={teslaChecking}
                            onClick={async () => {
                              setTeslaChecking(true);
                              try {
                                const { data, error } = await supabase.functions.invoke('tesla-fleet-api', {
                                  body: {
                                    action: 'check_vehicle',
                                    tenantId: tenant?.id,
                                    vehicleId: id,
                                    vin: vehicle.vin,
                                  },
                                });
                                if (error) throw error;
                                if (data?.compatible) {
                                  toast({ title: 'Tesla Fleet Compatible', description: data.message });
                                  queryClient.invalidateQueries({ queryKey: ['vehicle', id] });
                                } else {
                                  toast({ title: 'Not Compatible', description: data?.message || 'This vehicle is not available in your Tesla account', variant: 'destructive' });
                                }
                              } catch (err: any) {
                                toast({ title: 'Check Failed', description: err.message || 'Failed to check compatibility', variant: 'destructive' });
                              } finally {
                                setTeslaChecking(false);
                              }
                            }}
                          >
                            {teslaChecking ? (
                              <SpinnerIcon className="h-4 w-4 animate-spin" />
                            ) : (
                              <TeslaLogo size={16} className="text-red-500" />
                            )}
                            {teslaChecking ? 'Checking...' : 'Check Tesla Fleet Compatibility'}
                          </Button>
                        </>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          )}

          {/* INSHUR Period Z Section */}
          {inshurConfig.enabled && !inshurHidden && (
            <div className="mt-6">
              <InshurEligibilityCard
                vehicleId={vehicle.id}
                vehicleReg={vehicle.reg}
                vin={vehicle.vin}
                garagingState={vehicle.garaging_state}
                canEdit={canEdit('vehicles')}
                onGaragingStateSaved={() => queryClient.invalidateQueries({ queryKey: ['vehicle', id] })}
              />
            </div>
          )}

          {/* Ownership Section. Also behind no feature flag today, so every
              tenant sees the owner/commission editor on every vehicle. Gated for
              the canary only; the panel, its hook and vehicles.owner_id are
              untouched -- jangramrentals has 12 vehicles assigned and GMT 9. */}
          {!ownersHidden && (
            <div className="mt-6">
              <VehicleOwnershipPanel vehicleId={vehicle.id} />
            </div>
          )}

          {/* Vehicle Pricing — Trax suggestions vs the network */}
          <div className="mt-6">
            <Card className="shadow-card rounded-lg">
              <CardHeader className="pb-3">
                <CardTitle className="text-lg font-semibold flex items-center gap-2">
                  <TraxIcon size={20} />
                  Vehicle Pricing
                </CardTitle>
                <CardDescription>
                  Trax compares your rates against similar vehicles across the Drive247 network.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {([
                    ["daily", "Daily", "daily_rent"],
                    ["weekly", "Weekly", "weekly_rent"],
                    ["monthly", "Monthly", "monthly_rent"],
                  ] as const).map(([tier, label, col]) => (
                    <div
                      key={tier}
                      className="flex flex-col gap-1.5 border-b border-[#f1f5f9] dark:border-gray-800 pb-3 last:border-0 last:pb-0"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-medium text-[#080812] dark:text-gray-100">
                          {label}
                        </span>
                        <span className="text-sm tabular-nums text-[#404040] dark:text-gray-300">
                          {vehicle[col] != null ? `$${vehicle[col]}` : "—"}
                        </span>
                      </div>
                      <TraxPriceSuggestion
                        vehicleId={vehicle.id}
                        tier={tier}
                        currentPrice={vehicle[col] ?? undefined}
                        showEmpty
                        onImplement={async (price) => {
                          await supabase
                            .from("vehicles")
                            .update({ [col]: price })
                            .eq("id", vehicle.id);
                          queryClient.invalidateQueries({ queryKey: ["vehicle", id] });
                          queryClient.invalidateQueries({ queryKey: ["trax-price"] });
                          toast({
                            title: "Price updated",
                            description: `${label} rate set to $${price}.`,
                          });
                        }}
                      />
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Vehicle Details Section */}
          <div className="mt-6">
            <Card className="shadow-card rounded-lg">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-lg font-semibold flex items-center gap-2">
                    <Car className="h-5 w-5" />
                    Vehicle Details
                  </CardTitle>
                  <VehicleStatusBadge
                    status={resolveVehicleStatus({
                      ...vehicle,
                      // `rentals` undefined = still loading. Passing undefined rather
                      // than false keeps today's label until the answer is known, so
                      // the badge cannot flicker Rented -> Reserved -> Rented.
                      has_active_rental: rentals ? activeRentals.length > 0 : undefined,
                    })}
                    showTooltip
                  />
                </div>
                <CardDescription>Basic vehicle information and specifications</CardDescription>
              </CardHeader>
              <CardContent>
                {/* Recovery lever: a vehicle only shows "Rented" because of an OPEN rental.
                    Surface it (and flag overdue ones) so the operator can close it and free
                    the car — instead of hunting for why the site says it's unavailable. */}
                {vehicle.status === 'Rented' && activeRentals.length > 0 && (
                  <div className="mb-5 rounded-lg border border-amber-300 bg-amber-50 p-3 dark:border-amber-500/40 dark:bg-amber-500/10">
                    <div className="flex items-start gap-2">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                      <div className="text-sm">
                        <p className="font-medium text-amber-800 dark:text-amber-300">
                          This vehicle shows as <strong>Rented</strong> because of the open rental{activeRentals.length > 1 ? 's' : ''} below.
                          Close {activeRentals.length > 1 ? 'them' : 'it'} (on the rental page) to make the car available for booking again.
                        </p>
                        <ul className="mt-2 space-y-1">
                          {activeRentals.map((r: any) => {
                            const overdue = r.end_date && r.end_date < todayStr;
                            return (
                              <li key={r.id} className="flex flex-wrap items-center gap-2 text-amber-800 dark:text-amber-200">
                                <button
                                  type="button"
                                  onClick={() => router.push(`/rentals/${r.id}`)}
                                  className="font-medium underline underline-offset-2 hover:text-amber-900 dark:hover:text-amber-100"
                                >
                                  {r.customers?.name || 'Rental'} · {r.start_date} → {r.end_date}
                                </button>
                                {overdue && (
                                  <span className="rounded bg-red-100 px-1.5 py-0.5 text-[11px] font-semibold text-red-700 dark:bg-red-500/20 dark:text-red-300">
                                    Overdue — likely returned, needs closing
                                  </span>
                                )}
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    </div>
                  </div>
                )}
                {pendingHolds.length > 0 && (
                  <div className="mb-5 rounded-lg border border-indigo-300 bg-indigo-50 p-3 dark:border-indigo-500/40 dark:bg-indigo-500/10">
                    <div className="flex items-start gap-2">
                      <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
                      <div className="text-sm">
                        <p className="font-medium text-indigo-800 dark:text-indigo-300">
                          {pendingHolds.length > 1
                            ? `${pendingHolds.length} bookings hold this vehicle but have not been collected yet.`
                            : 'A booking holds this vehicle but has not been collected yet.'}{' '}
                          Nobody is driving it — but {pendingHolds.length > 1 ? 'these dates are' : 'those dates are'} claimed,
                          so a clashing booking will be refused.
                        </p>
                        <ul className="mt-2 space-y-1">
                          {pendingHolds.map((r: any) => (
                            <li key={r.id} className="flex flex-wrap items-center gap-2 text-indigo-800 dark:text-indigo-200">
                              <button
                                type="button"
                                onClick={() => router.push(`/rentals/${r.id}`)}
                                className="font-medium underline underline-offset-2 hover:text-indigo-900 dark:hover:text-indigo-100"
                              >
                                {r.rental_number || r.customers?.name || 'Booking'} · {r.start_date} → {r.end_date || 'open-ended'}
                              </button>
                            </li>
                          ))}
                        </ul>
                        <p className="mt-2 text-xs text-indigo-700 dark:text-indigo-300">
                          Open one to change its dates, or cancel it if it is not a real booking.
                        </p>
                      </div>
                    </div>
                  </div>
                )}
                <div className="space-y-6">
            {/* Basic Information */}
            <div>
              <h3 className="text-sm font-semibold text-muted-foreground mb-3 flex items-center gap-2">
                <Car className="h-4 w-4" />
                Basic Information
              </h3>
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-8 gap-y-3">
                <MetricItem label="Registration" value={vehicle.reg} />
                <MetricItem label="VIN" value={vehicle.vin || 'Not Added'} />
                <MetricItem label="Make" value={vehicle.make} />
                <MetricItem label="Model" value={vehicle.model} />
                {vehicle.year && <MetricItem label="Year" value={vehicle.year} />}
                <MetricItem label="Color" value={vehicle.colour} />
                {vehicle.fuel_type && <MetricItem label="Fuel Type" value={vehicle.fuel_type === 'Petrol' ? 'Gas' : vehicle.fuel_type} />}
                <div className="flex items-center gap-2">
                  <span className="text-xs text-muted-foreground">Acquisition:</span>
                  <AcquisitionBadge acquisitionType={vehicle.acquisition_type} />
                </div>
                <div className="col-span-full flex items-start gap-3 sm:gap-4 pt-1">
                  <span className="text-xs text-muted-foreground mt-1">Availability:</span>
                  <div className="flex flex-wrap items-center gap-3 sm:gap-4">
                    <div className="flex items-center gap-1.5">
                      <Switch
                        id="avail-daily"
                        checked={vehicle.available_daily !== false}
                        onCheckedChange={async (checked) => {
                          // Was fire-and-forget: no error check, no confirmation.
                          // A failed save looked identical to a successful one.
                          const { error } = await supabase.from("vehicles").update({ available_daily: checked }).eq("id", vehicle.id);
                          if (error) {
                            toast({ title: "Couldn't save", description: error.message, variant: "destructive" });
                            return;
                          }
                          toast({
                            title: checked ? "Daily hire on" : "Daily hire off",
                            description: "This only controls which hire lengths are quoted. To take the car off your booking site, use Vehicle Status below.",
                          });
                          queryClient.invalidateQueries({ queryKey: ["vehicle", id] });
                          queryClient.invalidateQueries({ queryKey: ["vehicles-list"] });
                        }}
                      />
                      <label htmlFor="avail-daily" className="text-xs font-medium">Daily</label>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Switch
                        id="avail-weekly"
                        checked={vehicle.available_weekly !== false}
                        onCheckedChange={async (checked) => {
                          // Was fire-and-forget: no error check, no confirmation.
                          // A failed save looked identical to a successful one.
                          const { error } = await supabase.from("vehicles").update({ available_weekly: checked }).eq("id", vehicle.id);
                          if (error) {
                            toast({ title: "Couldn't save", description: error.message, variant: "destructive" });
                            return;
                          }
                          toast({
                            title: checked ? "Weekly hire on" : "Weekly hire off",
                            description: "This only controls which hire lengths are quoted. To take the car off your booking site, use Vehicle Status below.",
                          });
                          queryClient.invalidateQueries({ queryKey: ["vehicle", id] });
                          queryClient.invalidateQueries({ queryKey: ["vehicles-list"] });
                        }}
                      />
                      <label htmlFor="avail-weekly" className="text-xs font-medium">Weekly</label>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Switch
                        id="avail-monthly"
                        checked={vehicle.available_monthly !== false}
                        onCheckedChange={async (checked) => {
                          // Was fire-and-forget: no error check, no confirmation.
                          // A failed save looked identical to a successful one.
                          const { error } = await supabase.from("vehicles").update({ available_monthly: checked }).eq("id", vehicle.id);
                          if (error) {
                            toast({ title: "Couldn't save", description: error.message, variant: "destructive" });
                            return;
                          }
                          toast({
                            title: checked ? "Monthly hire on" : "Monthly hire off",
                            description: "This only controls which hire lengths are quoted. To take the car off your booking site, use Vehicle Status below.",
                          });
                          queryClient.invalidateQueries({ queryKey: ["vehicle", id] });
                          queryClient.invalidateQueries({ queryKey: ["vehicles-list"] });
                        }}
                      />
                      <label htmlFor="avail-monthly" className="text-xs font-medium">Monthly</label>
                    </div>
                  </div>
                </div>
                <p className="col-span-full text-xs text-muted-foreground -mt-1">
                  These control which hire lengths customers can quote. To remove this vehicle
                  from your booking site entirely, use <strong>Vehicle Status &rarr; Pause this vehicle</strong> below.
                </p>
              </div>
              {vehicle.description && (
                <div className="col-span-full">
                  <div className="flex flex-col">
                    <span className="text-xs text-muted-foreground mb-1">Description</span>
                    <p className="text-sm whitespace-pre-wrap">{vehicle.description}</p>
                  </div>
                </div>
              )}
            </div>

            {/* Mileage Allowance Section */}
            <MetricDivider />
            <div>
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-semibold text-muted-foreground flex items-center gap-2">
                  <Gauge className="h-4 w-4" />
                  Mileage Allowance
                </h3>
                {!mileageEditing ? (
                  canEdit('vehicles') && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 text-xs"
                      onClick={() => {
                        setMileageForm({
                          daily_mileage: vehicle.daily_mileage?.toString() ?? '',
                          weekly_mileage: vehicle.weekly_mileage?.toString() ?? '',
                          monthly_mileage: vehicle.monthly_mileage?.toString() ?? '',
                          excess_mileage_rate: vehicle.excess_mileage_rate?.toString() ?? '',
                          unlimited_mileage_available: vehicle.unlimited_mileage_available === true,
                          unlimited_mileage_price_daily: vehicle.unlimited_mileage_price_daily?.toString() ?? '',
                          unlimited_mileage_price_weekly: vehicle.unlimited_mileage_price_weekly?.toString() ?? '',
                          unlimited_mileage_price_monthly: vehicle.unlimited_mileage_price_monthly?.toString() ?? '',
                        });
                        setMileageEditing(true);
                      }}
                    >
                      <Pencil className="h-3 w-3 mr-1" />
                      Edit
                    </Button>
                  )
                ) : (
                  <div className="flex items-center gap-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 text-xs"
                      disabled={mileageSaving}
                      onClick={() => setMileageEditing(false)}
                    >
                      <X className="h-3 w-3 mr-1" />
                      Cancel
                    </Button>
                    <Button
                      size="sm"
                      className="h-7 text-xs"
                      disabled={mileageSaving}
                      onClick={async () => {
                        const parsePrice = (raw: string): number | null => {
                          if (!raw) return null;
                          const n = parseFloat(raw);
                          return Number.isFinite(n) && n > 0 ? n : null;
                        };
                        const dailyPrice = parsePrice(mileageForm.unlimited_mileage_price_daily);
                        const weeklyPrice = parsePrice(mileageForm.unlimited_mileage_price_weekly);
                        const monthlyPrice = parsePrice(mileageForm.unlimited_mileage_price_monthly);
                        // If upgrade is being offered, require at least one tier price > 0.
                        if (mileageForm.unlimited_mileage_available && dailyPrice == null && weeklyPrice == null && monthlyPrice == null) {
                          toast({
                            title: "Set at least one tier price",
                            description: "Enter a daily, weekly, or monthly price greater than 0 before enabling the upgrade.",
                            variant: "destructive",
                          });
                          return;
                        }
                        setMileageSaving(true);
                        try {
                          await supabase.from("vehicles").update({
                            daily_mileage: mileageForm.daily_mileage ? parseInt(mileageForm.daily_mileage) : null,
                            weekly_mileage: mileageForm.weekly_mileage ? parseInt(mileageForm.weekly_mileage) : null,
                            monthly_mileage: mileageForm.monthly_mileage ? parseInt(mileageForm.monthly_mileage) : null,
                            excess_mileage_rate: mileageForm.excess_mileage_rate ? parseFloat(mileageForm.excess_mileage_rate) : null,
                            unlimited_mileage_available: mileageForm.unlimited_mileage_available,
                            unlimited_mileage_price_daily: mileageForm.unlimited_mileage_available ? dailyPrice : null,
                            unlimited_mileage_price_weekly: mileageForm.unlimited_mileage_available ? weeklyPrice : null,
                            unlimited_mileage_price_monthly: mileageForm.unlimited_mileage_available ? monthlyPrice : null,
                          } as any).eq("id", vehicle.id);
                          queryClient.invalidateQueries({ queryKey: ["vehicle", id] });
                          setMileageEditing(false);
                          toast({ title: "Mileage allowance updated" });
                        } catch {
                          toast({ title: "Failed to update mileage", variant: "destructive" });
                        } finally {
                          setMileageSaving(false);
                        }
                      }}
                    >
                      <Check className="h-3 w-3 mr-1" />
                      Save
                    </Button>
                  </div>
                )}
              </div>
              {mileageEditing ? (
                <>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <div className="space-y-1">
                      <label className="text-xs text-muted-foreground">Daily</label>
                      <Input
                        type="number"
                        min="1"
                        placeholder="Unlimited"
                        value={mileageForm.daily_mileage}
                        onChange={(e) => setMileageForm(prev => ({ ...prev, daily_mileage: e.target.value }))}
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs text-muted-foreground">Weekly</label>
                      <Input
                        type="number"
                        min="1"
                        placeholder="Unlimited"
                        value={mileageForm.weekly_mileage}
                        onChange={(e) => setMileageForm(prev => ({ ...prev, weekly_mileage: e.target.value }))}
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs text-muted-foreground">Monthly</label>
                      <Input
                        type="number"
                        min="1"
                        placeholder="Unlimited"
                        value={mileageForm.monthly_mileage}
                        onChange={(e) => setMileageForm(prev => ({ ...prev, monthly_mileage: e.target.value }))}
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs text-muted-foreground">Excess Rate</label>
                      <Input
                        type="number"
                        min="0.01"
                        step="0.01"
                        placeholder={`per ${distanceUnit === 'miles' ? 'mile' : 'km'}`}
                        value={mileageForm.excess_mileage_rate}
                        onChange={(e) => setMileageForm(prev => ({ ...prev, excess_mileage_rate: e.target.value }))}
                      />
                    </div>
                  </div>

                  {/* Unlimited Mileage Upgrade — paid add-on customers can opt into at checkout.
                      Flat per-tier price; system applies the price for the tier the booking falls into. */}
                  {(() => {
                    const inherentlyUnlimited = !mileageForm.daily_mileage && !mileageForm.weekly_mileage && !mileageForm.monthly_mileage;
                    if (inherentlyUnlimited) {
                      return (
                        <p className="mt-4 text-xs text-muted-foreground italic">
                          Vehicle has no tier limits — upgrade is unnecessary.
                        </p>
                      );
                    }
                    return (
                      <div className="mt-5 pt-4 border-t border-border/60 space-y-3">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="text-xs font-medium">Unlimited Mileage Upgrade</p>
                            <p className="text-[11px] text-muted-foreground mt-0.5">
                              Flat charge offered at checkout. The price applied matches the booking's tier.
                            </p>
                          </div>
                          <Switch
                            checked={mileageForm.unlimited_mileage_available}
                            onCheckedChange={(checked) =>
                              setMileageForm(prev => ({ ...prev, unlimited_mileage_available: checked === true }))
                            }
                          />
                        </div>
                        {mileageForm.unlimited_mileage_available && (
                          <>
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                              <div className="space-y-1">
                                <label className="text-xs text-muted-foreground">Daily flat *</label>
                                <Input
                                  type="number"
                                  min="0.01"
                                  step="0.01"
                                  placeholder="e.g. 25"
                                  value={mileageForm.unlimited_mileage_price_daily}
                                  onChange={(e) =>
                                    setMileageForm(prev => ({ ...prev, unlimited_mileage_price_daily: e.target.value }))
                                  }
                                />
                                <p className="text-[10px] text-muted-foreground">&lt; 7 day bookings</p>
                              </div>
                              <div className="space-y-1">
                                <label className="text-xs text-muted-foreground">Weekly flat *</label>
                                <Input
                                  type="number"
                                  min="0.01"
                                  step="0.01"
                                  placeholder="e.g. 140"
                                  value={mileageForm.unlimited_mileage_price_weekly}
                                  onChange={(e) =>
                                    setMileageForm(prev => ({ ...prev, unlimited_mileage_price_weekly: e.target.value }))
                                  }
                                />
                                <p className="text-[10px] text-muted-foreground">7–29 day bookings</p>
                              </div>
                              <div className="space-y-1">
                                <label className="text-xs text-muted-foreground">Monthly flat *</label>
                                <Input
                                  type="number"
                                  min="0.01"
                                  step="0.01"
                                  placeholder="e.g. 600"
                                  value={mileageForm.unlimited_mileage_price_monthly}
                                  onChange={(e) =>
                                    setMileageForm(prev => ({ ...prev, unlimited_mileage_price_monthly: e.target.value }))
                                  }
                                />
                                <p className="text-[10px] text-muted-foreground">30+ day bookings</p>
                              </div>
                            </div>
                            <p className="text-[11px] text-muted-foreground">
                              Leave a tier blank to disable the upgrade for that duration. At least one tier must be priced.
                            </p>
                          </>
                        )}
                      </div>
                    );
                  })()}
                </>
              ) : (
                <>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-x-8 gap-y-3">
                    <MetricItem
                      label="Daily"
                      value={vehicle.daily_mileage ? `${vehicle.daily_mileage.toLocaleString()} ${getPerDayLabelLong(distanceUnit)}` : getUnlimitedLabel(distanceUnit)}
                    />
                    <MetricItem
                      label="Weekly"
                      value={vehicle.weekly_mileage ? `${vehicle.weekly_mileage.toLocaleString()} ${getPerWeekLabelLong(distanceUnit)}` : getUnlimitedLabel(distanceUnit)}
                    />
                    <MetricItem
                      label="Monthly"
                      value={vehicle.monthly_mileage ? `${vehicle.monthly_mileage.toLocaleString()} ${getPerMonthLabelLong(distanceUnit)}` : getUnlimitedLabel(distanceUnit)}
                    />
                    <MetricItem
                      label="Excess Rate"
                      value={vehicle.excess_mileage_rate ? formatCurrency(vehicle.excess_mileage_rate, tenant?.currency_code || 'USD') + `/${distanceUnit === 'miles' ? 'mile' : 'km'}` : 'Not set'}
                    />
                  </div>
                  {/* Unlimited Mileage Upgrade — show only when vehicle has at least one tier limit */}
                  {(vehicle.daily_mileage != null || vehicle.weekly_mileage != null || vehicle.monthly_mileage != null) && (() => {
                    const cc = tenant?.currency_code || 'USD';
                    const hasAnyPrice = (vehicle.unlimited_mileage_price_daily ?? 0) > 0
                      || (vehicle.unlimited_mileage_price_weekly ?? 0) > 0
                      || (vehicle.unlimited_mileage_price_monthly ?? 0) > 0;
                    const enabled = vehicle.unlimited_mileage_available === true && hasAnyPrice;
                    return (
                      <div className="mt-4 pt-3 border-t border-border/60 space-y-2">
                        <div className="flex items-baseline justify-between gap-3">
                          <span className="text-xs text-muted-foreground">Unlimited Mileage Upgrade</span>
                          <span className={`text-sm font-medium ${enabled ? 'text-emerald-600' : 'text-muted-foreground'}`}>
                            {enabled ? 'Available' : 'Disabled'}
                          </span>
                        </div>
                        {enabled && (
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-x-6 gap-y-1 pt-1">
                            <div className="flex items-baseline justify-between">
                              <span className="text-[11px] text-muted-foreground">Daily</span>
                              <span className="text-xs font-medium">
                                {vehicle.unlimited_mileage_price_daily && vehicle.unlimited_mileage_price_daily > 0
                                  ? `${formatCurrency(vehicle.unlimited_mileage_price_daily, cc)} flat`
                                  : '—'}
                              </span>
                            </div>
                            <div className="flex items-baseline justify-between">
                              <span className="text-[11px] text-muted-foreground">Weekly</span>
                              <span className="text-xs font-medium">
                                {vehicle.unlimited_mileage_price_weekly && vehicle.unlimited_mileage_price_weekly > 0
                                  ? `${formatCurrency(vehicle.unlimited_mileage_price_weekly, cc)} flat`
                                  : '—'}
                              </span>
                            </div>
                            <div className="flex items-baseline justify-between">
                              <span className="text-[11px] text-muted-foreground">Monthly</span>
                              <span className="text-xs font-medium">
                                {vehicle.unlimited_mileage_price_monthly && vehicle.unlimited_mileage_price_monthly > 0
                                  ? `${formatCurrency(vehicle.unlimited_mileage_price_monthly, cc)} flat`
                                  : '—'}
                              </span>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </>
              )}
            </div>

            {/* Finance Information - Only show for financed vehicles */}
            {vehicle.acquisition_type === 'Finance' && (
              <>
                <MetricDivider />
                <div>
                  <h3 className="text-sm font-semibold text-muted-foreground mb-3 flex items-center gap-2">
                    <DollarSign className="h-4 w-4" />
                    Finance Information
                  </h3>
                  <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-8 gap-y-3">
                    {Number(vehicle.monthly_payment) > 0 && (
                      <MetricItem label="Monthly Payment" value={Number(vehicle.monthly_payment)} isAmount />
                    )}
                    {vehicle.initial_payment && vehicle.initial_payment > 0 && (
                      <MetricItem label="Initial Payment" value={Number(vehicle.initial_payment)} isAmount />
                    )}
                    {vehicle.term_months && (
                      <MetricItem label="Term" value={`${vehicle.term_months} months`} />
                    )}
                    {vehicle.balloon && vehicle.balloon > 0 && (
                      <MetricItem label="Balloon Payment" value={Number(vehicle.balloon)} isAmount />
                    )}
                    {vehicle.finance_start_date && (
                      <MetricItem label="Finance Start" value={format(parseLocalDate(vehicle.finance_start_date), "MM/dd/yyyy")} />
                    )}
                    <MetricItem
                      label="Contract Total"
                      value={getContractTotal(vehicle)}
                      isAmount
                    />
                  </div>
                  <p className="text-xs text-muted-foreground mt-3">
                    Finance costs are recorded upfront in P&L when vehicle is added
                  </p>
                </div>
              </>
            )}

          </div>
              </CardContent>
            </Card>
          </div>

          {/* Compliance & last service — inspection/registration dates are editable in
              the Edit Vehicle dialog but were rendered nowhere on this page. */}
          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <VehicleCompliancePanel vehicle={vehicle} />
            </div>
            <LastServiceCard vehicle={vehicle} />
          </div>

          {/* P&L Summary Section */}
          <div className="mt-8">
            <Card className="shadow-card rounded-lg">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="text-lg font-semibold flex items-center gap-2">
                      <TrendingUp className="h-5 w-5" />
                      P&L Summary
                    </CardTitle>
                    <CardDescription>Financial performance overview</CardDescription>
                  </div>
                  <Badge
                    variant={netProfit >= 0 ? "default" : "destructive"}
                    className="text-sm"
                  >
                    {netProfit >= 0 ? "Profitable" : "Loss"}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-4 sm:gap-6">
                  <MetricCard title="Total Revenue" icon={TrendingUp}>
                    <div className="space-y-2">
                      <div className="text-xl sm:text-3xl font-bold text-emerald-600">
                        {formatCurrency(plSummary.totalRevenue, currencyCode)}
                      </div>
                      <p className="text-xs text-muted-foreground">All rental income</p>
                    </div>
                  </MetricCard>

                  <MetricCard title="Total Costs" icon={Receipt}>
                    <div className="space-y-2">
                      <div className="text-xl sm:text-3xl font-bold text-orange-600">
                        {formatCurrency(plSummary.totalCosts, currencyCode)}
                      </div>
                      <p className="text-xs text-muted-foreground">All vehicle expenses</p>
                    </div>
                  </MetricCard>

                  <MetricCard title={netProfit >= 0 ? "Net Profit" : "Net Loss"} icon={TrendingUp}>
                    <div className="space-y-2">
                      <div className={`text-xl sm:text-3xl font-bold ${netProfit >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                        {formatCurrency(Math.abs(netProfit), currencyCode)}
                      </div>
                      {netProfit >= 0 && (
                        <p className="text-xs text-muted-foreground">Total profit</p>
                      )}
                    </div>
                  </MetricCard>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Services Section */}
          <div className="mt-8">
            <Card className="shadow-card rounded-lg">
              <CardHeader className="pb-3">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div>
                    <CardTitle className="text-lg font-semibold flex items-center gap-2">
                      <Wrench className="h-5 w-5" />
                      Service History
                    </CardTitle>
                    <CardDescription>Maintenance and service records</CardDescription>
                  </div>
                  {canEdit('vehicles') && (
                    <AddServiceRecordDialog
                      onSubmit={addService}
                      isLoading={isAddingService}
                    />
                  )}
                </div>
              </CardHeader>
              <CardContent>
                {isLoadingServices ? (
                  <div className="space-y-2">
                    {Array.from({ length: 3 }).map((_, i) => (
                      <Skeleton key={i} className="h-10 w-full" />
                    ))}
                  </div>
                ) : (
                  // ServiceHistoryTable predates `service_type`, so it has no Type
                  // column even though the field is captured by AddServiceRecordDialog
                  // and is what maintenance rules match completed work on. Left as-is
                  // rather than edited here; the column belongs in the component.
                  <div className="max-h-[300px] overflow-y-auto overflow-x-auto">
                    <ServiceHistoryTable
                      serviceRecords={serviceRecords ?? []}
                      onEdit={editService}
                      onDelete={deleteService}
                      isEditing={isEditingService}
                      isDeleting={isDeletingService}
                    />
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Files Section */}
          <div className="mt-8">
            {/* Hidden file input for upload */}
            <input
              type="file"
              ref={fileInputRef}
              className="hidden"
              multiple
              accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv"
              onChange={(e) => {
                const selectedFiles = e.target.files;
                if (selectedFiles) {
                  Array.from(selectedFiles).forEach(file => uploadFile(file));
                }
                e.target.value = '';
              }}
            />
            <Card className="shadow-card rounded-lg">
              <CardHeader className="pb-3">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div>
                    <CardTitle className="text-lg font-semibold flex items-center gap-2">
                      <FileText className="h-5 w-5" />
                      Documents & Files {files.length > 0 && `(${files.length})`}
                    </CardTitle>
                    <CardDescription>Upload and manage documents</CardDescription>
                  </div>
                  {canEdit('vehicles') && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={isUploadingFile}
                      className="self-start sm:self-auto"
                    >
                      <Upload className="h-4 w-4 mr-2" />
                      Upload
                    </Button>
                  )}
                </div>
              </CardHeader>
              <CardContent>
                <div className="h-[300px] overflow-y-auto">
                  <VehicleFileUpload
                    files={files}
                    onUpload={uploadFile}
                    onDelete={deleteFile}
                    onDownload={downloadFile}
                    isUploading={isUploadingFile}
                    isDeleting={isDeletingFile}
                    canUpload={true}
                  />
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Pause / off-the-road control. Sits above Blocked Dates because a
              pause is the blunt "take it off the site entirely" action, whereas
              a block is date-scoped. */}
          <div className="mt-8">
            <VehiclePauseCard
              vehicleId={vehicle.id}
              reg={vehicle.reg}
              isPaused={vehicle.is_paused === true}
              pausedReason={vehicle.paused_reason}
              pausedAt={vehicle.paused_at}
            />
          </div>

          {/* Blocked Dates Section */}
          <div className="mt-8">
            <Card className="shadow-card rounded-lg">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="text-lg font-semibold flex items-center gap-2">
                      <Calendar className="h-5 w-5" />
                      Blocked Dates
                    </CardTitle>
                    <CardDescription>Manage vehicle availability blocking</CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <div className="h-[300px] overflow-y-auto">
                  <BlockedDatesManager vehicle_id={id} />
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Rental Extras Section */}
          <div className="mt-8">
            <Card className="shadow-card rounded-lg">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="text-lg font-semibold flex items-center gap-2">
                      <Package className="h-5 w-5" />
                      Rental Extras
                    </CardTitle>
                    <CardDescription>Manage per-vehicle extra pricing and global extras</CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                {!canEditPrices && <p className="mb-3 text-xs text-muted-foreground">You can see these prices, but not change them.</p>}
                <fieldset disabled={!canEditPrices} className="min-w-0"><VehicleExtrasManager vehicleId={id} /></fieldset>
              </CardContent>
            </Card>
          </div>

          {/* Dynamic Pricing Section */}
          <div className="mt-8">
            <Card className="shadow-card rounded-lg">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="text-lg font-semibold flex items-center gap-2">
                      <TrendingUp className="h-5 w-5" />
                      Dynamic Pricing
                    </CardTitle>
                    <CardDescription>Weekend and holiday surcharge overrides for this vehicle</CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                {!canEditPrices && <p className="mb-3 text-xs text-muted-foreground">You can see these prices, but not change them.</p>}
                <fieldset disabled={!canEditPrices} className="min-w-0"><VehicleDynamicPricing vehicleId={id} dailyRent={vehicle?.daily_rent || 0} /></fieldset>
              </CardContent>
            </Card>
          </div>

          <div className="mt-8">
            <Card className="shadow-card rounded-lg">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="text-lg font-semibold flex items-center gap-2">
                      <CalendarRange className="h-5 w-5" />
                      Per-Day Pricing
                    </CardTitle>
                    <CardDescription>Set a custom price for specific calendar days (overrides base rate and surcharges)</CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <VehicleDailyPricingCalendar vehicleId={id} dailyRent={vehicle?.daily_rent || 0} />
              </CardContent>
            </Card>
          </div>

        </div>

      {/* Add Fine Dialog */}
      {rentals?.some((r: any) => r.status === 'Active') && (
        <AddFineDialog
          open={showAddFineDialog}
          onOpenChange={setShowAddFineDialog}
          vehicle_id={id}
          customer_id={rentals?.find((r: any) => r.status === 'Active')?.customer_id}
        />
      )}

      {/* Fleet Health Dialogs */}
      <RecordOdometerDialog
        vehicleId={vehicle.id}
        currentMileage={vehicle.current_mileage ?? null}
        open={showOdometerDialog}
        onOpenChange={setShowOdometerDialog}
      />

      {/* Surfaces conflicting Active and Pending bookings with their payment status
          and amount, and only passes force: true once the operator acknowledges them. */}
      <ScheduleMaintenanceDialog
        vehicleId={vehicle.id}
        vehicleReg={vehicle.reg}
        open={showScheduleDialog}
        onOpenChange={setShowScheduleDialog}
      />

      <ReportIssueDialog
        vehicleId={vehicle.id}
        open={showIssueDialog}
        onOpenChange={setShowIssueDialog}
      />

      <CompleteJobDialog
        job={completingJob}
        currentMileage={vehicle.current_mileage ?? null}
        currencySymbol={getCurrencySymbol(currencyCode)}
        distanceUnit={distanceUnit}
        isSubmitting={completeJob.isPending}
        onOpenChange={(open) => { if (!open) setCompletingJob(null); }}
        onConfirm={(input) => {
          if (!completingJob) return;
          // The hook already maps RPC error codes to plain sentences and toasts
          // both outcomes, so this only has to close on success.
          completeJob.mutate(
            { jobId: completingJob.id, ...input },
            { onSuccess: () => setCompletingJob(null) }
          );
        }}
      />

      {/* Edit Vehicle Dialog */}
      <EditVehicleDialog
        vehicle={vehicle}
        open={showEditDialog}
        onOpenChange={setShowEditDialog}
      />

      {/* Dispose Vehicle Dialog */}
      {!vehicle.is_disposed && (
        <VehicleDisposalDialog
          vehicle={vehicle}
          open={showDisposeDialog}
          onOpenChange={setShowDisposeDialog}
        />
      )}

      {/* Undo Disposal Dialog */}
      {vehicle.is_disposed && (
        <VehicleUndoDisposalDialog
          vehicle={vehicle}
        />
      )}

      {/* Delete Vehicle Dialog */}
      <AlertDialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Vehicle</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete this vehicle? This action cannot be undone.
              {rentals && rentals.some(r => r.status === 'Active') && (
                <span className="text-destructive font-medium block mt-2">
                  This vehicle has active rentals and cannot be deleted.
                </span>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={async (e) => {
                // Keep the dialog open while the delete runs. AlertDialogAction is a
                // Radix Close primitive, so without this the dialog vanished the
                // instant it was clicked — looking like success even when the
                // delete failed, and leaving the button re-clickable.
                e.preventDefault();
                if (isDeleting) return;
                setIsDeleting(true);
                try {
                  // Children are removed by ON DELETE CASCADE at the database level.
                  // This used to hand-delete pnl_entries/photos/expenses first, in
                  // four unchecked, non-transactional calls — so a blocked delete
                  // destroyed those rows and THEN failed, and an RLS-filtered delete
                  // that matched nothing was indistinguishable from success.
                  const { error } = await supabase
                    .from('vehicles')
                    .delete()
                    .eq('id', vehicle.id);

                  if (error) throw error;

                  // Photo rows cascade, but the stored files do not — clean them up
                  // only after the vehicle is definitely gone.
                  try {
                    const paths = ((vehicle.vehicle_photos ?? []) as any[])
                      .map((p: any) => p.photo_url?.split('/vehicle-photos/')[1])
                      .filter(Boolean) as string[];
                    if (paths.length) {
                      await supabase.storage.from('vehicle-photos').remove(paths);
                    }
                  } catch (storageErr) {
                    console.warn('Vehicle deleted; photo files could not be removed:', storageErr);
                  }

                  // Audit log for vehicle deletion
                  logAction({
                    action: "vehicle_deleted",
                    entityType: "vehicle",
                    entityId: vehicle.id,
                    details: { reg: vehicle.reg, make: vehicle.make, model: vehicle.model }
                  });

                  // Without this the deleted vehicle lingers in the list for up to
                  // the 60s staleTime, and re-adding the same reg looks broken.
                  await queryClient.invalidateQueries({ queryKey: ["vehicles-list"] });

                  toast({
                    title: "Vehicle deleted",
                    description: "The vehicle and its related records have been permanently deleted.",
                  });

                  setShowDeleteDialog(false);
                  router.push('/vehicles');
                } catch (error: any) {
                  // Translate the one remaining block into something actionable.
                  // Owner payout lines are financial records, so they are deliberately
                  // NOT cascaded — the vehicle genuinely cannot be deleted.
                  const raw = String(error?.message ?? '');
                  const isPayoutBlock = raw.includes('owner_payout_lines');
                  // The database refuses a car with bookings, in its own plain words.
                  const hasBookings = raw.includes("can't be deleted");
                  toast({
                    title: isPayoutBlock || hasBookings ? "This vehicle can't be deleted" : "Error",
                    description: isPayoutBlock
                      ? "It appears on one or more owner payouts, and deleting it would erase that payout history. Use Dispose instead to retire it from your fleet — it will stay off your booking site while the records remain intact."
                      : raw || "Something went wrong deleting this vehicle.",
                    variant: "destructive",
                  });
                } finally {
                  setIsDeleting(false);
                }
              }}
              disabled={isDeleting || (rentals ?? []).some(r => r.status === 'Active')}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
