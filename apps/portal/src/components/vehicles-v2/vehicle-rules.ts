/**
 * The car's rules: what may be saved, what keeps it off the website, and the one
 * status the list and the car's own page both show (feat-022 spec 06).
 *
 * Pure: no React and no `@/` imports, so the spec's test loads it as it is.
 * Dates are `YYYY-MM-DD`, so comparing them as text compares them as dates.
 */

import type { EditKind } from "./vehicle-view";

/* ── one field ─────────────────────────────────────────────────────────── */

/** The same rules the Add Vehicle form applies (client-schemas/vehicles/add-vehicle-dialog.ts). */
export function vehicleFieldError(field: string, value: unknown): string | null {
  const text = typeof value === "string" ? value.trim() : value;
  switch (field) {
    case "make":
      return text ? null : "Make is required.";
    case "model":
      return text ? null : "Model is required.";
    case "reg":
      return text ? null : "A plate is required.";
    case "year": {
      const max = new Date().getFullYear() + 1;
      const y = Number(value);
      return value != null && Number.isInteger(y) && y >= 1900 && y <= max
        ? null
        : `Year must be between 1900 and ${max}.`;
    }
    case "vin":
      // Blank is fine (it can wait); otherwise a modern VIN is 17 letters and digits, never I, O or Q.
      return !text || /^[A-HJ-NPR-Z0-9]{17}$/i.test(String(text))
        ? null
        : "A VIN is 17 letters and digits (no I, O or Q).";
    case "colour":
      return text ? null : "Color is required.";
    default:
      return null;
  }
}

/** What is written for a field: plates in capitals, and no stray spaces on names. */
export function cleanForSave(field: string, value: unknown): unknown {
  if (typeof value !== "string") return value;
  if (field === "reg") return value.trim().toUpperCase();
  if (field === "make" || field === "model" || field === "colour" || field === "garaging_state") return value.trim();
  if (field === "vin") return value.trim().toUpperCase() || null;
  return value;
}

/** Only what an Edit window really changed: typing a value and putting it back changes nothing. */
export function changedFields<T extends object>(saved: T, draft: Partial<T>): Partial<T> {
  const out: Partial<T> = {};
  for (const key of Object.keys(draft) as (keyof T & string)[]) {
    if ((cleanForSave(key, draft[key]) ?? null) !== ((saved[key] as unknown) ?? null)) out[key] = draft[key];
  }
  return out;
}

/** The list's search box: every word typed has to be somewhere in the car's name, plate or color. */
export function carMatchesSearch(
  car: { reg?: string | null; make?: string | null; model?: string | null; year?: number | string | null; colour?: string | null },
  typed: string,
): boolean {
  const text = [car.year, car.make, car.model, car.reg, car.colour].filter(Boolean).join(" ").toLowerCase();
  return typed.toLowerCase().split(/\s+/).filter(Boolean).every((word) => text.includes(word));
}

export const plateTakenText = (plate: string) => `You already have a car with plate ${plate.trim().toUpperCase()}.`;

/** What Activity says for an event. The database writes a sale and a removed service in words of its own. */
export function eventText(event: { event_type: string; summary: string }, money: (amount: number) => string): string {
  if (event.event_type === "service_removed") return `Removed service: ${event.summary}`;
  if (event.event_type !== "disposal") return event.summary;
  const sold = event.summary.match(/^Vehicle sold for (\d+(?:\.\d+)?)/);
  if (sold) return Number(sold[1]) > 0 ? `Retired, sold for ${money(Number(sold[1]))}` : "Retired";
  return /^Disposal reversed/.test(event.summary) ? "Retire undone, back in the fleet" : event.summary;
}

/** The reminders a new inspection or registration date replaces, by the start of their rule code. */
export const REMINDER_OF: Record<string, string> = { mot_due_date: "MOT_", tax_due_date: "TAX_" };

/* ── photos ────────────────────────────────────────────────────────────── */

/** A car always keeps one photo: the last one can be replaced, never just removed (Hamza, 27 Dec 2026). */
export const canRemovePhoto = (count: number): boolean => count > 1;
export const LAST_PHOTO_TEXT = "At least one photo is required. Add a new photo before removing this one.";

/* ── dates ─────────────────────────────────────────────────────────────── */

const FULL_DATE = "Enter the full date, with a four-digit year.";
const yearOf = (d: string) => Number(d.slice(0, 4));

const day = (iso: string) =>
  new Date(`${iso.slice(0, 10)}T00:00:00`).toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric" });

type CarDates = {
  mot_due_date?: string | null;
  tax_due_date?: string | null;
  warranty_start_date?: string | null;
  warranty_end_date?: string | null;
};

/** Why the inspection, registration and warranty dates can't be saved, or null. */
export function datesProblem(car: CarDates, changed: CarDates): string | null {
  for (const d of [changed.mot_due_date, changed.tax_due_date, changed.warranty_start_date, changed.warranty_end_date]) {
    if (d && yearOf(d) < 1900) return FULL_DATE;
  }
  const touched = "warranty_start_date" in changed || "warranty_end_date" in changed;
  if (touched && car.warranty_start_date && car.warranty_end_date && car.warranty_end_date <= car.warranty_start_date) {
    return "The warranty has to end after it starts.";
  }
  return null;
}

/** Why the dates under What it cost can't be saved, or null. */
export function costProblem(
  changed: { acquisition_date?: string | null; finance_start_date?: string | null },
  today: string,
): string | null {
  for (const d of [changed.acquisition_date, changed.finance_start_date]) if (d && yearOf(d) < 1990) return FULL_DATE;
  const yearAhead = `${yearOf(today) + 1}${today.slice(4)}`;
  if (changed.finance_start_date && changed.finance_start_date > yearAhead) {
    return "The contract starts more than a year ahead. Check the year.";
  }
  return null;
}

/**
 * Why these dates can't be blocked, or null when they can. A block that started
 * in the past and is still running is fine: "off the road since Monday".
 */
export function blockDraftProblem(
  draft: { from: string; to: string },
  existing: { start_date: string; end_date: string; reason?: string | null }[],
  today: string,
): string | null {
  if (!draft.from || !draft.to) return null; // not finished, not wrong
  if (yearOf(draft.from) < 1990 || yearOf(draft.to) < 1990) return FULL_DATE;
  if (draft.to < draft.from) return "The last day is before the first day.";
  if (draft.to < today) return "Those days have already passed.";
  const clash = existing.find((b) => b.start_date <= draft.to && b.end_date >= draft.from);
  if (clash) {
    return `${day(clash.start_date)} to ${day(clash.end_date)} is already blocked (${
      clash.reason || "no reason given"
    }). Change the days, or unblock those first.`;
  }
  return null;
}

/* ── off the website, and the one status ───────────────────────────────── */

export type SiteCar = {
  status?: string | null;
  is_disposed?: boolean | null;
  is_paused?: boolean | null;
  paused_reason?: string | null;
  show_on_website?: boolean | null;
  available_daily?: boolean | null;
  available_weekly?: boolean | null;
  available_monthly?: boolean | null;
  daily_rent?: number | string | null;
  weekly_rent?: number | string | null;
  monthly_rent?: number | string | null;
  mot_due_date?: string | null;
  tax_due_date?: string | null;
};

/** Where a problem is put right: an Edit window, Resume, or another page. */
export type Fix = EditKind | "resume" | `/${string}`;

export type OffSiteReason = { key: string; text: string; fix?: Fix };

export const isRetired = (car: SiteCar) =>
  !!car.is_disposed || ["disposed", "sold"].includes((car.status ?? "").toLowerCase());

/**
 * Why the booking site is not showing this car; empty when it is. The site's own
 * rules (northwind-site/lib/vehicles/availability-rules.ts and sellable.ts), said
 * out loud. A car priced only by the week is sold by the week, so it is on.
 */
export function offSiteReasons(car: SiteCar, today: string): OffSiteReason[] {
  if (isRetired(car)) return [{ key: "retired", text: "Retired" }];
  const out: OffSiteReason[] = [];
  const passed = (d: string | null | undefined): d is string => !!d && d.slice(0, 10) < today;
  if (passed(car.tax_due_date)) out.push({ key: "registration", text: `Registration expired on ${day(car.tax_due_date)}`, fix: "dates" });
  if (passed(car.mot_due_date)) out.push({ key: "inspection", text: `Inspection expired on ${day(car.mot_due_date)}`, fix: "dates" });

  const lengths = [
    { on: car.available_daily !== false, rent: Number(car.daily_rent) },
    { on: car.available_weekly !== false, rent: Number(car.weekly_rent) },
    { on: car.available_monthly !== false, rent: Number(car.monthly_rent) },
  ];
  const priced = lengths[0].rent > 0 || lengths.some((l) => l.on && l.rent > 0);
  if (!lengths.some((l) => l.on)) out.push({ key: "lengths", text: "Day, week and month are all switched off", fix: "price" });
  else if (!priced) out.push({ key: "price", text: "No price yet", fix: "price" });

  if (car.is_paused) {
    const why = car.paused_reason?.trim();
    out.push({ key: "paused", text: why ? `Paused: ${why}` : "Paused", fix: "resume" });
  }
  if (car.show_on_website === false) {
    out.push({ key: "website", text: "Switched off in Website Content", fix: "/cms/fleet" });
  }
  if (!["available", "rented"].includes((car.status || "Available").toLowerCase())) {
    out.push({ key: "status", text: `Its status is ${car.status}`, fix: "/fleet-health" });
  }
  return out;
}

export type StatusTone = "success" | "info" | "warning" | "danger" | "muted";

const TONES: Record<string, StatusTone> = {
  available: "success",
  rented: "info",
  reserved: "info",
  maintenance: "warning",
  paused: "warning",
  unavailable: "danger",
};

/**
 * The one status, the same words in the list and on the car's page. `resolved`
 * is `resolveVehicleStatus`'s answer; an available car the website leaves out
 * says so instead.
 */
export function shownCarStatus(resolved: string, car: SiteCar, today: string): { label: string; tone: StatusTone } {
  if (isRetired(car)) return { label: "Retired", tone: "muted" };
  const key = resolved.toLowerCase();
  if (key === "available" && offSiteReasons(car, today).length) return { label: "Not on website", tone: "warning" };
  return { label: resolved.charAt(0).toUpperCase() + resolved.slice(1), tone: TONES[key] ?? "muted" };
}

/* ── bookings ──────────────────────────────────────────────────────────── */

type Booking = { start_date: string; end_date: string | null; status: string };

const OPEN = ["active", "pending", "confirmed"];
const isOpen = (r: Booking) => OPEN.includes(r.status.toLowerCase());

/** Who has the car now comes first, then what is next (soonest first), then the past (newest first). */
export function sortBookings<T extends Booking>(rentals: T[], today: string): T[] {
  const group = (r: T) =>
    r.status.toLowerCase() === "active" ? 0 : isOpen(r) && (!r.end_date || r.end_date >= today) ? 1 : 2;
  return [...rentals].sort((a, b) => {
    const g = group(a) - group(b);
    if (g) return g;
    return group(a) === 2 ? b.start_date.localeCompare(a.start_date) : a.start_date.localeCompare(b.start_date);
  });
}

/* ── what the car cost ─────────────────────────────────────────────────── */

type Bought = {
  acquisition_type?: string | null;
  purchase_price?: number | null;
  initial_payment?: number | null;
  monthly_payment?: number | null;
  term_months?: number | null;
  balloon?: number | null;
  finance_start_date?: string | null;
};

/**
 * What was paid for the car, the way the ledger books it: a finance or lease car
 * costs its whole contract, anything else its price. `paid` is the first payment
 * plus the whole months since the contract started, never past its length, and
 * nothing at all before it starts.
 */
export function carCost(car: Bought, today: string) {
  const n = (v: number | null | undefined) => Number(v) || 0;
  if (car.acquisition_type !== "Finance" && car.acquisition_type !== "Lease") {
    const total = n(car.purchase_price);
    return { kind: "price" as const, total, paid: total, months: 0, missing: car.acquisition_type === "Purchase" && total <= 0 };
  }
  const months = n(car.term_months);
  const total = n(car.initial_payment) + months * n(car.monthly_payment) + n(car.balloon);
  const start = car.finance_start_date?.slice(0, 10);
  let elapsed = 0;
  if (start && start <= today) {
    const [sy, sm, sd] = start.split("-").map(Number);
    const [ty, tm, td] = today.split("-").map(Number);
    elapsed = Math.max(0, (ty - sy) * 12 + (tm - sm) - (td < sd ? 1 : 0));
    if (months) elapsed = Math.min(elapsed, months);
  }
  const paid = start && start > today ? 0 : n(car.initial_payment) + elapsed * n(car.monthly_payment);
  return { kind: "contract" as const, total, paid, months, missing: total <= 0 };
}

/* ── finish this car ───────────────────────────────────────────────────── */

/**
 * Cars added before the three-step form were asked for all of this then, so the
 * box is only for cars added from this moment on.
 */
const FINISH_CAR_SINCE = "2026-12-29T00:00:00Z";

type NewCar = SiteCar &
  Bought & {
    created_at?: string | null;
    vin?: string | null;
    acquisition_date?: string | null;
    daily_mileage?: number | null;
    weekly_mileage?: number | null;
    monthly_mileage?: number | null;
  };

export type FinishItem = { key: "miles" | "dates" | "cost" | "vin"; text: string; why: string; fix: EditKind };

/** What the three-step form left for later and nobody has added yet. `unlimited`: staff said no mile limit is right. */
export function finishItems(car: NewCar, today: string, unlimited: boolean): FinishItem[] {
  if (isRetired(car) || !car.created_at || Date.parse(car.created_at) < Date.parse(FINISH_CAR_SINCE)) return [];
  const out: FinishItem[] = [];
  if (!unlimited && !car.daily_mileage && !car.weekly_mileage && !car.monthly_mileage) {
    out.push({ key: "miles", text: "Mileage included", why: "Unlimited until you set it, so nothing extra is charged", fix: "miles" });
  }
  // Every car is registered; not every state inspects.
  if (!car.tax_due_date) {
    out.push({
      key: "dates",
      text: car.mot_due_date ? "Registration date" : "Inspection and registration dates",
      why: "So you are reminded before they are due",
      fix: "dates",
    });
  }
  const cost = carCost(car, today);
  if (cost.total <= 0 || (cost.kind === "price" && !car.acquisition_date)) {
    out.push({ key: "cost", text: "What you paid", why: "So this car's profit is right", fix: "cost" });
  }
  if (!car.vin?.trim()) out.push({ key: "vin", text: "VIN", why: "Only your staff see it", fix: "car" });
  return out;
}

/** The reminder for a car's inspection or registration date: the words and stages the older Add form uses. */
export function dueReminder(
  car: { id: string; reg: string; make: string | null; model: string | null },
  field: "mot_due_date" | "tax_due_date",
  due: string,
  today: string,
) {
  const inspection = field === "mot_due_date";
  const days = Math.round((Date.parse(due) - Date.parse(today)) / 86_400_000);
  const stage = days <= 0 ? "0D" : days <= 7 ? "7D" : days <= 14 ? "14D" : "30D";
  const name = [car.make, car.model].filter(Boolean).join(" ");
  const what = inspection ? "Inspection" : "Registration";
  return {
    rule_code: `${inspection ? "MOT" : "TAX"}_${stage}`,
    object_type: "Vehicle",
    object_id: car.id,
    title: `${what} due soon — ${car.reg} (${days > 0 ? `${days} days` : "overdue"})`,
    message: `${what} for ${car.reg} (${name}) due on ${due}. Please ${inspection ? "schedule inspection" : "renew"}.`,
    due_on: due,
    remind_on: today,
    severity: days <= 0 ? "critical" : days <= 7 ? "warning" : "info",
    context: { vehicle_id: car.id, reg: car.reg, make: car.make, model: car.model, due_date: due, days_until: Math.max(0, days) },
    status: "pending",
  };
}
