import { describe, expect, it } from "vitest";
import { dueReminder, finishItems } from "../../../../apps/portal/src/components/vehicles-v2/vehicle-rules";

const TODAY = "2026-12-29";
/** A car exactly as the three-step form saves it. */
const NEW_CAR = {
  created_at: "2026-12-29T10:00:00+00:00",
  status: "Available",
  acquisition_type: "Purchase",
  purchase_price: null,
  acquisition_date: null,
  vin: null,
  daily_mileage: null,
  weekly_mileage: null,
  monthly_mileage: null,
  mot_due_date: null,
  tax_due_date: null,
};
const left = (car: object = {}, unlimited = false) =>
  finishItems({ ...NEW_CAR, ...car }, TODAY, unlimited).map((i) => i.key);

describe("07 finish this car", () => {
  it("07.6 a new car lists all four, each with its window", () => {
    expect(finishItems(NEW_CAR, TODAY, false).map((i) => [i.key, i.fix])).toEqual([
      ["miles", "miles"],
      ["dates", "dates"],
      ["cost", "cost"],
      ["vin", "car"],
    ]);
  });
  it.each([
    ["any one mileage", { weekly_mileage: 900 }, ["dates", "cost", "vin"]],
    ["a VIN", { vin: "1HGCM82633A004352" }, ["miles", "dates", "cost"]],
    ["a VIN of spaces", { vin: "  " }, ["miles", "dates", "cost", "vin"]],
  ])("07.7 %s", (_what, car, keys) => {
    expect(left(car)).toEqual(keys);
  });
  it("07.7 a finished car shows nothing", () => {
    expect(
      left({ daily_mileage: 150, tax_due_date: "2027-06-01", purchase_price: 18000, acquisition_date: "2026-12-01", vin: "1HGCM82633A004352" }),
    ).toEqual([]);
  });
  it.each([
    ["a price with no date", { purchase_price: 18000 }, true],
    ["a date with no price", { acquisition_date: "2026-12-01" }, true],
    ["a price and a date", { purchase_price: 18000, acquisition_date: "2026-12-01" }, false],
    ["finance with no payments", { acquisition_type: "Finance" }, true],
    ["finance with payments", { acquisition_type: "Finance", monthly_payment: 300, term_months: 36 }, false],
  ])("07.8 %s: still asked %s", (_what, car, asked) => {
    expect(left(car).includes("cost")).toBe(asked);
  });
  it.each([
    [{ tax_due_date: "2027-06-01" }, false],
    [{ mot_due_date: "2027-06-01" }, true],
  ])("07.9 with %o the dates line shows: %s", (car, shows) => {
    expect(left(car).includes("dates")).toBe(shows);
  });
  it("07.10 keep unlimited removes only the mileage line", () => {
    expect(left({}, true)).toEqual(["dates", "cost", "vin"]);
  });
  it.each([
    ["added before", { created_at: "2026-12-28T23:59:59+00:00" }],
    ["no created date", { created_at: null }],
    ["retired", { is_disposed: true }],
    ["sold", { status: "Sold" }],
  ])("07.11 %s: no box", (_what, car) => {
    expect(left(car)).toEqual([]);
  });
});

describe("07 the reminder", () => {
  const CAR = { id: "c1", reg: "QA-1", make: "Toyota", model: "Corolla" };
  it.each([
    ["2026-12-29", "TAX_0D", "critical", "overdue"],
    ["2026-12-30", "TAX_7D", "warning", "1 days"],
    ["2027-01-05", "TAX_7D", "warning", "7 days"],
    ["2027-01-06", "TAX_14D", "info", "8 days"],
    ["2027-01-12", "TAX_14D", "info", "14 days"],
    ["2027-01-13", "TAX_30D", "info", "15 days"],
  ])("07.13 registration due %s is %s", (due, code, severity, words) => {
    const r = dueReminder(CAR, "tax_due_date", due, TODAY);
    expect([r.rule_code, r.severity]).toEqual([code, severity]);
    expect(r.title).toBe(`Registration due soon — QA-1 (${words})`);
    expect([r.due_on, r.remind_on]).toEqual([due, TODAY]);
  });
  it("07.13 an inspection says so", () => {
    expect(dueReminder(CAR, "mot_due_date", "2027-06-01", TODAY)).toMatchObject({
      rule_code: "MOT_30D",
      message: "Inspection for QA-1 (Toyota Corolla) due on 2027-06-01. Please schedule inspection.",
    });
  });
});
