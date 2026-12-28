"use client";

/**
 * Add a vehicle — the v2 dialog.
 *
 * Oct 6 2026: the same pattern as the add-customer dialog (customers-v2/
 * customer-form-dialog-v2.tsx) — a narrow dialog, one small idea per screen,
 * stacked and centred:
 *
 *   picture  →  what Trax is asking, in one line  →  exactly two rows of fields
 *
 *    1. Which car is it?        make, model, year, colour
 *    2. Plate and VIN           plate, VIN, fuel
 *    3. How you got it          bought / financed, date, price or contract total
 *    4. What you charge         day, week, month (Trax's price under each), pre-auth
 *    5. How far they can drive  miles per day / week / month, extra mile rate
 *    6. When it's bookable      by the day / week / month, pickup location
 *    7. Keeping it legal        inspection, registration, warranty start / end
 *    8. Paperwork and security  logbook, service plan, tracker, immobilizer
 *    9. Keys and notes          spare key, who holds it, key notes, security notes
 *   10. On your booking site    the description customers read
 *   11. Photos                  at least one, the first is the cover
 *
 * ONE LAYOUT RULE for every screen: the same picture size, a line reserved for
 * two lines of text, and EXACTLY TWO ROWS of fields in a two-column grid — a
 * lone field spans the row, a group that needs more becomes another screen.
 * Every screen is the same height; nothing jumps, scrolls or slides under the
 * footer.
 *
 * SAVES EXACTLY LIKE v1's `AddVehicleDialog` (components/vehicles/
 * add-vehicle-dialog.tsx, untouched): the same schema
 * (`addVehicleDialogSchema`), the same `vehicles` insert with the finance
 * mapping, the same photo upload into `vehicle-photos` + `vehicle_photos`, the
 * same Inspection / Registration reminders, the same audit log entry, the same
 * duplicate-plate message and the same cache keys. Only the presentation is new.
 */

import { useRef, useState, type ComponentType } from "react";
import { useForm, type FieldPath } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { ArrowRight, Plus } from "lucide-react";
import { useRouter } from "next/navigation";

import { supabase } from "@/integrations/supabase/client";
import { confirmAccountFirst } from "@/lib/verify-account-gate";
import { useAuthStore } from "@/stores/auth-store";
import { useToast } from "@/hooks/use-toast";
import { useTenant } from "@/contexts/TenantContext";
import { usePickupLocations } from "@/hooks/use-pickup-locations";
import { useRentalSettings } from "@/hooks/use-rental-settings";
import { depositIsCompanyWide } from "@/lib/handover-money";
import { useAuditLog } from "@/hooks/use-audit-log";
import { useAuditLogOnOpen } from "@/hooks/use-audit-log-on-open";
import { cn } from "@/lib/utils";
import { parseLocalDate } from "@/lib/date-utils";
import { getCurrencySymbol, type DistanceUnit } from "@/lib/format-utils";
import { financeColumnsForContractTotal, notReadyToRentReasons } from "@/lib/vehicle-utils";
import { acquisitionCostIssue, addVehicleDialogSchema, type AddVehicleDialogFormValues } from "@/client-schemas/vehicles/add-vehicle-dialog";
import { Button } from "@/components/ui-v2/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger, PHONE_SCREEN_DIALOG } from "@/components/ui-v2/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui-v2/select";
import { useTraxPrice } from "@/hooks/use-trax-price";
import { TraxIcon } from "@/components/trax/trax-glyph";
import { Cell, CONTROL, FORM_DIALOG_WASH, Segmented, StepFooter, ToggleTile, TWINKLE_CSS } from "@/components/shared/form-grid-v2";
import {
  AddVehicleAddedArt,
  AddVehicleBookingArt,
  AddVehicleCarArt,
  AddVehicleKeysArt,
  AddVehicleListingArt,
  AddVehicleMilesArt,
  AddVehicleOwnedArt,
  AddVehiclePapersArt,
  AddVehiclePhotosArt,
  AddVehiclePlateArt,
  AddVehicleRatesArt,
  AddVehicleUpkeepArt,
} from "@/components/illustrations-v2/scenes/add-vehicle";
import { VehiclePhotosPickerV2 } from "@/components/vehicles-v2/vehicle-photos-picker-v2";
import { looksLikeImage } from "@/components/vehicles-v2/kit";
import { plateTaken } from "@/components/vehicles-v2/plate-taken";
import { plateTakenText } from "@/components/vehicles-v2/vehicle-rules";
import { BonzahDateField } from "@/app/(dashboard)/integrations/_panels/bonzah-date-field";
import { DevAutofillButton } from "@/components/dev/dev-autofill-button";
import { randomVehicle, sampleCarPhotos, samplePhoto } from "@/lib/dev-autofill";

type Values = AddVehicleDialogFormValues;

/* ─────────────────────────────── the screens ─────────────────────────────── */

type Step = {
  /** Short name, for the step dots' tooltip. */
  name: string;
  art: ComponentType<{ className?: string }>;
  title: string;
  line: string | ((unit: DistanceUnit) => string);
  fields: FieldPath<Values>[];
};

const STEPS: Step[] = [
  {
    name: "The car",
    art: AddVehicleCarArt,
    title: "Which car is it?",
    line: "The basics first. I'll use them to suggest what to charge for it.",
    fields: ["make", "model", "year", "colour"],
  },
  {
    name: "Plate and VIN",
    art: AddVehiclePlateArt,
    title: "Its plate and VIN",
    line: "The plate is how I tell your cars apart. The VIN can wait if you don't have it.",
    fields: ["reg", "vin", "fuel_type"],
  },
  {
    name: "How you got it",
    art: AddVehicleOwnedArt,
    title: "How did you get it?",
    line: "Bought or financed. I count what it cost you against what it earns.",
    fields: ["acquisition_type", "acquisition_date", "purchase_price", "contract_total"],
  },
  {
    name: "Rates",
    art: AddVehicleRatesArt,
    title: "What do you charge?",
    line: "I check the market for this car and suggest a price under each rate.",
    fields: ["daily_rent", "weekly_rent", "monthly_rent", "security_deposit"],
  },
  {
    name: "Mileage",
    art: AddVehicleMilesArt,
    title: "How far can they drive?",
    line: (unit) => `Leave a box empty for unlimited ${unit === "km" ? "km" : "miles"}. I charge the extra rate for anything over.`,
    fields: ["daily_mileage", "weekly_mileage", "monthly_mileage", "excess_mileage_rate"],
  },
  {
    name: "Booking",
    art: AddVehicleBookingArt,
    title: "When can they book it?",
    line: "Choose the rental lengths you offer, and where they pick it up.",
    fields: ["available_daily", "available_weekly", "available_monthly", "pickup_location_id"],
  },
  {
    name: "Due dates",
    art: AddVehicleUpkeepArt,
    title: "Keeping it on the road",
    line: "I'll remind you before the inspection or registration is due.",
    fields: ["mot_due_date", "tax_due_date", "warranty_start_date", "warranty_end_date"],
  },
  {
    name: "Paperwork",
    art: AddVehiclePapersArt,
    title: "Paperwork and security",
    line: "What comes with the car, and what keeps it safe.",
    fields: ["has_logbook", "has_service_plan", "has_tracker", "has_remote_immobiliser"],
  },
  {
    name: "Keys",
    art: AddVehicleKeysArt,
    title: "Keys and notes",
    line: "If there's a spare key, tell me who holds it.",
    fields: ["has_spare_key", "spare_key_holder", "spare_key_notes", "security_notes"],
  },
  {
    name: "Listing",
    art: AddVehicleListingArt,
    title: "On your booking site",
    line: "A line or two customers read before they book. Optional.",
    fields: ["description"],
  },
  {
    name: "Photos",
    art: AddVehiclePhotosArt,
    title: "Show it off",
    line: "Add at least one photo. The first is the cover on your booking site.",
    fields: [],
  },
];

/**
 * Trax's market price for a rate, in ONE line under the field: "Trax suggests
 * $50/day · Use". The full card (seasonal markups, the "Why?") lives on the
 * vehicle's own page; here it would push the row out of the grid.
 */
function TraxHint({
  tier,
  make,
  model,
  year,
  current,
  currency,
  onUse,
}: {
  tier: "daily" | "weekly" | "monthly";
  make?: string;
  model?: string;
  year?: number;
  current?: number;
  currency: string;
  onUse: (price: number) => void;
}) {
  const { data, isLoading, isError } = useTraxPrice({ tier, make, model, year });
  const unit = tier === "daily" ? "day" : tier === "weekly" ? "week" : "month";
  if (!make?.trim() || !model?.trim()) return null;
  if (isLoading)
    return (
      <span className="inline-flex items-center gap-1">
        <TraxIcon size={12} /> Trax is checking the market…
      </span>
    );
  const price = data?.suggested_price;
  // Say so rather than leave a blank: the screen has just promised a price here.
  if (isError) return <span>Trax couldn't check the market just now</span>;
  if (!price) return <span>Not enough similar cars for a Trax price yet</span>;
  const rounded = Math.round(price);
  return (
    <span className="inline-flex items-center gap-1">
      <TraxIcon size={12} />
      Trax suggests{" "}
      <span className="font-medium text-foreground">
        {currency}
        {rounded.toLocaleString()}/{unit}
      </span>
      {current !== rounded && (
        <>
          {" "}·{" "}
          <button
            type="button"
            onClick={() => onUse(rounded)}
            className="font-medium text-primary hover:underline dark:text-[hsl(var(--v2-link,var(--primary)))]"
          >
            Use
          </button>
        </>
      )}
    </span>
  );
}

/* ──────────────────────────────── the dialog ─────────────────────────────── */

export function AddVehicleDialogV2({ open, onOpenChange }: { open?: boolean; onOpenChange?: (o: boolean) => void }) {
  const [isOpen, setIsOpen] = useState(false);
  const currentOpen = open !== undefined ? open : isOpen;
  const setOpen = (o: boolean) => (onOpenChange ? onOpenChange(o) : setIsOpen(o));

  const [step, setStep] = useState(0);
  // After a save: the "it's in your fleet" screen, in the same frame.
  const [added, setAdded] = useState<{ id: string; name: string; reg: string; notReady: string[] } | null>(null);
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [photos, setPhotos] = useState<{ file: File; url: string }[]>([]);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { tenant } = useTenant();
  const { activeLocations } = usePickupLocations();

  // feat-022 (Ghulam, 11 Dec): a company can't have more cars than its plan
  // allows. The database refuses the insert (vehicles_enforce_plan_limit);
  // this only says so before anyone fills in eleven steps. Same counting rule:
  // Sold and Disposed cars don't count. No limit found = no warning.
  const planLimit = useQuery({
    queryKey: ["vehicle-plan-limit", tenant?.id],
    enabled: !!tenant?.id && currentOpen,
    staleTime: 0,
    queryFn: async () => {
      const { data: limit, error } = await (supabase as any).rpc("vehicle_plan_limit", { p_tenant_id: tenant!.id });
      if (error || limit == null) return null;
      const { count } = await supabase
        .from("vehicles")
        .select("id", { count: "exact", head: true })
        .eq("tenant_id", tenant!.id)
        .or("is_disposed.is.null,is_disposed.eq.false")
        .or("status.is.null,status.not.in.(Sold,Disposed)");
      return { limit: Number(limit), count: count ?? 0 };
    },
  });
  const atPlanLimit = !!planLimit.data && planLimit.data.count >= planLimit.data.limit;
  const { logAction } = useAuditLog();
  const currency = getCurrencySymbol(tenant?.currency_code || "USD");
  const distanceUnit: DistanceUnit = tenant?.distance_unit === "km" ? "km" : "miles";
  const distanceTitle = distanceUnit === "km" ? "Km" : "Miles";
  const distanceOne = distanceUnit === "km" ? "km" : "mile";

  useAuditLogOnOpen({
    open: currentOpen,
    action: "vehicle_form_dialog_shown",
    entityType: "vehicle",
    entityId: "new",
    details: { mode: "create" },
  });

  const form = useForm<Values>({
    resolver: zodResolver(addVehicleDialogSchema),
    mode: "onSubmit",
    reValidateMode: "onChange",
    defaultValues: {
      reg: "",
      vin: "",
      make: "",
      model: "",
      colour: "",
      fuel_type: "Petrol",
      acquisition_date: new Date(),
      acquisition_type: "Purchase",
      has_logbook: false,
      has_service_plan: false,
      has_spare_key: false,
      spare_key_notes: "",
      has_tracker: false,
      has_remote_immobiliser: false,
      security_notes: "",
      description: "",
      available_daily: true,
      available_weekly: true,
      available_monthly: true,
      pickup_location_id: "",
    },
  });

  /* One company-wide deposit means a figure typed here is never used, so the box
     shows that amount and takes no typing, as on the car's own Rates tab (feat-034). */
  const { settings: rentalSettings } = useRentalSettings();
  const companyDeposit = depositIsCompanyWide(rentalSettings);
  const companyDepositAmount =
    rentalSettings?.security_deposit_enabled === false ? 0 : Number(rentalSettings?.global_deposit_amount) || 0;

  const v = form.watch();
  const errors = form.formState.errors;
  const err = (k: FieldPath<Values>) => (errors as Record<string, { message?: string } | undefined>)[k]?.message;
  const set = (k: FieldPath<Values>, value: unknown) =>
    form.setValue(k, value as never, { shouldDirty: true, shouldValidate: !!err(k) });

  /** A number input bound to the form: empty is `undefined`, never 0 or NaN. */
  const num = (k: FieldPath<Values>, opts: { placeholder?: string; step?: string; prefix?: string } = {}) => (
    <div className="relative">
      {opts.prefix && (
        <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">{opts.prefix}</span>
      )}
      <input
        type="number"
        inputMode="decimal"
        step={opts.step ?? "any"}
        min={0}
        value={(v[k] as number | undefined) ?? ""}
        placeholder={opts.placeholder}
        aria-invalid={!!err(k) || undefined}
        onChange={(e) => set(k, e.target.value === "" ? undefined : Number(e.target.value))}
        className={cn(CONTROL, opts.prefix && "pl-8", "[appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none")}
      />
    </div>
  );
  const text = (k: FieldPath<Values>, placeholder: string, extra?: { upper?: boolean }) => (
    <input
      value={(v[k] as string | undefined) ?? ""}
      placeholder={placeholder}
      aria-invalid={!!err(k) || undefined}
      onChange={(e) => set(k, extra?.upper ? e.target.value.toUpperCase() : e.target.value)}
      className={cn(CONTROL, extra?.upper && "[&:not(:placeholder-shown)]:font-mono [&:not(:placeholder-shown)]:tracking-wide")}
      autoComplete="off"
    />
  );
  const date = (k: FieldPath<Values>) => {
    const d = v[k] as Date | undefined;
    return (
      <BonzahDateField
        value={d ? format(d, "yyyy-MM-dd") : ""}
        invalid={!!err(k)}
        triggerClassName={CONTROL}
        onChange={(s) => set(k, s ? parseLocalDate(s) : undefined)}
      />
    );
  };

  const reset = () => {
    form.reset();
    setStep(0);
    photos.forEach((p) => URL.revokeObjectURL(p.url));
    setPhotos([]);
    setPhotoError(null);
    if (fileRef.current) fileRef.current.value = "";
  };

  /** Developer autofill (Northwind only — see lib/dev-autofill.ts): every
   *  field, and a fresh set of 3–5 demo car photos in place of whatever is there. */
  const autofill = async () => {
    const { values, hex } = randomVehicle(activeLocations.map((l) => l.id));
    for (const [k, val] of Object.entries(values)) {
      form.setValue(k as FieldPath<Values>, val as never, { shouldDirty: true });
    }
    form.clearErrors();
    let files = await sampleCarPhotos();
    if (files.length === 0) {
      const drawn = await samplePhoto(`${values.make} ${values.model}`, hex);
      files = drawn ? [drawn] : [];
    }
    if (files.length) {
      photos.forEach((p) => URL.revokeObjectURL(p.url));
      setPhotos(files.map((file) => ({ file, url: URL.createObjectURL(file) })));
      setPhotoError(null);
    }
  };

  /* ── navigation ─────────────────────────────────────────────────────── */

  const next = async () => {
    const ok = await form.trigger(STEPS[step].fields);
    if (!ok) return;
    // Said here, not after the last screen.
    if (STEPS[step].fields.includes("reg")) {
      const reg = form.getValues("reg");
      if (await plateTaken(tenant?.id, reg)) {
        form.setError("reg", { type: "custom", message: plateTakenText(reg) });
        return;
      }
    }
    // trigger() can't see this rule yet: the rates are still empty on this
    // screen, and zod skips the cross-field checks until they are filled.
    // Same for the hire lengths: refuse leaving this screen with all three off.
    if (STEPS[step].fields.includes("available_daily")) {
      const v = form.getValues();
      if (v.available_daily === false && v.available_weekly === false && v.available_monthly === false) {
        form.setError("available_daily", {
          type: "custom",
          message: "Switch on at least one of day, week or month, or the car can't be booked",
        });
        return;
      }
      form.clearErrors("available_daily");
    }
    if (STEPS[step].fields.includes("purchase_price")) {
      const issue = acquisitionCostIssue(form.getValues());
      if (issue) {
        form.setError(issue.field, { type: "custom", message: issue.message });
        return;
      }
    }
    setStep((s) => Math.min(s + 1, STEPS.length - 1));
  };

  const addPhotos = async (files: FileList | null) => {
    if (!files) return;
    const picked: { file: File; url: string }[] = [];
    for (const f of Array.from(files)) {
      // The browser's type comes from the file NAME, so a text file renamed
      // .jpg passed and was stored as a broken photo. Read the first bytes.
      if (!f.type.startsWith("image/") || !(await looksLikeImage(f))) {
        setPhotoError(`${f.name} isn't an image.`);
        continue;
      }
      if (f.size > 5 * 1024 * 1024) {
        setPhotoError(`${f.name} is over 5 MB.`);
        continue;
      }
      picked.push({ file: f, url: URL.createObjectURL(f) });
    }
    if (picked.length) setPhotoError(null);
    setPhotos((p) => [...p, ...picked]);
  };

  /* ── save (v1's, step for step) ──────────────────────────────────────── */

  const save = form.handleSubmit(
    async (data) => {
      if (photos.length === 0) {
        setPhotoError("Add at least one photo of the car.");
        return;
      }
      setLoading(true);
      try {
        // A new owner confirms their email and picks a password before the first save.
        if (!(await confirmAccountFirst(useAuthStore.getState().user, "vehicle"))) return;
        const reg = data.reg.toUpperCase().trim();
        const vehicleData: Record<string, unknown> = {
          reg,
          vin: data.vin ? data.vin.toUpperCase() : null,
          make: data.make,
          model: data.model,
          year: data.year,
          colour: data.colour,
          fuel_type: data.fuel_type,
          acquisition_type: data.acquisition_type,
          acquisition_date: format(data.acquisition_date, "yyyy-MM-dd"),
          daily_rent: data.daily_rent,
          weekly_rent: data.weekly_rent,
          monthly_rent: data.monthly_rent,
          mot_due_date: data.mot_due_date ? format(data.mot_due_date, "yyyy-MM-dd") : undefined,
          tax_due_date: data.tax_due_date ? format(data.tax_due_date, "yyyy-MM-dd") : undefined,
          warranty_start_date: data.warranty_start_date ? format(data.warranty_start_date, "yyyy-MM-dd") : undefined,
          warranty_end_date: data.warranty_end_date ? format(data.warranty_end_date, "yyyy-MM-dd") : undefined,
          has_logbook: data.has_logbook,
          has_service_plan: data.has_service_plan,
          has_spare_key: data.has_spare_key,
          spare_key_holder: data.has_spare_key ? data.spare_key_holder : null,
          spare_key_notes: data.has_spare_key ? data.spare_key_notes : null,
          has_tracker: data.has_tracker,
          has_remote_immobiliser: data.has_remote_immobiliser,
          security_notes: data.security_notes || null,
          description: data.description || null,
          security_deposit: companyDeposit ? null : data.security_deposit || null,
          daily_mileage: data.daily_mileage || null,
          weekly_mileage: data.weekly_mileage || null,
          monthly_mileage: data.monthly_mileage || null,
          excess_mileage_rate: data.excess_mileage_rate || null,
          available_daily: data.available_daily,
          available_weekly: data.available_weekly,
          available_monthly: data.available_monthly,
          pickup_location_id: data.pickup_location_id || null,
        };
        if (data.acquisition_type === "Purchase") {
          vehicleData.purchase_price = data.purchase_price;
        } else {
          Object.assign(vehicleData, financeColumnsForContractTotal(data.contract_total));
        }

        const { data: inserted, error } = await supabase
          .from("vehicles")
          .insert({ ...vehicleData, tenant_id: tenant?.id || null } as never)
          .select()
          .single();
        if (error) throw error;

        if (inserted?.id) {
          logAction({
            action: "vehicle_created",
            entityType: "vehicle",
            entityId: inserted.id,
            details: { reg, make: data.make, model: data.model },
          });
        }

        // Photos — same bucket, table and naming as v1.
        let uploaded = 0;
        let cover: string | null = null;
        for (let i = 0; i < photos.length; i++) {
          const file = photos[i].file;
          const path = `${inserted.id}-${Date.now()}-${i}.${file.name.split(".").pop()}`;
          const { error: upErr } = await supabase.storage.from("vehicle-photos").upload(path, file);
          if (upErr) continue;
          const {
            data: { publicUrl },
          } = supabase.storage.from("vehicle-photos").getPublicUrl(path);
          const { error: rowErr } = await supabase
            .from("vehicle_photos")
            .insert({ vehicle_id: inserted.id, photo_url: publicUrl, display_order: i, tenant_id: tenant?.id || null });
          if (rowErr) {
            await supabase.storage.from("vehicle-photos").remove([path]);
            continue;
          }
          uploaded++;
          cover ??= publicUrl;
        }
        // The rentals calendar, the car picker and the website's own list read the cover from the car.
        if (cover) await supabase.from("vehicles").update({ photo_url: cover }).eq("id", inserted.id).eq("tenant_id", tenant!.id);
        if (uploaded < photos.length) {
          toast({
            title: uploaded === 0 ? "Photo upload warning" : "Some photos didn't upload",
            description:
              uploaded === 0
                ? "The car was added, but its photos didn't upload. You can add them from the vehicle's page."
                : `Added with ${uploaded} of ${photos.length} photos.`,
          });
        }

        // Inspection / Registration reminders — v1's rules, unchanged.
        const today = format(new Date(), "yyyy-MM-dd");
        const remind = async (due: Date, kind: "MOT" | "TAX") => {
          const days = Math.ceil((new Date(due).getTime() - Date.now()) / 86_400_000);
          const code = days <= 0 ? `${kind}_0D` : days <= 7 ? `${kind}_7D` : days <= 14 ? `${kind}_14D` : `${kind}_30D`;
          const severity = days <= 0 ? "critical" : days <= 7 ? "warning" : "info";
          const dueStr = format(due, "yyyy-MM-dd");
          const what = kind === "MOT" ? "Inspection" : "Registration";
          try {
            await supabase.from("reminders").insert({
              rule_code: code,
              object_type: "Vehicle",
              object_id: inserted.id,
              title: `${what} due soon — ${reg} (${days > 0 ? `${days} days` : "overdue"})`,
              message:
                kind === "MOT"
                  ? `Inspection for ${reg} (${data.make} ${data.model}) due on ${dueStr}. Please schedule inspection.`
                  : `Registration for ${reg} (${data.make} ${data.model}) due on ${dueStr}. Please renew.`,
              due_on: dueStr,
              remind_on: today,
              severity,
              context: { vehicle_id: inserted.id, reg, make: data.make, model: data.model, due_date: dueStr, days_until: Math.max(0, days) },
              status: "pending",
              tenant_id: tenant?.id || null,
            } as never);
          } catch {
            /* a missing reminder never blocks the car */
          }
        };
        if (data.mot_due_date) await remind(data.mot_due_date, "MOT");
        if (data.tax_due_date) await remind(data.tax_due_date, "TAX");

        reset();
        setAdded({ id: inserted.id, name: `${data.make} ${data.model}`, reg, notReady: notReadyToRentReasons(data) });
        // The dashboard checklist and fleet card, and the New Rental car picker,
        // count cars too — refresh them so the new car shows at once.
        for (const key of ["reminders", "reminder-stats", "vehicles-list", "vehicles-pl", "vehicle-count", "vehicle-pl-entries", "onboarding-call", "setup-guide", "fleet-week", "busy-days", "dashboard-kpis", "swap-vehicle-candidates", "vehicle-picker-look-v2", "vehicle-plan-limit"]) {
          queryClient.invalidateQueries({ queryKey: [key] });
        }
      } catch (error: any) {
        const dup = `${error?.message ?? ""} ${error?.details ?? ""}`;
        const message =
          error?.code === "23505" && dup.includes("vehicles_reg_key")
            ? `You already have a vehicle with plate '${data.reg}'. It's in your vehicles list.`
            : error?.code === "23505"
              ? "This plate is already in use. Check it and try again."
              : error?.message || "Couldn't add the vehicle. Please try again.";
        toast({ title: "Couldn't add the vehicle", description: message, variant: "destructive" });
      } finally {
        setLoading(false);
      }
    },
    // A field on an earlier screen failed: go to the first screen holding one.
    (errs) => {
      const first = STEPS.findIndex((s) => s.fields.some((f) => f in errs));
      if (first >= 0) setStep(first);
    },
  );

  const last = step === STEPS.length - 1;
  const screen = STEPS[step];
  const screenLine = typeof screen.line === "function" ? screen.line(distanceUnit) : screen.line;
  const selectTrigger = cn(CONTROL, "data-[size=default]:h-11");

  /* ── render ────────────────────────────────────────────────────────────── */

  return (
    <Dialog
      open={currentOpen}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) {
          setStep(0);
          setAdded(null);
        }
      }}
    >
      {open === undefined && (
        <DialogTrigger asChild>
          <Button className="bg-gradient-primary text-primary-foreground hover:opacity-90">
            <Plus className="size-4" />
            Add Vehicle
          </Button>
        </DialogTrigger>
      )}
      <DialogContent
        data-tour="add-vehicle-dialog"
        className={cn("gap-0 overflow-hidden p-0 sm:max-w-[720px]", PHONE_SCREEN_DIALOG)}
        style={FORM_DIALOG_WASH}
        showCloseButton={false}
        // Open on the first field to type in, not on the first button —
        // focusing the first toggle drew a focus ring round it.
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          (e.currentTarget as HTMLElement | null)?.querySelector<HTMLInputElement>("input:not([type=hidden]):not([type=file])")?.focus();
        }}
      >
        <DialogTitle className="sr-only">Add a vehicle</DialogTitle>
        <DialogDescription className="sr-only">{added ? `${added.name} added` : screen.title}</DialogDescription>

        {atPlanLimit && !added ? (
          /* At the plan's car limit: say so now, not after eleven steps. */
          <div className="flex flex-col max-sm:min-h-0 max-sm:flex-1">
            <div className="flex h-[500px] flex-col items-center justify-center px-10 text-center max-sm:h-auto max-sm:min-h-0 max-sm:flex-1 max-sm:px-5">
              <h3 className="text-2xl font-medium text-foreground [text-wrap:balance]">You've reached your plan's car limit.</h3>
              <p className="mx-auto mt-2 max-w-[26rem] text-sm leading-relaxed text-muted-foreground [text-wrap:balance]">
                {`Your plan allows ${planLimit.data!.limit} cars and you have ${planLimit.data!.count}. Upgrade your plan to add more, or mark a car you no longer rent as sold.`}
              </p>
            </div>
            <div className="flex items-center justify-between gap-4 px-8 py-4 max-sm:shrink-0 max-sm:px-4">
              <Button type="button" variant="outline" className="h-10 rounded-full px-5" onClick={() => setOpen(false)}>
                Close
              </Button>
              <Button
                type="button"
                className="h-10 rounded-full px-5"
                onClick={() => {
                  setOpen(false);
                  router.push("/subscription");
                }}
              >
                Upgrade plan <ArrowRight className="size-4" />
              </Button>
            </div>
          </div>
        ) : added ? (
          /* Done: the car is in. A moment of it, then where to next. */
          <div className="flex flex-col max-sm:min-h-0 max-sm:flex-1">
            <style>{TWINKLE_CSS}</style>
            <div className="flex h-[500px] flex-col items-center justify-center px-10 text-center max-sm:h-auto max-sm:min-h-0 max-sm:flex-1 max-sm:overflow-y-auto max-sm:px-5">
              <div className="w-full max-w-[320px] duration-200 ease-out animate-in fade-in-0 slide-in-from-bottom-3 motion-reduce:animate-none">
                <AddVehicleAddedArt />
              </div>
              <div className="duration-200 ease-out animate-in fade-in-0 slide-in-from-bottom-3 [animation-delay:120ms] [animation-fill-mode:both] motion-reduce:animate-none">
                <h3 className="mt-6 text-2xl font-medium text-foreground [text-wrap:balance]">{added.name} is in your fleet.</h3>
                <p className="mx-auto mt-2 max-w-[26rem] text-sm leading-relaxed text-muted-foreground [text-wrap:balance]">
                  {added.notReady.length > 0
                    ? `${added.reg} is saved, but it isn't ready to rent yet: it has ${added.notReady.join(" and ")}. Open it to finish.`
                    : `${added.reg} is ready to rent, with its rates and photos saved. Open it to fine-tune anything.`}
                </p>
              </div>
            </div>
            <div className="flex items-center justify-between gap-4 px-8 py-4 max-sm:shrink-0 max-sm:px-4">
              <Button type="button" variant="outline" className="h-10 rounded-full px-5" onClick={() => setAdded(null)}>
                <Plus className="size-4" /> Add another
              </Button>
              <Button
                type="button"
                className="h-10 rounded-full px-5"
                onClick={() => {
                  const id = added.id;
                  setAdded(null);
                  setOpen(false);
                  router.push(`/vehicles/${id}`);
                }}
              >
                Open it <ArrowRight className="size-4" />
              </Button>
            </div>
          </div>
        ) : (
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (last) void save();
            else void next();
          }}
          className="flex flex-col max-sm:min-h-0 max-sm:flex-1"
        >
          <DevAutofillButton onFill={() => void autofill()} />
          {/* One screen: picture, what Trax is asking, two rows of fields.
              Same height on every step, so nothing jumps and nothing scrolls. */}
          <div
            key={step}
            className="flex h-[500px] flex-col items-center overflow-hidden px-10 pt-8 max-sm:h-auto max-sm:min-h-0 max-sm:flex-1 max-sm:overflow-y-auto max-sm:px-4 max-sm:pt-6 duration-200 ease-out animate-in fade-in-0 slide-in-from-bottom-3 motion-reduce:animate-none"
          >
            <screen.art className="max-w-[280px]" />
            <h3 className="mt-4 text-center text-xl font-medium leading-snug text-foreground [text-wrap:balance]">{screen.title}</h3>
            <p className="mx-auto mt-1.5 min-h-[2lh] max-w-[24rem] text-center text-sm leading-relaxed text-muted-foreground [text-wrap:balance]">
              {screenLine}
            </p>

            <div data-tour="add-vehicle-fields" className="mt-5 grid w-full grid-cols-2 gap-x-5 gap-y-1">
              {step === 0 && (
                <>
                  <Cell label="Make" required error={err("make")}>{text("make", "e.g. Toyota")}</Cell>
                  <Cell label="Model" required error={err("model")}>{text("model", "e.g. Corolla")}</Cell>
                  <Cell label="Year" required error={err("year")}>{num("year", { placeholder: String(new Date().getFullYear()), step: "1" })}</Cell>
                  <Cell label="Color" required error={err("colour")}>{text("colour", "e.g. Pearl White")}</Cell>
                </>
              )}

              {step === 1 && (
                <>
                  <Cell label="License plate" required error={err("reg")}>{text("reg", "e.g. 7KX 204", { upper: true })}</Cell>
                  <Cell label="VIN" error={err("vin")} hint="17 characters, optional">{text("vin", "Vehicle identification no.", { upper: true })}</Cell>
                  <Cell label="Fuel" required className="col-span-2" error={err("fuel_type")}>
                    <Segmented
                      value={v.fuel_type}
                      options={[
                        { value: "Petrol", label: "Gas" },
                        { value: "Diesel", label: "Diesel" },
                        { value: "Hybrid", label: "Hybrid" },
                        { value: "Electric", label: "Electric" },
                      ]}
                      onChange={(x) => set("fuel_type", x)}
                    />
                  </Cell>
                </>
              )}

              {step === 2 && (
                <>
                  <Cell label="How you got it" error={err("acquisition_type")}>
                    <Segmented
                      value={v.acquisition_type}
                      options={[
                        { value: "Purchase", label: "Bought" },
                        { value: "Finance", label: "Financed" },
                      ]}
                      onChange={(t) => set("acquisition_type", t)}
                    />
                  </Cell>
                  <Cell label={v.acquisition_type === "Finance" ? "Finance start date" : "Date bought"} required error={err("acquisition_date")}>
                    {date("acquisition_date")}
                  </Cell>
                  {v.acquisition_type === "Finance" ? (
                    <Cell label="Contract total" required className="col-span-2" error={err("contract_total")}>
                      {num("contract_total", { placeholder: "0.00", prefix: currency })}
                    </Cell>
                  ) : (
                    <Cell label="Purchase price" required className="col-span-2" error={err("purchase_price")}>
                      {num("purchase_price", { placeholder: "0.00", prefix: currency })}
                    </Cell>
                  )}
                </>
              )}

              {step === 3 && (
                <>
                  {(
                    [
                      ["daily_rent", "Daily rate", "daily"],
                      ["weekly_rent", "Weekly rate", "weekly"],
                      ["monthly_rent", "Monthly rate", "monthly"],
                    ] as const
                  ).map(([k, label, tier]) => (
                    <Cell
                      key={k}
                      label={label}
                      required
                      error={err(k)}
                      hint={
                        <TraxHint
                          tier={tier}
                          make={v.make}
                          model={v.model}
                          year={Number(v.year) || undefined}
                          current={Number(v[k]) || undefined}
                          currency={currency}
                          onUse={(price) => set(k, price)}
                        />
                      }
                    >
                      {num(k, { placeholder: "0.00", prefix: currency })}
                    </Cell>
                  ))}
                  <Cell
                    label="Pre-authorization"
                    error={companyDeposit ? undefined : err("security_deposit")}
                    hint={companyDeposit ? "One amount for every car. Change it in Settings." : "Held on the card, not charged"}
                  >
                    {companyDeposit ? (
                      <div className="relative">
                        <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">{currency}</span>
                        <input
                          value={companyDepositAmount.toFixed(2)}
                          disabled
                          aria-label="Pre-authorization, set for every car in Settings"
                          className={cn(CONTROL, "cursor-not-allowed pl-8 opacity-60")}
                        />
                      </div>
                    ) : (
                      num("security_deposit", { placeholder: "0.00", prefix: currency })
                    )}
                  </Cell>
                </>
              )}

              {step === 4 && (
                <>
                  <Cell label={`${distanceTitle} included / day`} error={err("daily_mileage")}>{num("daily_mileage", { placeholder: "Unlimited", step: "1" })}</Cell>
                  <Cell label={`${distanceTitle} included / week`} error={err("weekly_mileage")}>{num("weekly_mileage", { placeholder: "Unlimited", step: "1" })}</Cell>
                  <Cell label={`${distanceTitle} included / month`} error={err("monthly_mileage")}>{num("monthly_mileage", { placeholder: "Unlimited", step: "1" })}</Cell>
                  <Cell label={`Extra ${distanceOne} rate`} error={err("excess_mileage_rate")} hint={`Per ${distanceOne} over the allowance`}>
                    {num("excess_mileage_rate", { placeholder: "0.00", prefix: currency, step: "0.01" })}
                  </Cell>
                </>
              )}

              {step === 5 && (
                <>
                  <Cell label="Book by the day" error={err("available_daily")}>
                    <ToggleTile label="Book by the day" checked={v.available_daily !== false} onChange={(x) => set("available_daily", x)} />
                  </Cell>
                  <Cell label="Book by the week">
                    <ToggleTile label="Book by the week" checked={v.available_weekly !== false} onChange={(x) => set("available_weekly", x)} />
                  </Cell>
                  <Cell label="Book by the month">
                    <ToggleTile label="Book by the month" checked={v.available_monthly !== false} onChange={(x) => set("available_monthly", x)} />
                  </Cell>
                  <Cell label="Pickup location">
                    <Select value={v.pickup_location_id || "__any__"} onValueChange={(x) => set("pickup_location_id", x === "__any__" ? "" : x)}>
                      <SelectTrigger className={selectTrigger}>
                        <SelectValue placeholder="Any location" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__any__">Any location</SelectItem>
                        {activeLocations.map((l) => (
                          <SelectItem key={l.id} value={l.id}>
                            {l.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Cell>
                </>
              )}

              {step === 6 && (
                <>
                  <Cell label="Inspection due" error={err("mot_due_date")}>{date("mot_due_date")}</Cell>
                  <Cell label="Registration due" error={err("tax_due_date")}>{date("tax_due_date")}</Cell>
                  <Cell label="Warranty starts" error={err("warranty_start_date")}>{date("warranty_start_date")}</Cell>
                  <Cell label="Warranty ends" error={err("warranty_end_date")}>{date("warranty_end_date")}</Cell>
                </>
              )}

              {step === 7 && (
                <>
                  <Cell label="Title">
                    <ToggleTile label="Title on file" checked={!!v.has_logbook} onChange={(x) => set("has_logbook", x)} />
                  </Cell>
                  <Cell label="Service plan">
                    <ToggleTile label="Has a service plan" checked={!!v.has_service_plan} onChange={(x) => set("has_service_plan", x)} />
                  </Cell>
                  <Cell label="Tracker">
                    <ToggleTile label="Has a tracker" checked={!!v.has_tracker} onChange={(x) => set("has_tracker", x)} />
                  </Cell>
                  <Cell label="Remote immobilizer">
                    <ToggleTile label="Remote immobilizer" checked={!!v.has_remote_immobiliser} onChange={(x) => set("has_remote_immobiliser", x)} />
                  </Cell>
                </>
              )}

              {step === 8 && (
                <>
                  <Cell label="Spare key">
                    <ToggleTile
                      label="Spare key"
                      checked={!!v.has_spare_key}
                      onChange={(x) => {
                        set("has_spare_key", x);
                        if (!x) set("spare_key_holder", undefined);
                      }}
                    />
                  </Cell>
                  <Cell label="Who holds it" required={!!v.has_spare_key} error={err("spare_key_holder")}>
                    <Select value={v.spare_key_holder ?? ""} onValueChange={(x) => set("spare_key_holder", x)} disabled={!v.has_spare_key}>
                      <SelectTrigger className={selectTrigger}>
                        <SelectValue placeholder={v.has_spare_key ? "Choose" : "No spare key"} />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Company">Your company</SelectItem>
                        <SelectItem value="Customer">The customer</SelectItem>
                      </SelectContent>
                    </Select>
                  </Cell>
                  <Cell label="Spare key notes" error={err("spare_key_notes")}>
                    <input
                      value={v.spare_key_notes ?? ""}
                      disabled={!v.has_spare_key}
                      placeholder={v.has_spare_key ? "e.g. In the office safe" : "No spare key"}
                      onChange={(e) => set("spare_key_notes", e.target.value)}
                      className={CONTROL}
                    />
                  </Cell>
                  <Cell label="Security notes" error={err("security_notes")}>{text("security_notes", "e.g. Tracker by Bouncie")}</Cell>
                </>
              )}

              {step === 9 && (
                <Cell label="Description" className="col-span-2" error={err("description")}>
                  <textarea
                    value={v.description ?? ""}
                    placeholder="e.g. Seats 5, Apple CarPlay, great on gas. Perfect for a weekend away."
                    onChange={(e) => set("description", e.target.value)}
                    className={cn(CONTROL, "h-[142px] resize-none py-3 leading-relaxed")}
                  />
                </Cell>
              )}

              {step === 10 && (
                <div className="col-span-2">
                  <VehiclePhotosPickerV2
                    photos={photos}
                    error={photoError}
                    onAdd={addPhotos}
                    onRemove={(url) => {
                      URL.revokeObjectURL(url);
                      setPhotos((ps) => ps.filter((x) => x.url !== url));
                    }}
                    onReorder={setPhotos}
                  />
                </div>
              )}
            </div>
          </div>

          <StepFooter
            compact
            steps={STEPS.map((x) => x.name)}
            step={step}
            loading={loading}
            onBack={() => setStep(step - 1)}
            onCancel={() => setOpen(false)}
            finishLabel="Add vehicle"
            busyLabel="Adding…"
          />
        </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
