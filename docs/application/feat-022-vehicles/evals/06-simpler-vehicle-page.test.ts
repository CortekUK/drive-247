import { describe, expect, it } from "vitest";
import { expenseAmountProblem, expenseDay, groupSpendByMonth, receiptProblem } from "../../../../apps/portal/src/lib/expense-utils";
import {
  blockDraftProblem,
  canRemovePhoto,
  carCost,
  carMatchesSearch,
  changedFields,
  costProblem,
  datesProblem,
  eventText,
  offSiteReasons,
  plateTakenText,
  shownCarStatus,
  sortBookings,
  vehicleFieldError,
} from "../../../../apps/portal/src/components/vehicles-v2/vehicle-rules";
import { readVehicleView, vehicleHref } from "../../../../apps/portal/src/components/vehicles-v2/vehicle-view";

const TODAY = "2026-12-27";
/** An ordinary car the booking site shows. */
const CAR = {
  status: "Available",
  daily_rent: 45,
  weekly_rent: 280,
  monthly_rent: 1000,
  available_daily: true,
  available_weekly: true,
  available_monthly: true,
  tax_due_date: "2027-06-01",
  mot_due_date: null,
};
const keys = (car: object) => offSiteReasons({ ...CAR, ...car }, TODAY).map((r) => r.key);

describe("06 photos", () => {
  it.each([[0, false], [1, false], [2, true], [9, true]])("06.17 a car with %i photos: one may be removed %s", (count, may) => {
    expect(canRemovePhoto(count)).toBe(may);
  });
});

describe("06 finding a car", () => {
  const car = { year: 2023, make: "Ford", model: "Fusion", reg: "QA-VT-01", colour: "Blue" };
  it.each([
    ["ford fusion", true],
    ["2023 Ford", true],
    ["fusion blue", true],
    ["qa-vt", true],
    ["  ", true],
    ["ford civic", false],
    ["2022 ford", false],
  ])("06.23 '%s' finds the 2023 Ford Fusion: %s", (typed, found) => expect(carMatchesSearch(car, typed)).toBe(found));
  it("06.23 a car with nothing filled in is not a crash", () => {
    expect(carMatchesSearch({ reg: null, make: null, model: null, year: null, colour: null }, "ford")).toBe(false);
  });
  it("06.20 the words for a taken plate", () => {
    expect(plateTakenText(" nwd-1042 ")).toBe("You already have a car with plate NWD-1042.");
  });
});

describe("06 activity", () => {
  const money = (n: number) => `$${n.toLocaleString("en-US")}`;
  it.each([
    ["disposal", "Vehicle sold for 9000 (gain 700)", "Retired, sold for $9,000"],
    ["disposal", "Vehicle sold for 0 (loss 8300)", "Retired"],
    ["disposal", "Disposal reversed - vehicle returned to available", "Retire undone, back in the fleet"],
    ["service_removed", "New tires @ 31000", "Removed service: New tires @ 31000"],
    ["service_added", "New tires @ 31000", "New tires @ 31000"],
  ])("06.26 %s '%s'", (event_type, summary, says) => expect(eventText({ event_type, summary }, money)).toBe(says));
});

describe("06 expenses", () => {
  // Built from the local clock, so it holds in whatever timezone this runs in.
  it.each([[0, 5], [12, 0], [20, 0], [23, 59]])("06.24 the 28th at %i:%i is the 28th", (hour, minute) => {
    const at = new Date(2026, 11, 28, hour, minute).toISOString();
    expect(expenseDay(at)).toBe("2026-12-28");
  });
  it("06.24 the last evening of a month stays in that month", () => {
    const at = new Date(2026, 10, 30, 23, 30).toISOString();
    expect(groupSpendByMonth([{ amount: 25.5, expense_at: at }])).toEqual([{ key: "2026-11", month: "Nov 2026", total: 25.5 }]);
  });
  it("06.24 a plain day is that day, and nothing is nothing", () => {
    expect(expenseDay("2026-12-28")).toBe("2026-12-28");
    expect(expenseDay(null)).toBe("");
    expect(expenseDay("not a date")).toBe("");
  });
  it.each([
    ["image/jpeg", 1000, null],
    ["application/pdf", 10 * 1024 * 1024, null],
    ["application/pdf", 10 * 1024 * 1024 + 1, /10MB/],
    ["application/x-msdownload", 1000, /JPG, PNG, WebP or PDF/],
    ["", 1000, /JPG, PNG, WebP or PDF/],
  ])("06.25 a receipt of type '%s', %i bytes", (type, size, why) => {
    const problem = receiptProblem({ type, size });
    if (why) expect(problem).toMatch(why as RegExp);
    else expect(problem).toBeNull();
  });
  it.each([[0.01], [0.29], [25.5], [1.1], [9_999_999.99]])("06.25 an amount of %s is allowed", (amount) =>
    expect(expenseAmountProblem(amount)).toBeNull(),
  );
  it.each([
    [0, /greater than 0/],
    [-5, /greater than 0/],
    [10.999, /2 decimal/],
    [10_000_000, /too much/],
  ])("06.25 an amount of %s is refused", (amount, why) => expect(expenseAmountProblem(amount)).toMatch(why));
});

describe("06 the page's addresses", () => {
  const at = (query: string) => {
    const q = new URLSearchParams(query);
    return readVehicleView(q.get("section"), q.get("tab"));
  };
  const place = (tab: string, window: string | null = null, fold: string | null = null) => ({ tab, window, fold });

  it.each([
    ["", place("details")],
    ["tab=details", place("details")],
    ["tab=bookings", place("bookings")],
    ["tab=money", place("money")],
  ])("06.2 the three tabs: %s", (query, expected) => expect(at(query)).toEqual(expected));

  it.each([
    ["section=vehicle", place("details")],
    ["section=rates", place("details")],
    ["section=addons", place("details", null, "extras")],
    ["section=availability", place("bookings")],
    ["section=pickup", place("details")],
    ["section=upkeep", place("details", null, "service")],
    ["section=keys", place("details", null, "service")],
    ["section=listing", place("details", "status")],
    ["section=money", place("money")],
  ])("06.15 the nine old sections still open: %s", (query, expected) => expect(at(query)).toEqual(expected));

  it("06.15 the link from the profit page still opens Money", () => {
    expect(at("tab=pl&month=2026-12&from=monthly")).toEqual(place("money"));
  });

  it("06.15 an address nobody knows is the Details tab, not a blank page", () => {
    expect(at("section=nonsense")).toEqual(place("details"));
    expect(at("section=constructor")).toEqual(place("details"));
  });

  it("06.14 a window opens over the tab it was opened from", () => {
    expect(vehicleHref("c1", "money", "activity")).toBe("/vehicles/c1?tab=money&section=activity");
    expect(at("tab=money&section=activity")).toEqual(place("money", "activity"));
    expect(at("tab=details&section=service")).toEqual(place("details", null, "service"));
  });
});

describe("06 why customers can't see it, and its status", () => {
  it("06.6 an ordinary car has no reasons", () => expect(keys({})).toEqual([]));
  it.each([
    [{ is_disposed: true, is_paused: true }, ["retired"]],
    [{ tax_due_date: "2026-12-26" }, ["registration"]],
    [{ mot_due_date: "2026-12-26" }, ["inspection"]],
    [{ available_daily: false, available_weekly: false, available_monthly: false }, ["lengths"]],
    [{ daily_rent: 0, weekly_rent: null, monthly_rent: null }, ["price"]],
    [{ is_paused: true }, ["paused"]],
    [{ show_on_website: false }, ["website"]],
    [{ status: "Maintenance" }, ["status"]],
  ])("06.6 each reason: %j", (car, expected) => expect(keys(car)).toEqual(expected));

  it("06.6 a date that is today has not passed yet", () => expect(keys({ tax_due_date: TODAY })).toEqual([]));
  it("06.6 a car priced only by the week is on the website", () => {
    expect(keys({ daily_rent: null, monthly_rent: null, available_daily: false })).toEqual([]);
    expect(keys({ daily_rent: null, monthly_rent: null, available_weekly: false })).toEqual(["price"]);
  });

  it.each([
    ["Available", {}, "Available"],
    ["Available", { tax_due_date: "2026-12-01" }, "Not on website"],
    ["Paused", { is_paused: true }, "Paused"],
    ["Rented", { status: "Rented", tax_due_date: "2026-12-01" }, "Rented"],
    ["Unavailable", { available_daily: false, available_weekly: false, available_monthly: false }, "Unavailable"],
    ["Rented", { status: "Rented", is_disposed: true }, "Retired"],
    ["Disposed", { status: "Disposed" }, "Retired"],
  ])("06.4 one status: %s %j reads %s", (resolved, car, label) =>
    expect(shownCarStatus(resolved, { ...CAR, ...car }, TODAY).label).toBe(label),
  );
});

describe("06 what may be saved", () => {
  it.each([
    ["make", "  ", false],
    ["reg", "", false],
    ["colour", "", false],
    ["year", 1899, false],
    ["year", 2022, true],
    ["vin", "abc", false],
    ["vin", "", true],
    ["vin", "1HGCM82633A004352", true],
  ])("06.8 %s = %j", (field, value, ok) => expect(vehicleFieldError(field, value) === null).toBe(ok));

  it("06.8 a date needs a full year, and a warranty ends after it starts", () => {
    expect(datesProblem({}, { tax_due_date: "0202-01-01" })).toMatch(/four-digit/);
    const both = { warranty_start_date: "2026-05-01", warranty_end_date: "2026-04-01" };
    expect(datesProblem(both, { warranty_end_date: "2026-04-01" })).toMatch(/after it starts/);
    // Not touched in this window, so it does not hold up a new registration date.
    expect(datesProblem(both, { tax_due_date: "2027-01-01" })).toBeNull();
  });

  it("06.8 a contract can't start more than a year ahead", () => {
    expect(costProblem({ finance_start_date: "2027-12-27" }, TODAY)).toBeNull();
    expect(costProblem({ finance_start_date: "2027-12-28" }, TODAY)).toMatch(/year ahead/);
  });

  it("06.9 only what really changed is saved", () => {
    const saved = { make: "Nissan", reg: "NWD-5190", vin: null as string | null, daily_rent: 45 };
    expect(changedFields(saved, { make: "Nissan ", reg: "nwd-5190", vin: "", daily_rent: 45 })).toEqual({});
    expect(changedFields(saved, { daily_rent: 50 })).toEqual({ daily_rent: 50 });
  });
});

describe("06 bookings", () => {
  const r = (id: string, start_date: string, end_date: string, status: string) => ({ id, start_date, end_date, status });
  it("06.11 now, then next, then the past", () => {
    const rows = [
      r("past-old", "2026-01-01", "2026-01-05", "Completed"),
      r("next-late", "2027-03-01", "2027-03-05", "Pending"),
      r("past-new", "2026-11-01", "2026-11-05", "Completed"),
      r("next-soon", "2027-01-02", "2027-01-04", "Confirmed"),
      r("late-back", "2026-12-01", "2026-12-05", "Active"),
      r("cancelled", "2027-01-01", "2027-01-03", "Cancelled"),
    ];
    expect(sortBookings(rows, TODAY).map((x) => x.id)).toEqual([
      "late-back",
      "next-soon",
      "next-late",
      "cancelled",
      "past-new",
      "past-old",
    ]);
  });

  const blocked = [{ start_date: "2027-01-10", end_date: "2027-01-12", reason: "Service" }];
  it.each([
    ["2027-01-05", "2027-01-04", /before the first/],
    ["2026-12-01", "2026-12-05", /already passed/],
    ["2027-01-12", "2027-01-14", /already blocked/],
    ["0202-01-12", "2027-01-14", /four-digit/],
  ])("06.12 refused: %s to %s", (from, to, why) => expect(blockDraftProblem({ from, to }, blocked, TODAY)).toMatch(why));
  it("06.12 allowed: one day, and a block that already started", () => {
    expect(blockDraftProblem({ from: "2027-01-13", to: "2027-01-13" }, blocked, TODAY)).toBeNull();
    expect(blockDraftProblem({ from: "2026-12-20", to: "2026-12-30" }, blocked, TODAY)).toBeNull();
  });
});

describe("06 what it cost", () => {
  // The rows of the spec's Worked examples table, in order.
  it.each([
    [1, 2000, 300, 36, 5000, "2026-01-15", 17800, 5300],
    [2, 2000, 300, 36, 0, "2027-01-15", 12800, 0],
    [3, 0, 250, 12, 0, "2024-01-01", 3000, 3000],
    [4, 500, 400, 24, 0, "2026-11-27", 10100, 900],
    [5, 500, 400, 24, 0, "2026-11-28", 10100, 500],
  ])("06.13 #%i", (_row, initial_payment, monthly_payment, term_months, balloon, finance_start_date, total, paid) => {
    const cost = carCost(
      { acquisition_type: "Finance", initial_payment, monthly_payment, term_months, balloon, finance_start_date },
      TODAY,
    );
    expect([cost.total, cost.paid]).toEqual([total, paid]);
  });
  it("06.13 a bought car costs its price, and says when the price is missing", () => {
    expect(carCost({ acquisition_type: "Purchase", purchase_price: 18000 }, TODAY)).toMatchObject({ total: 18000, missing: false });
    expect(carCost({ acquisition_type: "Purchase" }, TODAY).missing).toBe(true);
    expect(carCost({ acquisition_type: "Lease" }, TODAY).missing).toBe(true);
  });
});
