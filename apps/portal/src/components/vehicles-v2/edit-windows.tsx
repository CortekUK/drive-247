"use client";

/**
 * The Edit windows of the car page: price, the car, pickup, dates, service, keys
 * and what it cost, plus Log a service.
 *
 * Each one works on its own copy of the car. What is typed stays in the window
 * until Save; Cancel throws it away. Save checks the car's rules first and keeps
 * the window open with the reason when one is broken.
 */

import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useTenant } from "@/contexts/TenantContext";
import type { PickupLocation } from "@/hooks/use-pickup-locations";
import { supabase } from "@/integrations/supabase/client";
import { CarWindow, WindowForm } from "./car-window";
import {
  AffixInput,
  Field,
  List,
  NumberInput,
  Select,
  SwitchRow,
  TextInput,
  num,
  textareaCls,
  todayISO,
  useFmt,
} from "./kit";
import { PickupFields } from "./pickup-fields";
import { plateTaken } from "./plate-taken";
import { MileageFields, PriceFields } from "./price-fields";
import type { VehicleRecord } from "./use-vehicle-record";
import { changedFields, costProblem, datesProblem, dueReminder, plateTakenText, vehicleFieldError } from "./vehicle-rules";
import type { EditKind } from "./vehicle-view";
import { CATEGORIES, FUEL_TYPES, SPARE_KEY_HOLDERS } from "./words";

type Patch = (fields: Partial<VehicleRecord>) => void;
export type NewService = { service_date: string; service_type: string; cost: number; mileage: number | null };

export type EditSettings = {
  /** `global` means one deposit for every car, set in Settings. */
  depositMode: "global" | "per_vehicle" | null;
  globalDeposit: number | null;
  monthlyTierDays: number;
  locations: PickupLocation[];
  lockboxEnabled: boolean;
  lockboxCodeLength: number;
};

const TITLES: Record<EditKind, string> = {
  price: "Edit price",
  miles: "Mileage included",
  car: "Edit the car",
  pickup: "Edit pickup",
  dates: "Edit dates",
  service: "Edit service",
  log: "Log a service",
  keys: "Edit keys and security",
  cost: "Edit what it cost",
};

export function EditWindows({
  kind,
  onClose,
  vehicle,
  save,
  onLogService,
  settings,
}: {
  kind: EditKind | null;
  onClose: () => void;
  vehicle: VehicleRecord;
  save: Patch;
  onLogService: (s: NewService) => void;
  settings: EditSettings;
}) {
  return (
    <CarWindow
      open={kind !== null}
      onClose={onClose}
      title={kind ? TITLES[kind] : ""}
      wide={kind === "price" || kind === "miles" || kind === "pickup"}
      tour="vehicle-edit-window"
    >
      {kind === "log" && <LogServiceForm onLog={onLogService} onClose={onClose} />}
      {kind && kind !== "log" && (
        <EditForm key={kind} kind={kind} vehicle={vehicle} save={save} onClose={onClose} settings={settings} />
      )}
    </CarWindow>
  );
}

function EditForm({
  kind,
  vehicle,
  save,
  onClose,
  settings,
}: {
  kind: Exclude<EditKind, "log">;
  vehicle: VehicleRecord;
  save: Patch;
  onClose: () => void;
  settings: EditSettings;
}) {
  // Read once: the record refreshes behind the window, and what is being typed must not move.
  const [start] = useState(vehicle);
  const [draft, setDraft] = useState<Partial<VehicleRecord>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState<string | null>(null);
  const { tenant } = useTenant();
  const queryClient = useQueryClient();
  const checking = useRef(false);

  const car: VehicleRecord = { ...start, ...draft };
  const patch: Patch = (fields) => {
    setProblem(null);
    setErrors({});
    setDraft((d) => ({ ...d, ...fields }));
  };

  const submit = async () => {
    if (checking.current) return;
    const changed = changedFields(start, draft);
    const broken: Record<string, string> = {};
    for (const [field, value] of Object.entries(changed)) {
      const why = vehicleFieldError(field, value);
      if (why) broken[field] = why;
    }
    const why =
      kind === "dates" ? datesProblem(car, changed) : kind === "cost" ? costProblem(changed, todayISO()) : null;
    setErrors(broken);
    setProblem(why);
    if (why || Object.keys(broken).length) return;
    // A taken plate is refused with the window still open, so nothing else typed is lost.
    if (changed.reg) {
      checking.current = true;
      const taken = await plateTaken(tenant?.id, changed.reg, start.id);
      checking.current = false;
      if (taken) {
        setErrors({ reg: plateTakenText(changed.reg) });
        return;
      }
    }
    if (Object.keys(changed).length) save(changed);
    // A date that was empty until now starts its reminder; the Add form no longer asks for it.
    if (kind === "dates") {
      const due = (["mot_due_date", "tax_due_date"] as const).filter((f) => !start[f] && changed[f]);
      if (due.length && tenant?.id) {
        const rows = due.map((f) => ({ ...dueReminder(start, f, changed[f]!, todayISO()), tenant_id: tenant.id }));
        // A missing reminder never blocks the dates.
        void supabase
          .from("reminders")
          .insert(rows as never)
          .then(() => {
            for (const key of ["reminders", "reminder-stats"]) void queryClient.invalidateQueries({ queryKey: [key] });
          });
      }
    }
    onClose();
  };

  const fields = { car, patch, errors };
  return (
    <WindowForm problem={problem} onSave={() => void submit()} onCancel={onClose}>
      {kind === "price" && (
        <PriceFields
          vehicle={car}
          patch={patch}
          patchNow={patch}
          depositMode={settings.depositMode}
          globalDeposit={settings.globalDeposit}
          monthlyTierDays={settings.monthlyTierDays}
        />
      )}
      {kind === "miles" && <MileageFields vehicle={car} patch={patch} />}
      {kind === "pickup" && (
        <PickupFields
          vehicle={car}
          patch={patch}
          patchNow={patch}
          locations={settings.locations}
          lockboxEnabled={settings.lockboxEnabled}
          lockboxCodeLength={settings.lockboxCodeLength}
        />
      )}
      {kind === "car" && <CarFields {...fields} />}
      {kind === "dates" && <DateFields {...fields} />}
      {kind === "service" && <ServiceFields {...fields} />}
      {kind === "keys" && <KeyFields {...fields} />}
      {kind === "cost" && <CostFields {...fields} />}
    </WindowForm>
  );
}

type FieldsProps = { car: VehicleRecord; patch: Patch; errors: Record<string, string> };

const TWO = "grid grid-cols-2 gap-x-4 gap-y-5";

function CarFields({ car, patch, errors }: FieldsProps) {
  return (
    <div className={TWO}>
      <Field label="Make" error={errors.make}>
        <TextInput value={car.make} onChange={(v) => patch({ make: v })} placeholder="Honda" />
      </Field>
      <Field label="Model" error={errors.model}>
        <TextInput value={car.model} onChange={(v) => patch({ model: v })} placeholder="Accord" />
      </Field>
      <Field label="Year" error={errors.year}>
        <NumberInput value={car.year} integer onChange={(n) => patch({ year: n || null })} placeholder="2023" />
      </Field>
      <Field label="Color" error={errors.colour}>
        <TextInput value={car.colour} onChange={(v) => patch({ colour: v })} placeholder="Black" />
      </Field>
      <Field label="Fuel">
        <Select value={car.fuel_type} onChange={(v) => patch({ fuel_type: v || null })} options={FUEL_TYPES} placeholder="Not set" />
      </Field>
      <Field label="Class">
        <Select value={car.category} onChange={(v) => patch({ category: v || null })} options={CATEGORIES} placeholder="Not set" />
      </Field>
      <div className="col-span-2">
        <Field label="Plate" error={errors.reg}>
          <TextInput value={car.reg} transform={(v) => v.toUpperCase()} onChange={(v) => patch({ reg: v })} />
        </Field>
      </div>
      <div className="col-span-2">
        <Field label="VIN" hint="Only your staff see this." error={errors.vin}>
          <TextInput value={car.vin} transform={(v) => v.toUpperCase()} onChange={(v) => patch({ vin: v })} />
        </Field>
      </div>
      <div className="col-span-2">
        <Field label="Description" hint="Customers read this under the photos.">
          <textarea
            value={car.description ?? ""}
            onChange={(e) => patch({ description: e.target.value })}
            rows={3}
            placeholder="One owner from new. Apple CarPlay, heated front seats."
            className={textareaCls}
          />
        </Field>
      </div>
    </div>
  );
}

function DateFields({ car, patch }: FieldsProps) {
  const box = (key: "tax_due_date" | "mot_due_date" | "warranty_start_date" | "warranty_end_date", label: string) => (
    <Field label={label}>
      <AffixInput type="date" value={car[key]?.slice(0, 10) ?? ""} onChange={(v) => patch({ [key]: v || null })} />
    </Field>
  );
  return (
    <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
      {box("tax_due_date", "Registration expires")}
      {box("mot_due_date", "Inspection expires")}
      {box("warranty_start_date", "Warranty starts")}
      {box("warranty_end_date", "Warranty ends")}
      <p className="text-xs text-muted-foreground sm:col-span-2">
        An expired registration or inspection takes the car off your website. The warranty does not.
      </p>
    </div>
  );
}

function ServiceFields({ car, patch }: FieldsProps) {
  const fmt = useFmt();
  return (
    <>
      <Field label="Odometer">
        <NumberInput
          value={car.current_mileage}
          integer
          onChange={(n) => patch({ current_mileage: n || null })}
          suffix={fmt.distUnit}
          placeholder="0"
        />
      </Field>
      <List>
        <SwitchRow
          checked={!!car.has_service_plan}
          onChange={(v) => patch({ has_service_plan: v })}
          label="Prepaid service plan"
          hint="Servicing is already paid for"
        />
      </List>
    </>
  );
}

function KeyFields({ car, patch }: FieldsProps) {
  return (
    <>
      <List>
        <SwitchRow checked={!!car.has_spare_key} onChange={(v) => patch({ has_spare_key: v })} label="Spare key" />
        <SwitchRow checked={!!car.has_logbook} onChange={(v) => patch({ has_logbook: v })} label="Title on file" />
        <SwitchRow checked={!!car.has_tracker} onChange={(v) => patch({ has_tracker: v })} label="GPS tracker" />
        <SwitchRow
          checked={!!car.has_remote_immobiliser}
          onChange={(v) => patch({ has_remote_immobiliser: v })}
          label="Remote immobilizer"
        />
      </List>
      {car.has_spare_key && (
        <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
          <Field label="Who has the spare key">
            <Select
              value={car.spare_key_holder}
              onChange={(v) => patch({ spare_key_holder: v || null })}
              options={SPARE_KEY_HOLDERS}
              placeholder="Not recorded"
            />
          </Field>
          <Field label="Note about it">
            <TextInput value={car.spare_key_notes} onChange={(v) => patch({ spare_key_notes: v })} placeholder="In the key book" />
          </Field>
        </div>
      )}
      <Field label="Security notes" hint="Only your staff see this.">
        <textarea
          value={car.security_notes ?? ""}
          onChange={(e) => patch({ security_notes: e.target.value })}
          rows={2}
          placeholder="Tracker make, or anything the next person needs."
          className={textareaCls}
        />
      </Field>
    </>
  );
}

/** `vehicles_acquisition_type_check`: these four, exactly. */
const ACQUISITION_TYPES = ["Purchase", "Finance", "Lease", "Other"];

function CostFields({ car, patch }: FieldsProps) {
  const fmt = useFmt();
  const type = car.acquisition_type;
  const contract = type === "Finance" || type === "Lease";
  const money = (key: "purchase_price" | "initial_payment" | "monthly_payment" | "balloon", label: string) => (
    <Field label={label}>
      <NumberInput
        value={car[key]}
        // The first payment is stored as 0 when there is none, the others as empty.
        onChange={(n) => patch({ [key]: key === "initial_payment" ? n : n || null })}
        prefix={fmt.currencySymbol}
        placeholder="0"
      />
    </Field>
  );
  const date = (key: "acquisition_date" | "finance_start_date", label: string) => (
    <Field label={label}>
      <AffixInput type="date" value={car[key]?.slice(0, 10) ?? ""} onChange={(v) => patch({ [key]: v || null })} />
    </Field>
  );
  return (
    <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
      <Field label="How you got it">
        <Select
          value={type}
          onChange={(v) => patch({ acquisition_type: v || null })}
          options={type && !ACQUISITION_TYPES.includes(type) ? [type, ...ACQUISITION_TYPES] : ACQUISITION_TYPES}
          placeholder="Not set"
        />
      </Field>
      {date("acquisition_date", contract ? "Date you got it" : "Date you bought it")}
      {contract ? (
        <>
          {money("initial_payment", "First payment")}
          {money("monthly_payment", "Each month")}
          <Field label="How many months">
            <NumberInput value={car.term_months} integer onChange={(n) => patch({ term_months: n || null })} placeholder="0" />
          </Field>
          {money("balloon", "Last payment")}
          {date("finance_start_date", "Contract starts")}
        </>
      ) : (
        money("purchase_price", "Price")
      )}
    </div>
  );
}

/** Each service adds its cost to the car's money, and restarts the count to the next one. */
function LogServiceForm({ onLog, onClose }: { onLog: (s: NewService) => void; onClose: () => void }) {
  const fmt = useFmt();
  const [date, setDate] = useState(todayISO());
  const [work, setWork] = useState("");
  const [cost, setCost] = useState(0);
  const [mileage, setMileage] = useState<number | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const submit = () => {
    const why = !work.trim()
      ? "Say what work was done."
      : !date
        ? "Choose the day it was done."
        : date > todayISO()
          ? "That day hasn't come yet. Log a service once it is done."
          : num(date.slice(0, 4)) < 1990
            ? "Enter the full date, with a four-digit year."
            : null;
    setProblem(why);
    if (why) return;
    onLog({ service_date: date, service_type: work.trim(), cost, mileage });
    onClose();
  };

  return (
    <WindowForm problem={problem} onSave={submit} onCancel={onClose}>
      <Field label="Work done">
        <TextInput value={work} onChange={setWork} placeholder="Oil change" />
      </Field>
      <Field label="Date">
        <AffixInput type="date" value={date} onChange={setDate} />
      </Field>
      <div className={TWO}>
        <Field label="Cost">
          <NumberInput value={cost || null} max={1_000_000} onChange={setCost} prefix={fmt.currencySymbol} placeholder="0" />
        </Field>
        <Field label="Odometer">
          <NumberInput
            value={mileage}
            integer
            max={2_000_000}
            onChange={(n) => setMileage(n || null)}
            suffix={fmt.distUnit}
            placeholder="0"
          />
        </Field>
      </div>
    </WindowForm>
  );
}
