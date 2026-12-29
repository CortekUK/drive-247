"use client";

/**
 * Add a vehicle: three small screens (feat-022 spec 07).
 *
 *    1. Which car is it?    make, model, year, color, plate, fuel
 *    2. What do you charge? day, week, month, with Trax's price under each, and
 *                           the pre-authorization when it is set car by car
 *    3. Show it off         at least one photo, the first is the cover
 *
 * That is all a car needs to be rented. The rest (mileage, dates, what it cost,
 * VIN, papers, keys) is on the car's own page, where "Finish this car" lists
 * what is still missing (finish-car.tsx).
 *
 * Every screen is the same height, so nothing jumps.
 */

import { useRef, useState, type ComponentType } from "react";
import { useForm, type FieldPath } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Plus } from "lucide-react";
import { useRouter } from "next/navigation";

import { supabase } from "@/integrations/supabase/client";
import { confirmAccountFirst } from "@/lib/verify-account-gate";
import { useAuthStore } from "@/stores/auth-store";
import { useToast } from "@/hooks/use-toast";
import { useTenant } from "@/contexts/TenantContext";
import { useRentalSettings } from "@/hooks/use-rental-settings";
import { depositIsCompanyWide } from "@/lib/handover-money";
import { useAuditLog } from "@/hooks/use-audit-log";
import { useAuditLogOnOpen } from "@/hooks/use-audit-log-on-open";
import { cn } from "@/lib/utils";
import { getCurrencySymbol } from "@/lib/format-utils";
import { notReadyToRentReasons } from "@/lib/vehicle-utils";
import { addVehicleShortSchema, type AddVehicleShortValues } from "@/client-schemas/vehicles/add-vehicle-dialog";
import { Button } from "@/components/ui-v2/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger, PHONE_SCREEN_DIALOG } from "@/components/ui-v2/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui-v2/select";
import { useTraxPrice } from "@/hooks/use-trax-price";
import { TraxIcon } from "@/components/trax/trax-glyph";
import { Cell, CONTROL, FORM_DIALOG_WASH, StepFooter, TWINKLE_CSS } from "@/components/shared/form-grid-v2";
import {
  AddVehicleAddedArt,
  AddVehicleCarArt,
  AddVehiclePhotosArt,
  AddVehicleRatesArt,
} from "@/components/illustrations-v2/scenes/add-vehicle";
import { VehiclePhotosPickerV2 } from "@/components/vehicles-v2/vehicle-photos-picker-v2";
import { looksLikeImage } from "@/components/vehicles-v2/kit";
import { plateTaken } from "@/components/vehicles-v2/plate-taken";
import { plateTakenText } from "@/components/vehicles-v2/vehicle-rules";
import { DevAutofillButton } from "@/components/dev/dev-autofill-button";
import { randomVehicle, sampleCarPhotos, samplePhoto } from "@/lib/dev-autofill";

type Values = AddVehicleShortValues;

/* ─────────────────────────────── the screens ─────────────────────────────── */

type Step = {
  /** Short name, for the step dots' tooltip. */
  name: string;
  art: ComponentType<{ className?: string }>;
  title: string;
  line: string;
  fields: FieldPath<Values>[];
};

const STEPS: Step[] = [
  {
    name: "The car",
    art: AddVehicleCarArt,
    title: "Which car is it?",
    line: "The basics, and the plate, which is how I tell your cars apart.",
    fields: ["make", "model", "year", "colour", "reg", "fuel_type"],
  },
  {
    name: "Rates",
    art: AddVehicleRatesArt,
    title: "What do you charge?",
    line: "I suggest a price for each. You can switch off weeks or months later.",
    fields: ["daily_rent", "weekly_rent", "monthly_rent", "security_deposit"],
  },
  {
    name: "Photos",
    art: AddVehiclePhotosArt,
    title: "Show it off",
    line: "One photo is enough. The first is the cover on your booking site.",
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

  // feat-022 (Ghulam, 11 Dec): a company can't have more cars than its plan
  // allows. The database refuses the insert (vehicles_enforce_plan_limit);
  // this only says so before anyone fills in the form. Same counting rule:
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

  useAuditLogOnOpen({
    open: currentOpen,
    action: "vehicle_form_dialog_shown",
    entityType: "vehicle",
    entityId: "new",
    details: { mode: "create" },
  });

  const form = useForm<Values>({
    resolver: zodResolver(addVehicleShortSchema),
    mode: "onSubmit",
    reValidateMode: "onChange",
    defaultValues: {
      reg: "",
      make: "",
      model: "",
      colour: "",
      fuel_type: "Petrol",
      available_daily: true,
      available_weekly: true,
      available_monthly: true,
    },
  });

  /* One company-wide deposit is set in Settings, so it isn't asked per car (feat-034). */
  const { settings: rentalSettings } = useRentalSettings();
  const companyDeposit = depositIsCompanyWide(rentalSettings);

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
    const { values, hex } = randomVehicle();
    for (const k of STEPS.flatMap((s) => s.fields)) {
      form.setValue(k, values[k] as never, { shouldDirty: true });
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
    if (!ok) {
      // On a short screen the box that stopped it can be out of sight. The wait lets its error be drawn first.
      window.setTimeout(
        () =>
          document
            .querySelector('[data-tour="add-vehicle-fields"] [aria-invalid="true"]')
            ?.scrollIntoView({ block: "center", behavior: "smooth" }),
        100,
      );
      return;
    }
    // Said here, not after the last screen.
    if (STEPS[step].fields.includes("reg")) {
      const reg = form.getValues("reg");
      if (await plateTaken(tenant?.id, reg)) {
        form.setError("reg", { type: "custom", message: plateTakenText(reg) });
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

  /* ── save ────────────────────────────────────────────────────────────── */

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
        const vehicleData = {
          reg,
          make: data.make,
          model: data.model,
          year: data.year,
          colour: data.colour,
          fuel_type: data.fuel_type,
          // Bought, until the car's page says otherwise. The price and the date are
          // asked there; a price with no type would never reach the car's costs.
          acquisition_type: "Purchase",
          daily_rent: data.daily_rent,
          weekly_rent: data.weekly_rent,
          monthly_rent: data.monthly_rent,
          security_deposit: companyDeposit ? null : data.security_deposit || null,
          available_daily: data.available_daily,
          available_weekly: data.available_weekly,
          available_monthly: data.available_monthly,
        };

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

        reset();
        setAdded({ id: inserted.id, name: `${data.make} ${data.model}`, reg, notReady: notReadyToRentReasons(data) });
        // The dashboard checklist and fleet card, and the New Rental car picker,
        // count cars too — refresh them so the new car shows at once.
        for (const key of ["vehicles-list", "vehicles-pl", "vehicle-count", "vehicle-pl-entries", "onboarding-call", "setup-guide", "fleet-week", "busy-days", "dashboard-kpis", "swap-vehicle-candidates", "vehicle-picker-look-v2", "vehicle-plan-limit"]) {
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
          /* At the plan's car limit: say so now, not at the end. */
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
            <div className="flex h-[min(500px,calc(100dvh-7rem))] flex-col items-center justify-center px-10 text-center max-sm:h-auto max-sm:min-h-0 max-sm:flex-1 max-sm:overflow-y-auto max-sm:px-5">
              <div className="w-full max-w-[320px] duration-200 ease-out animate-in fade-in-0 slide-in-from-bottom-3 motion-reduce:animate-none">
                <AddVehicleAddedArt />
              </div>
              <div className="duration-200 ease-out animate-in fade-in-0 slide-in-from-bottom-3 [animation-delay:120ms] [animation-fill-mode:both] motion-reduce:animate-none">
                <h3 className="mt-6 text-2xl font-medium text-foreground [text-wrap:balance]">{added.name} is in your fleet.</h3>
                <p className="mx-auto mt-2 max-w-[26rem] text-sm leading-relaxed text-muted-foreground [text-wrap:balance]">
                  {added.notReady.length > 0
                    ? `${added.reg} is saved, but it isn't ready to rent yet: it has ${added.notReady.join(" and ")}. Open it to finish.`
                    : `${added.reg} is ready to rent. Mileage, dates and what you paid can be added on its page.`}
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
          {/* One screen: picture, what Trax is asking, the fields. Same height
              on every step, so nothing jumps; it scrolls only on a short screen. */}
          <div
            key={step}
            className="flex h-[min(500px,calc(100dvh-7rem))] flex-col items-center overflow-y-auto px-10 pt-8 max-sm:h-auto max-sm:min-h-0 max-sm:flex-1 max-sm:overflow-y-auto max-sm:px-4 max-sm:pt-6 duration-200 ease-out animate-in fade-in-0 slide-in-from-bottom-3 motion-reduce:animate-none"
          >
            <screen.art className="max-w-[230px] max-sm:max-w-[120px]" />
            <h3 className="mt-4 text-center text-xl font-medium leading-snug text-foreground [text-wrap:balance]">{screen.title}</h3>
            <p className="mx-auto mt-1.5 min-h-[2lh] max-w-[24rem] text-center text-sm leading-relaxed text-muted-foreground [text-wrap:balance]">
              {screen.line}
            </p>

            <div data-tour="add-vehicle-fields" className={cn("mt-5 grid w-full grid-cols-2 gap-x-5 gap-y-1", step === 0 && "sm:grid-cols-3")}>
              {step === 0 && (
                <>
                  <Cell label="Make" required error={err("make")}>{text("make", "e.g. Toyota")}</Cell>
                  <Cell label="Model" required error={err("model")}>{text("model", "e.g. Corolla")}</Cell>
                  <Cell label="Year" required error={err("year")}>{num("year", { placeholder: String(new Date().getFullYear()), step: "1" })}</Cell>
                  <Cell label="Color" required error={err("colour")}>{text("colour", "e.g. Pearl White")}</Cell>
                  <Cell label="License plate" required error={err("reg")}>{text("reg", "e.g. 7KX 204", { upper: true })}</Cell>
                  <Cell label="Fuel" required error={err("fuel_type")}>
                    <Select value={v.fuel_type} onValueChange={(x) => set("fuel_type", x)}>
                      <SelectTrigger className={selectTrigger}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Petrol">Gas</SelectItem>
                        <SelectItem value="Diesel">Diesel</SelectItem>
                        <SelectItem value="Hybrid">Hybrid</SelectItem>
                        <SelectItem value="Electric">Electric</SelectItem>
                      </SelectContent>
                    </Select>
                  </Cell>
                </>
              )}

              {step === 1 && (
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
                      className={companyDeposit && k === "daily_rent" ? "col-span-2" : undefined}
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
                  {/* One amount for every car is set in Settings, so there is nothing to ask. */}
                  {!companyDeposit && (
                    <Cell label="Pre-authorization" error={err("security_deposit")} hint="Held on the card, not charged">
                      {num("security_deposit", { placeholder: "0.00", prefix: currency })}
                    </Cell>
                  )}
                </>
              )}

              {step === 2 && (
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
