/**
 * Is a rental late, and what does it still owe, in the words staff read
 * (feat-044 spec 01). The list and the rental page both ask here, so they can
 * never say different things about one rental.
 *
 * A rental stays Active until somebody marks the car as returned. The list used
 * to call one "Completed" as soon as its return day passed, which hid every car
 * that had not come back.
 *
 * Plain on purpose: no React and no "@/" imports, so Vitest can load it.
 */
import { lateDays, zonedMs } from "../../../../../supabase/functions/_shared/split-payments-rules";

export interface LateRental {
  status?: string | null;
  end_date?: string | null;
  return_time?: string | null;
  auto_extend_enabled?: boolean | null;
}

const lower = (v: unknown) => String(v ?? "").trim().toLowerCase();

/**
 * Whole days late, 0 when it is not. The same sum as the bill for late days (an
 * hour of grace, on the company's own clock). A rental that renews by itself has
 * no day to be late for.
 */
export function rentalDaysLate(r: LateRental, timeZone: string | null | undefined, nowMs: number = Date.now()): number {
  if (lower(r.status) !== "active" || !r.end_date || r.auto_extend_enabled) return 0;
  return lateDays(zonedMs(r.end_date, r.return_time, timeZone || "America/New_York"), nowMs);
}

/** "1 day late", "27 days late". */
export const lateWords = (days: number) => `${days} ${days === 1 ? "day" : "days"} late`;

/**
 * The list's word. `word` is getRentalStatus's, which says "Completed" for
 * anything past its return time; only a rental that was closed is completed.
 */
export function openRentalStatus(word: string, dbStatus: string | null | undefined, daysLate: number): string {
  if (lower(dbStatus) !== "active") return word;
  if (daysLate > 0) return "Late";
  return word === "Completed" ? "Active" : word;
}

/** The buttons above the list, in order. Rejected is shown only when there is one. */
export const RENTAL_STATUS_BUTTONS = ["Late", "Active", "Upcoming", "Pending", "Completed", "Cancelled", "Rejected"] as const;

/** How many rentals have each status. */
export function countStatuses(words: readonly string[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const word of words) counts[word] = (counts[word] ?? 0) + 1;
  return counts;
}

/** Nothing is collected on a rental that never ran. */
export const neverRan = (dbStatus: string | null | undefined) => ["cancelled", "canceled", "rejected"].includes(lower(dbStatus));

/** What is still to pay, in whole cents. */
export function owedCents(remaining: readonly (number | string | null | undefined)[]): number {
  return Math.max(0, remaining.reduce<number>((sum, n) => sum + Math.round((Number(n) || 0) * 100), 0));
}

export type OwedState = "owed" | "paid" | "none";

/** Owed money, everything paid, or nothing to say (never charged, or never ran). */
export function owedState(dbStatus: string | null | undefined, chargedCents: number, owed: number): OwedState {
  if (neverRan(dbStatus) || chargedCents <= 0) return "none";
  return owed > 0 ? "owed" : "paid";
}

/** Where the car is, for the left list. `done` is grey when the stage still has something to do. */
export function handoverAnswer(
  dbStatus: string | null | undefined,
  given: boolean,
  received: boolean,
  daysLate: number,
): { text: string; done: boolean; alert: boolean } {
  const s = lower(dbStatus);
  if (neverRan(s)) return { text: "Not needed", done: false, alert: false };
  if (received || s === "closed" || s === "completed") return { text: "Returned", done: true, alert: false };
  if (daysLate > 0) return { text: "Not back yet", done: true, alert: true };
  if (given || s === "active") return { text: "Car is out", done: true, alert: false };
  return { text: "Not picked up yet", done: false, alert: false };
}
