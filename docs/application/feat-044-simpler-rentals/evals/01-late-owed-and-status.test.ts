import { describe, expect, it } from "vitest";
import {
  countStatuses,
  handoverAnswer,
  lateWords,
  openRentalStatus,
  owedCents,
  owedState,
  RENTAL_STATUS_BUTTONS,
  rentalDaysLate,
} from "../../../../apps/portal/src/components/rentals-v2/rental-late";

const NY = "America/New_York";
const at = (iso: string) => Date.parse(iso);
const out = (end: string, time: string | null = null, more: object = {}) => ({ status: "Active", end_date: end, return_time: time, ...more });

describe("01 late, owed and the status buttons", () => {
  // The rows of the spec's first Worked examples table, in order. New York is UTC-5 in December.
  it.each([
    [1, "2026-12-01", "10:00", "2026-12-28T12:00:00Z", 27],
    [2, "2026-12-09", "10:00", "2026-12-28T12:00:00Z", 19],
    [3, "2026-12-28", "10:00", "2026-12-28T15:30:00Z", 0],
    [4, "2026-12-28", "10:00", "2026-12-28T16:01:00Z", 1],
    [5, "2026-12-27", "10:00", "2026-12-28T15:59:00Z", 1],
    [6, "2026-12-27", "10:00", "2026-12-28T16:01:00Z", 2],
    [7, "2026-12-27", null, "2026-12-28T05:30:00Z", 0],
    [8, "2026-12-27", null, "2026-12-28T06:00:00Z", 1],
    [9, "2027-01-15", "10:00", "2026-12-28T12:00:00Z", 0],
  ])("01.2 #%i due %s at %s, seen at %s, is %i days late", (_row, end, time, now, days) => {
    expect(rentalDaysLate(out(end, time), NY, at(now))).toBe(days);
  });

  it("01.2 a rental that renews by itself, or has no end, is never late", () => {
    const now = at("2026-12-28T12:00:00Z");
    expect(rentalDaysLate(out("2026-12-01", null, { auto_extend_enabled: true }), NY, now)).toBe(0);
    expect(rentalDaysLate({ status: "Active", end_date: null }, NY, now)).toBe(0);
  });

  it.each(["Pending", "Closed", "Cancelled", "Rejected"])("01.3 a %s rental is never late", (status) => {
    expect(rentalDaysLate({ status, end_date: "2026-12-01" }, NY, at("2026-12-28T12:00:00Z"))).toBe(0);
  });

  it("01.1 an open rental past its day is Late, never Completed", () => {
    expect(openRentalStatus("Completed", "Active", 27)).toBe("Late");
    expect(openRentalStatus("Active", "Active", 1)).toBe("Late");
  });

  it("01.4 inside the hour of grace it is still Active, and only a closed one is Completed", () => {
    expect(openRentalStatus("Completed", "Active", 0)).toBe("Active");
    expect(openRentalStatus("Completed", "Closed", 0)).toBe("Completed");
    for (const word of ["Pending", "Upcoming", "Cancelled", "Rejected"]) expect(openRentalStatus(word, word, 0)).toBe(word);
    expect(openRentalStatus("Upcoming", "Active", 0)).toBe("Upcoming");
  });

  it("01.1 says 1 day and 27 days", () => {
    expect(lateWords(1)).toBe("1 day late");
    expect(lateWords(27)).toBe("27 days late");
  });

  it("01.5 the counts add up to every rental, one each", () => {
    const words = ["Late", "Late", "Active", "Pending", "Completed", "Rejected"];
    const counts = countStatuses(words);
    expect(counts).toEqual({ Late: 2, Active: 1, Pending: 1, Completed: 1, Rejected: 1 });
    expect(Object.values(counts).reduce((a, b) => a + b, 0)).toBe(words.length);
    for (const word of words) expect(RENTAL_STATUS_BUTTONS).toContain(word);
    expect(RENTAL_STATUS_BUTTONS[0]).toBe("Late");
  });

  // The rows of the spec's second Worked examples table, in order.
  it.each([
    [1, "Active", [100, 24.3], 45520, 12430, "owed"],
    [2, "Active", [0, 0], 45536, 0, "paid"],
    [3, "Closed", [50.85], 20000, 5085, "owed"],
    [4, "Pending", [], 0, 0, "none"],
    [5, "Cancelled", [300], 30000, 30000, "none"],
    [6, "Active", [0.1, 0.2], 30, 30, "owed"],
    [7, "Active", ["12.50", null], 1250, 1250, "owed"],
    [8, "Active", [-20], 5000, 0, "paid"],
  ])("01.7 #%i %s with %j left of %i cents owes %i (%s)", (_row, status, left, charged, cents, state) => {
    const owed = owedCents(left as (number | string | null)[]);
    expect(owed).toBe(cents);
    expect(Number.isInteger(owed)).toBe(true);
    expect(owedState(status as string, charged as number, owed)).toBe(state);
  });
});

describe("02 what the rental page says", () => {
  it("02.3 where the car is", () => {
    expect(handoverAnswer("Pending", false, false, 0)).toEqual({ text: "Not picked up yet", done: false, alert: false });
    expect(handoverAnswer("Active", true, false, 0)).toEqual({ text: "Car is out", done: true, alert: false });
    expect(handoverAnswer("Active", true, false, 27)).toEqual({ text: "Not back yet", done: true, alert: true });
    expect(handoverAnswer("Active", false, false, 27).text).toBe("Not back yet");
    expect(handoverAnswer("Closed", true, true, 0).text).toBe("Returned");
    expect(handoverAnswer("Closed", false, false, 0).text).toBe("Returned");
    expect(handoverAnswer("Cancelled", false, false, 0)).toEqual({ text: "Not needed", done: false, alert: false });
  });
});
