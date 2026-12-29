"use client";

/**
 * One car's page: its name and status, then three tabs (feat-022 spec 06).
 *
 * This file reads the data and works out what the parts show; the parts
 * themselves are the files beside it. The open tab, window and fold live in the
 * address (vehicle-view.ts), so a refresh or a shared link keeps them.
 */

import { useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { AutoSkeleton } from "@/components/skeleton-v2/auto-skeleton";
import { Button } from "@/components/ui-v2/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui-v2/tabs";
import { resolveVehicleStatus } from "@/components/vehicles/vehicle-status-badge";
import { useTenant } from "@/contexts/TenantContext";
import { useBlockedDates } from "@/hooks/use-blocked-dates";
import { useManagerPermissions } from "@/hooks/use-manager-permissions";
import { usePickupLocations } from "@/hooks/use-pickup-locations";
import { useRentalExtras } from "@/hooks/use-rental-extras";
import { useRentalSettings } from "@/hooks/use-rental-settings";
import { useSkeletonLoading } from "@/hooks/use-skeleton-loading";
import { useTenantHolidays } from "@/hooks/use-tenant-holidays";
import { useVehicleDailyPrices } from "@/hooks/use-vehicle-daily-prices";
import { useVehicleDisposal } from "@/hooks/use-vehicle-disposal";
import { useVehicleEvents } from "@/hooks/use-vehicle-events";
import { useVehicleExtras } from "@/hooks/use-vehicle-extras";
import { useVehicleFiles } from "@/hooks/use-vehicle-files";
import { useVehiclePricingOverrides } from "@/hooks/use-vehicle-pricing-overrides";
import { useVehicleServices } from "@/hooks/use-vehicle-services";
import { useWeekendPricing } from "@/hooks/use-weekend-pricing";
import type { DistanceUnit } from "@/lib/format-utils";
import { getSiteV2BaseUrl } from "@/lib/site-v2-url";
import { skeletonFaker } from "@/lib/skeleton-data";
import { EditWindows } from "./edit-windows";
import { ExtrasPrices } from "./extras-prices";
import { FinishCar } from "./finish-car";
import { FormatProvider, daysBetween, daysUntil, fmtDate, todayISO } from "./kit";
import { ServicePapers } from "./service-papers";
import { TabBookings } from "./tab-bookings";
import { TabDetails } from "./tab-details";
import { TabMoney } from "./tab-money";
import {
  useVehiclePL,
  useVehiclePhotos,
  useVehicleRecord,
  useVehicleRentals,
  type VehicleRecord,
} from "./use-vehicle-record";
import { VehicleHead, VehicleProblems, type Problem } from "./vehicle-head";
import { VehicleMenu } from "./vehicle-menu";
import { isRetired, offSiteReasons, shownCarStatus, type Fix } from "./vehicle-rules";
import { VehicleSeoSection } from "./vehicle-seo-section";
import {
  VEHICLE_TABS,
  readVehicleView,
  vehicleHref,
  type EditKind,
  type VehicleTab,
  type VehicleWindow,
} from "./vehicle-view";
import { VehicleWindows } from "./vehicle-windows";

/**
 * Distance between services. One figure for every car: the only per-car interval
 * is in Fleet Health's rules, which this product does not carry.
 */
const SERVICE_INTERVAL = { miles: 10_000, km: 16_000 } as const;
/** "Out N of the last 90 days". */
const USED_WINDOW_DAYS = 90;
/** A date this close is flagged before it runs out. */
const EXPIRY_WARNING_DAYS = 30;
const OPEN_RENTAL_STATUSES = ["Active", "Pending", "Confirmed"];

const PAGE = "mx-auto w-full max-w-5xl space-y-5 sm:p-6";

/** The car drawn while the real one loads. Only its shapes are seen, under <AutoSkeleton>. */
const SKELETON_VEHICLE: VehicleRecord = (() => {
  const f = skeletonFaker(0);
  return {
    id: f.id,
    tenant_id: null,
    reg: f.word(6, 8),
    make: f.word(4, 8),
    model: f.text(1, 2),
    year: 2022,
    colour: f.word(3, 7),
    vin: f.word(17, 17),
    fuel_type: "Petrol",
    category: f.word(4, 8),
    description: f.text(12, 20),
    photo_url: null,
    daily_rent: f.money(40, 150),
    weekly_rent: f.money(250, 900),
    monthly_rent: f.money(900, 3000),
    security_deposit: f.money(200, 500),
    available_daily: true,
    available_weekly: true,
    available_monthly: true,
    daily_mileage: 150,
    weekly_mileage: 1000,
    monthly_mileage: 3000,
    excess_mileage_rate: 0.25,
    unlimited_mileage_available: false,
    unlimited_mileage_price_daily: null,
    unlimited_mileage_price_weekly: null,
    unlimited_mileage_price_monthly: null,
    status: "Available",
    show_on_website: true,
    is_paused: false,
    paused_reason: null,
    paused_at: null,
    pickup_location_id: null,
    garaging_state: null,
    lockbox_code: null,
    lockbox_instructions: null,
    mot_due_date: f.date(-200).slice(0, 10),
    tax_due_date: f.date(-150).slice(0, 10),
    warranty_start_date: f.date(400).slice(0, 10),
    warranty_end_date: f.date(-300).slice(0, 10),
    current_mileage: f.int(10_000, 60_000),
    last_service_date: f.date(60).slice(0, 10),
    last_service_mileage: f.int(5_000, 9_000),
    has_service_plan: false,
    has_logbook: true,
    has_spare_key: true,
    spare_key_holder: f.text(1, 2),
    spare_key_notes: null,
    has_tracker: false,
    has_remote_immobiliser: false,
    security_notes: null,
    acquisition_type: "Purchase",
    acquisition_date: f.date(400).slice(0, 10),
    purchase_price: f.money(12_000, 40_000),
    monthly_payment: null,
    initial_payment: null,
    term_months: null,
    balloon: null,
    finance_start_date: null,
    is_disposed: false,
    disposal_date: null,
    sale_proceeds: null,
    disposal_buyer: null,
    disposal_notes: null,
    created_at: f.date(400),
    updated_at: f.date(5),
  };
})();

export function VehicleDetailV2({ vehicleId }: { vehicleId: string }) {
  const params = useSearchParams();
  const { tenant, tenantSlug } = useTenant();
  const { canView, canEdit: canEditTab, canEditPrices } = useManagerPermissions();
  const showMoney = canView("payments");
  const [editing, setEditing] = useState<EditKind | null>(null);

  const view = readVehicleView(params.get("section"), params.get("tab"));
  const go = (tab: VehicleTab, open?: VehicleWindow | null) =>
    window.history.replaceState(null, "", vehicleHref(vehicleId, tab, open));

  const currencyCode = tenant?.currency_code || "USD";
  const distanceUnit = (tenant?.distance_unit || "miles") as DistanceUnit;
  const serviceInterval = SERVICE_INTERVAL[distanceUnit];

  const { vehicle: loaded, isLoading: recordLoading, notFound, patchNow } = useVehicleRecord(vehicleId);
  const isLoading = useSkeletonLoading(recordLoading);
  const vehicle = isLoading ? SKELETON_VEHICLE : loaded;

  const { photos, isLoading: photosLoading, upload, remove, makeCover, isUploading } = useVehiclePhotos(vehicleId);
  const { rentals, isLoading: rentalsLoading } = useVehicleRentals(vehicleId);
  const { pl } = useVehiclePL(vehicleId);
  const { events, isLoading: eventsLoading } = useVehicleEvents(vehicleId, view.window === "activity");
  const { serviceRecords, addService, deleteService } = useVehicleServices(vehicleId);
  const { files, uploadFile, deleteFile, downloadFile, isUploading: isUploadingFile } = useVehicleFiles(vehicleId);
  const { blockedDates, addBlockedDate, deleteBlockedDate } = useBlockedDates(vehicleId);
  const { locations } = usePickupLocations();
  const { extras } = useRentalExtras();
  const { vehicleExtras, upsertVehicleExtraPrice, removeVehicleExtraPrice } = useVehicleExtras(vehicleId);
  const { holidays } = useTenantHolidays();
  const { overrides, upsertOverride, resetOverride } = useVehiclePricingOverrides(vehicleId);
  const { prices: dayPrices, setPrices, clearPrices } = useVehicleDailyPrices(vehicleId);
  const { settings: weekend } = useWeekendPricing();
  const { settings: rental } = useRentalSettings();
  const { disposeVehicle, undoDisposal, isDisposing } = useVehicleDisposal(vehicleId);

  const queryClient = useQueryClient();
  // A database trigger writes the Activity line for a file; read it once the file has landed.
  const onSettled = () => queryClient.invalidateQueries({ queryKey: ["vehicleEvents", tenant?.id, vehicleId] });
  // Retiring a car, or undoing it, also changes the fleet size on the dashboard.
  const afterRetire = () => {
    for (const key of ["dashboard-kpis", "busy-days", "vehicle-v2", "vehicle-v2-pl", "vehicles-list"]) {
      void queryClient.invalidateQueries({ queryKey: [key] });
    }
  };
  // The hooks below say on screen when they fail, so a refusal needs nothing more here.
  const quiet = (p: Promise<unknown>) => void p.catch(() => {});

  const today = todayISO();

  /** Days out inside the window, clipped to it at both ends. */
  const daysOnHire = useMemo(() => {
    const from = new Date(Date.now() - USED_WINDOW_DAYS * 86_400_000).toISOString().slice(0, 10);
    const days = rentals
      .filter((r) => r.status !== "Cancelled" && r.end_date >= from && r.start_date <= today)
      .reduce(
        (sum, r) => sum + daysBetween(r.start_date < from ? from : r.start_date, r.end_date > today ? today : r.end_date),
        0,
      );
    return Math.min(USED_WINDOW_DAYS, days);
  }, [rentals, today]);

  // The highest reading on a service, or the one the car came with.
  const lastServiceAt =
    Math.max(0, ...serviceRecords.map((s) => Number(s.mileage) || 0)) || Number(vehicle?.last_service_mileage) || null;
  const nextServiceMileage = lastServiceAt === null ? null : lastServiceAt + serviceInterval;
  const odometer = Number(vehicle?.current_mileage) || 0;
  const distToService = nextServiceMileage !== null && odometer > 0 ? nextServiceMileage - odometer : null;

  if (!vehicle || (notFound && !isLoading)) {
    return (
      <div className={PAGE}>
        <Button variant="outline" asChild>
          <Link href="/vehicles">All vehicles</Link>
        </Button>
        <p className="text-sm text-muted-foreground">That car is not here. It may have been deleted.</p>
      </div>
    );
  }

  const retired = isRetired(vehicle);
  const canEdit = canEditTab("vehicles");
  const reasons = offSiteReasons(vehicle, today);
  const status = shownCarStatus(
    resolveVehicleStatus({
      ...vehicle,
      // Unknown until the bookings load, so the status never flickers.
      has_active_rental: rentalsLoading ? undefined : rentals.some((r) => r.status === "Active"),
    }),
    vehicle,
    today,
  );
  const overdue = rentals.filter((r) => r.status === "Active" && r.end_date && r.end_date < today);
  const open = rentals.filter((r) => OPEN_RENTAL_STATUSES.includes(r.status) && (!r.end_date || r.end_date >= today));
  const openRental =
    overdue.length || open.some((r) => r.status === "Active") ? "out" : open.length ? "booked" : null;

  const problems: Problem[] = [];
  if (!retired && !isLoading) {
    for (const r of reasons) {
      const red = ["registration", "inspection", "lengths", "price"].includes(r.key);
      problems.push({ key: r.key, tone: red ? "red" : "yellow", text: `${r.text}. It is off your website.`, fix: r.fix });
    }
    for (const r of overdue) {
      problems.push({
        key: r.id,
        tone: "red",
        text: `${r.customer_name} should have brought it back on ${fmtDate(r.end_date)}`,
        fix: `/rentals/${r.id}`,
      });
    }
    const soon: [string, string, string | null][] = [
      ["tax", "Registration expires", vehicle.tax_due_date],
      ["mot", "Inspection expires", vehicle.mot_due_date],
      ["warranty", "Warranty ends", vehicle.warranty_end_date],
    ];
    for (const [key, words, date] of soon) {
      const days = date ? daysUntil(date) : -1;
      if (days < 0 || days > EXPIRY_WARNING_DAYS) continue;
      const when = days === 0 ? "today" : days === 1 ? "tomorrow" : `in ${days} days`;
      problems.push({ key, tone: "yellow", text: `${words} ${when}`, fix: "dates" });
    }
    if (distToService !== null && distToService <= 0) {
      const over = `${(-distToService).toLocaleString("en-US")} ${distanceUnit === "miles" ? "mi" : "km"}`;
      problems.push({ key: "service", tone: "yellow", text: distToService === 0 ? "Service is due now" : `Service is ${over} overdue`, fix: "log" });
    }
    if (vehicle.lockbox_instructions && !vehicle.lockbox_code) {
      problems.push({ key: "lockbox", tone: "yellow", text: "The lockbox has no code", fix: "pickup" });
    }
    if (!photosLoading && photos.length === 0) problems.push({ key: "photos", tone: "yellow", text: "No photos yet" });
  }

  const canFix = (fix: Fix) => fix.startsWith("/") || (["price", "miles", "cost"].includes(fix) ? canEditPrices : canEdit);
  const onFix = (fix: Fix) => {
    if (fix.startsWith("/")) return;
    if (fix === "resume") {
      go("bookings", "pause");
      return;
    }
    go(view.tab); // closes the Status window, when that is where the button was
    setEditing(fix as EditKind);
  };

  const hidePlate = (tenant as { hide_vehicle_registration?: boolean } | null)?.hide_vehicle_registration === true;
  const globalDeposit = !!rental?.deposit_charge_enabled || rental?.deposit_mode === "global";

  return (
    <FormatProvider currencyCode={currencyCode} distanceUnit={distanceUnit}>
      <AutoSkeleton loading={isLoading} className="min-w-0">
        <div key={isLoading ? "skeleton" : vehicleId} className={PAGE}>
          <VehicleHead
            name={[vehicle.year, vehicle.make, vehicle.model].filter(Boolean).join(" ")}
            plate={hidePlate ? null : vehicle.reg}
            status={status}
            onStatus={() => go(view.tab, "status")}
            menu={
              <VehicleMenu
                siteUrl={`${getSiteV2BaseUrl(tenantSlug)}/fleet`}
                onSite={reasons.length === 0}
                canRetire={canEdit && !retired}
                openWindow={(w) => go(view.tab, w)}
              />
            }
          />

          <VehicleProblems problems={problems} canFix={canFix} onFix={onFix} />

          {!isLoading && <FinishCar vehicle={vehicle} canFix={canFix} onEdit={setEditing} />}

          <Tabs value={view.tab} onValueChange={(t) => go(t as VehicleTab)} className="min-w-0 gap-5">
            <TabsList data-tour="vehicle-tabs" className="w-full group-data-[orientation=horizontal]/tabs:h-11 sm:max-w-md">
              {VEHICLE_TABS.map((t) => (
                <TabsTrigger key={t.id} value={t.id} className="dark:data-[state=active]:bg-foreground/15">
                  {t.label}
                </TabsTrigger>
              ))}
            </TabsList>

            <TabsContent value="details" className="min-w-0">
              <TabDetails
                vehicle={vehicle}
                canEdit={canEdit}
                canEditPrices={canEditPrices}
                onEdit={setEditing}
                fold={view.fold}
                photos={{ photos, onUpload: upload, onRemove: remove, onMakeCover: makeCover, isUploading }}
                deposit={Number(globalDeposit ? rental?.global_deposit_amount : vehicle.security_deposit) || 0}
                hidePlate={hidePlate}
                locations={locations}
                lockboxEnabled={!!rental?.lockbox_enabled}
                extras={
                  <ExtrasPrices
                    vehicleId={vehicleId}
                    dailyRate={Number(vehicle.daily_rent) || 0}
                    allExtras={extras}
                    vehicleExtras={vehicleExtras}
                    onAssignExtra={(extraId, price) => quiet(upsertVehicleExtraPrice({ extraId, price }))}
                    onRemoveExtra={(extraId) => quiet(removeVehicleExtraPrice(extraId))}
                    weekendPercent={Number(weekend?.weekend_surcharge_percent) || 0}
                    weekendDays={weekend?.weekend_days ?? [6, 0]}
                    holidays={holidays}
                    overrides={overrides}
                    onUpsertOverride={(o) => quiet(upsertOverride(o))}
                    onResetOverride={(ruleType, holidayId) => quiet(resetOverride({ ruleType, holidayId }))}
                    dayPrices={dayPrices}
                    onSetDayPrice={(date, price) => quiet(setPrices([{ date, price }]))}
                    onClearDayPrice={(date) => quiet(clearPrices([date]))}
                    readOnly={!canEditPrices}
                    pricesNote={canEdit && !canEditPrices ? "Only an admin can change prices." : undefined}
                  />
                }
                service={
                  <ServicePapers
                    vehicle={vehicle}
                    canEdit={canEdit}
                    onEdit={setEditing}
                    services={serviceRecords}
                    onDeleteService={(id) => deleteService(id)}
                    serviceInterval={serviceInterval}
                    nextServiceMileage={nextServiceMileage}
                    distToService={distToService}
                    files={files}
                    onUpload={(file) => uploadFile(file, { onSettled })}
                    onDownload={downloadFile}
                    onDeleteFile={(file) => deleteFile(file, { onSettled })}
                    isUploading={isUploadingFile}
                  />
                }
                google={
                  <VehicleSeoSection
                    vehicleId={vehicleId}
                    make={vehicle.make}
                    model={vehicle.model}
                    year={vehicle.year}
                    daily={Number(vehicle.daily_rent) || 0}
                    canEdit={canEdit}
                  />
                }
              />
            </TabsContent>

            <TabsContent value="bookings" className="min-w-0">
              <TabBookings
                vehicleId={vehicleId}
                rentals={rentals}
                blockedDates={blockedDates}
                paused={!!vehicle.is_paused}
                canEdit={canEdit && !retired}
                showAmounts={showMoney}
                openWindow={(w) => go("bookings", w)}
                onUnblock={deleteBlockedDate}
              />
            </TabsContent>

            <TabsContent value="money" className="min-w-0">
              <TabMoney
                vehicle={vehicle}
                pl={pl}
                showMoney={showMoney}
                daysOnHire={daysOnHire}
                usedWindow={USED_WINDOW_DAYS}
                canEdit={canEdit}
                canEditCost={canEdit && canEditPrices}
                onEditCost={() => setEditing("cost")}
                onUndoRetire={() => quiet(undoDisposal().then(afterRetire))}
                isRetiring={isDisposing}
              />
            </TabsContent>
          </Tabs>
        </div>
      </AutoSkeleton>

      {!isLoading && (
        <>
          <EditWindows
            kind={editing}
            onClose={() => setEditing(null)}
            vehicle={vehicle}
            save={patchNow}
            onLogService={(s) => addService(s)}
            settings={{
              depositMode: globalDeposit ? "global" : ((rental?.deposit_mode as "per_vehicle") ?? null),
              globalDeposit: rental?.global_deposit_amount ?? null,
              monthlyTierDays: Number(tenant?.monthly_tier_days) || 28,
              locations,
              lockboxEnabled: !!rental?.lockbox_enabled,
              lockboxCodeLength: rental?.lockbox_code_length ?? 4,
            }}
          />
          <VehicleWindows
            open={view.window}
            onClose={() => go(view.tab)}
            openWindow={(w) => go(w === "pause" ? "bookings" : view.tab, w)}
            vehicle={vehicle}
            canEdit={canEdit}
            status={status.label}
            reasons={reasons}
            canFix={canFix}
            onFix={onFix}
            events={events}
            eventsLoading={eventsLoading}
            blockedDates={blockedDates}
            onBlock={(from, to, reason) =>
              addBlockedDate({
                start_date: new Date(`${from}T00:00:00`),
                end_date: new Date(`${to}T00:00:00`),
                reason,
                vehicle_id: vehicleId,
              })
            }
            onPause={(reason) => patchNow({ is_paused: true, paused_reason: reason, paused_at: new Date().toISOString() })}
            onResume={() => patchNow({ is_paused: false, paused_reason: null, paused_at: null })}
            openRental={openRental}
            onRetire={(input) =>
              quiet(
                disposeVehicle(input).then(() => {
                  afterRetire();
                  go("money");
                }),
              )
            }
            isRetiring={isDisposing}
          />
        </>
      )}
    </FormatProvider>
  );
}
