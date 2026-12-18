// Split payments (feat-033): the sums, and nothing else.
//
// One rental, one end date. A long rental can be paid in parts: the first part
// when it is booked, each later part one day before the days it covers.
//
//   90 days at $60 a day, split every 30   ->  $1,800 today, $1,800, $1,800
//   10 days at $60 a day, split every 7    ->  $420 today, then $180
//   $840 rental + $50 delivery, every 7    ->  $470 today, then $420
//
// What is split is the RENTAL price (after any discount) and its tax. Everything
// else is taken once, with the first payment: delivery, extras, the service fee,
// unlimited mileage, cover, and a deposit the company charges.
//
// Pure: no imports, no Deno, no network. The booking site, the portal and the
// edge functions all read this one file, so they can never disagree by a cent.
// Money is whole cents everywhere in here.

/** One part of the rental: the days it covers and what is taken for them. */
export interface SplitPeriod {
  /** 1 for the payment taken at booking. */
  seq: number;
  /** First day covered, YYYY-MM-DD. */
  start: string;
  /** The day after the last day covered (the next part's first day, or the return day). */
  end: string;
  days: number;
  /** The day the money is taken: the booking day for part 1, the day before `start` after that. */
  chargeOn: string;
  rentalCents: number;
  taxCents: number;
  /** rentalCents + taxCents. The first part's one-off costs are NOT in here; see `firstTotalCents`. */
  totalCents: number;
}

export interface SplitInput {
  /** Pickup day, YYYY-MM-DD. */
  startDate: string;
  /** Whole rental days (the price engine's own count). */
  days: number;
  /** Days between payments, or null to pay everything at once. */
  everyDays: number | null;
  /** The rental price after any discount, for the whole rental. */
  rentalCents: number;
  /** Tax on the rental price, for the whole rental. */
  taxCents: number;
  /** Everything taken once with the first payment, the deposit not included. */
  oneOffCents: number;
  /** A deposit the company charges (not one it only holds). Never split. */
  depositCents: number;
  /** The day the booking is made, YYYY-MM-DD: when the first payment is taken. */
  today: string;
}

export interface SplitSchedule {
  /** False when the rental is paid all at once (one part). */
  split: boolean;
  everyDays: number | null;
  periods: SplitPeriod[];
  /** Taken at booking: part 1, its tax, every one-off cost and a charged deposit. */
  firstTotalCents: number;
  /** Everything still to come after the first payment. */
  laterTotalCents: number;
  grandTotalCents: number;
  /** The rental price for one day, for late days and for staying longer. */
  dailyRateCents: number;
}

export const MIN_EVERY_DAYS = 1;
export const MAX_EVERY_DAYS = 365;
/** What a company starts with when it switches Split payments on. */
export const DEFAULT_EVERY_DAYS = 30;

/** A whole number of days a company may split by, or null. */
export function cleanEveryDays(value: unknown): number | null {
  const n = typeof value === "string" && value.trim() !== "" ? Number(value) : value;
  if (typeof n !== "number" || !Number.isFinite(n)) return null;
  const whole = Math.floor(n);
  return whole >= MIN_EVERY_DAYS && whole <= MAX_EVERY_DAYS ? whole : null;
}

/** Is there anything to split? Only a rental longer than one part, with a price. */
export function isSplit(days: number, everyDays: number | null, rentalCents = 1): boolean {
  return everyDays !== null && Number.isInteger(days) && days > everyDays && rentalCents > 0;
}

/** YYYY-MM-DD plus n days. Calendar days, with no time zone in it. */
export function addDays(iso: string, n: number): string {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + n));
  return date.toISOString().slice(0, 10);
}

/** Whole days from `from` to `to` (YYYY-MM-DD). Negative when `to` is earlier. */
export function daysBetween(from: string, to: string): number {
  const at = (iso: string) => {
    const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((at(to) - at(from)) / 86_400_000);
}

/**
 * Share `totalCents` out by `weights`, to the cent, with nothing lost: each
 * share is the running total rounded, less what was already given. So the
 * shares always add up to the total and no share is more than a cent off.
 */
export function shareOut(totalCents: number, weights: readonly number[]): number[] {
  const whole = weights.reduce((sum, w) => sum + w, 0);
  if (whole <= 0) return weights.map((_, i) => (i === 0 ? totalCents : 0));
  let given = 0;
  let running = 0;
  return weights.map((w) => {
    running += w;
    const upTo = Math.round((totalCents * running) / whole);
    const share = upTo - given;
    given = upTo;
    return share;
  });
}

/** The days of a rental cut into parts of `everyDays`; the last part takes what is left. */
function cutDays(days: number, everyDays: number | null): number[] {
  if (everyDays === null || days <= everyDays) return [Math.max(days, 0)];
  const parts: number[] = [];
  for (let left = days; left > 0; left -= everyDays) parts.push(Math.min(everyDays, left));
  return parts;
}

/** The payments of a rental: one when it is paid at once, more when it is split. */
export function buildSchedule(input: SplitInput): SplitSchedule {
  const everyDays = isSplit(input.days, input.everyDays, input.rentalCents) ? input.everyDays : null;
  const parts = cutDays(input.days, everyDays);
  const rental = shareOut(input.rentalCents, parts);
  // Tax follows the rental money, not the days, so each part's tax is its own price's tax.
  const tax = shareOut(input.taxCents, input.rentalCents > 0 ? rental : parts);

  let offset = 0;
  const periods: SplitPeriod[] = parts.map((days, i) => {
    const start = addDays(input.startDate, offset);
    offset += days;
    return {
      seq: i + 1,
      start,
      end: addDays(input.startDate, offset),
      days,
      chargeOn: i === 0 ? input.today : addDays(start, -1),
      rentalCents: rental[i],
      taxCents: tax[i],
      totalCents: rental[i] + tax[i],
    };
  });

  const firstTotalCents = periods[0].totalCents + input.oneOffCents + input.depositCents;
  const laterTotalCents = periods.slice(1).reduce((sum, p) => sum + p.totalCents, 0);
  return {
    split: periods.length > 1,
    everyDays: periods.length > 1 ? everyDays : null,
    periods,
    firstTotalCents,
    laterTotalCents,
    grandTotalCents: firstTotalCents + laterTotalCents,
    // A same-day rental is one day's price.
    dailyRateCents: Math.round(input.rentalCents / Math.max(input.days, 1)),
  };
}

export interface ExtensionInput {
  /** The return day before staying longer: the new days start here. */
  fromDate: string;
  /** The new return day. */
  toDate: string;
  /** Days between payments on this rental, or null when it is paid at once. */
  everyDays: number | null;
  /** The rental price of the new days, all of them. */
  rentalCents: number;
  /** Tax on that. */
  taxCents: number;
  /** The last part number the rental already has. */
  lastSeq: number;
  /** The day it is agreed: a part that should already have been taken is taken that day. */
  today: string;
}

/**
 * The payments for staying longer. The new days follow the rental's own split,
 * counted from the old return day. Paid at once: one payment for all of them.
 */
export function extensionPeriods(input: ExtensionInput): SplitPeriod[] {
  const days = daysBetween(input.fromDate, input.toDate);
  if (days <= 0) return [];
  const parts = cutDays(days, input.everyDays);
  const rental = shareOut(input.rentalCents, parts);
  const tax = shareOut(input.taxCents, input.rentalCents > 0 ? rental : parts);
  let offset = 0;
  return parts.map((partDays, i) => {
    const start = addDays(input.fromDate, offset);
    offset += partDays;
    const dayBefore = addDays(start, -1);
    return {
      seq: input.lastSeq + i + 1,
      start,
      end: addDays(input.fromDate, offset),
      days: partDays,
      chargeOn: dayBefore < input.today ? input.today : dayBefore,
      rentalCents: rental[i],
      taxCents: tax[i],
      totalCents: rental[i] + tax[i],
    };
  });
}

/** Tax on `rentalCents` at the rate the rental itself was taxed at. */
export function taxAtRentalRate(rentalCents: number, rentalTotalCents: number, taxTotalCents: number): number {
  if (rentalTotalCents <= 0 || taxTotalCents <= 0) return 0;
  return Math.round((rentalCents * taxTotalCents) / rentalTotalCents);
}

/** An hour of grace before a return counts as late. */
export const LATE_GRACE_MS = 60 * 60 * 1000;

/**
 * How many days late a car is. An hour of grace, at the return time and at
 * each day after it: 30 minutes late is not late, 2 hours late is 1 day, and
 * 2 days and 30 minutes late is still 2 days.
 */
export function lateDays(dueMs: number, nowMs: number): number {
  const over = nowMs - dueMs;
  if (!Number.isFinite(over) || over <= LATE_GRACE_MS) return 0;
  return Math.floor((over - LATE_GRACE_MS) / 86_400_000) + 1;
}

/**
 * The moment a wall-clock time happens in a time zone, in milliseconds.
 * `time` is HH:MM (or HH:MM:SS); a missing time is the end of that day.
 */
export function zonedMs(dateIso: string, time: string | null | undefined, timeZone: string): number {
  const [y, m, d] = dateIso.slice(0, 10).split("-").map(Number);
  const [hh, mm] = (time && /^\d{1,2}:\d{2}/.test(time) ? time : "23:59").split(":").map(Number);
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  const offsetAt = (ms: number): number => {
    try {
      const parts = new Intl.DateTimeFormat("en-US", {
        timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit",
      }).formatToParts(new Date(ms));
      const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
      return Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second")) - ms;
    } catch {
      return 0;
    }
  };
  // Twice, so a time just after a clock change still lands on the right side of it.
  const first = guess - offsetAt(guess);
  return guess - offsetAt(first);
}

/** Today's date in a time zone, YYYY-MM-DD. */
export function todayIn(timeZone: string, nowMs: number = Date.now()): string {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(nowMs));
  } catch {
    return new Date(nowMs).toISOString().slice(0, 10);
  }
}

/** The hour of the day in a time zone, 0 to 23. */
export function hourIn(timeZone: string, nowMs: number = Date.now()): number {
  try {
    return Number(new Intl.DateTimeFormat("en-US", { timeZone, hourCycle: "h23", hour: "2-digit" }).format(new Date(nowMs)));
  } catch {
    return new Date(nowMs).getUTCHours();
  }
}

/** Cents as plain dollars with two decimals, for the database's numeric columns. */
export const centsToAmount = (cents: number): number => Math.round(cents) / 100;

/** A numeric column (number, string or null) as whole cents. */
export function amountToCents(value: unknown): number {
  const n = typeof value === "string" ? Number(value) : value;
  if (typeof n !== "number" || !Number.isFinite(n)) return 0;
  return Math.round(Number((n * 100).toPrecision(12)));
}

/** How a payment stands. `billed` rows are "due" until paid, "failed" once a card was refused. */
export type SplitState = "scheduled" | "due" | "failed" | "paid" | "cancelled";

/** The state of one payment, from what is stored and what is still owed on it. */
export function splitState(row: { status: string; remainingCents: number; attempts: number; lastError: string | null }): SplitState {
  if (row.status === "cancelled") return "cancelled";
  if (row.status !== "billed") return "scheduled";
  if (row.remainingCents <= 0) return "paid";
  return row.attempts > 0 && row.lastError ? "failed" : "due";
}

/** A card is tried twice: the day it is due, and once more the next day. Then the company decides. */
export const MAX_CARD_ATTEMPTS = 2;

/** A payment link holds the car this long before the booking is let go. */
export const LINK_HOLD_HOURS = 24;

/**
 * When an unpaid booking stops holding its car: 24 hours after it was made, or
 * the pickup time if that comes first.
 */
export function linkHoldEndsMs(createdMs: number, pickupMs: number): number {
  const day = createdMs + LINK_HOLD_HOURS * 3_600_000;
  return Number.isFinite(pickupMs) && pickupMs > createdMs ? Math.min(day, pickupMs) : day;
}
