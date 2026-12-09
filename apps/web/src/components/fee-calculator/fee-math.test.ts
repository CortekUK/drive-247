import { describe, it, expect } from "vitest";

import {
  DEFAULT_INPUTS,
  dollars,
  nearestPlan,
  ownSiteYear,
  parseInputs,
  readNumber,
  subscriptionFor,
  toQuery,
  turoSplit,
} from "./fee-math";

describe("turoSplit", () => {
  it("works the header example by hand: 5 cars x 18 days x $65 on Balanced (80%)", () => {
    const { month, year, plan } = turoSplit({ cars: 5, price: 65, days: 18, plan: 80 });
    expect(plan.name).toBe("Balanced");
    expect(month).toEqual({ revenue: 585_000, turoCut: 117_000, hostKeeps: 468_000 });
    expect(year).toEqual({ revenue: 7_020_000, turoCut: 1_404_000, hostKeeps: 5_616_000 });
  });

  it("takes 30% on More peace of mind and 10% on More earnings", () => {
    const base = { cars: 2, price: 100, days: 10 };
    expect(turoSplit({ ...base, plan: 70 }).month.turoCut).toBe(60_000);
    expect(turoSplit({ ...base, plan: 90 }).month.turoCut).toBe(20_000);
  });

  it("keeps cents exact on an odd daily price", () => {
    const { month } = turoSplit({ cars: 1, price: 49.99, days: 3, plan: 70 });
    expect(month.revenue).toBe(14_997);
    expect(month.turoCut).toBe(4_499);
    expect(month.hostKeeps).toBe(10_498);
  });

  it("is zero with no booked days", () => {
    expect(turoSplit({ cars: 3, price: 80, days: 0, plan: 80 }).year).toEqual({
      revenue: 0,
      turoCut: 0,
      hostKeeps: 0,
    });
  });
});

describe("ownSiteYear", () => {
  it("keeps 100% less card processing and twelve months of the subscription", () => {
    // 5 x 18 x $65 = $5,850 a month. Card 3% = $175.50. Subscription $129.
    const own = ownSiteYear({ cars: 5, price: 65, days: 18, plan: 80 }, 12_900);
    expect(own.revenue).toBe(7_020_000);
    expect(own.card).toBe(210_600);
    expect(own.subscription).toBe(154_800);
    expect(own.keeps).toBe(6_654_600);
    // Turo (80%) leaves $56,160 a year; the own site $66,546.
    expect(own.difference).toBe(1_038_600);
  });

  it("can come out negative, and says so", () => {
    const own = ownSiteYear({ cars: 1, price: 30, days: 2, plan: 90 }, 12_900);
    expect(own.difference).toBeLessThan(0);
  });
});

describe("subscriptionFor", () => {
  const plans = [
    { amountCents: 12_900, maxVehicles: 4 },
    { amountCents: 24_900, maxVehicles: 15 },
    { amountCents: 49_900, maxVehicles: 40 },
  ];

  it("picks the cheapest plan that takes the fleet", () => {
    expect(subscriptionFor(4, plans)).toEqual({ amountCents: 12_900, fits: true });
    expect(subscriptionFor(5, plans)).toEqual({ amountCents: 24_900, fits: true });
  });

  it("flags a fleet bigger than every plan", () => {
    expect(subscriptionFor(60, plans)).toEqual({ amountCents: 49_900, fits: false });
  });

  it("is null with no plans", () => {
    expect(subscriptionFor(3, [])).toBeNull();
  });
});

describe("the address", () => {
  it("round-trips through toQuery and parseInputs", () => {
    const inputs = { cars: 7, price: 72.5, days: 21, plan: 90 } as const;
    expect(toQuery(inputs)).toBe("cars=7&price=72.5&days=21&plan=90");
    expect(parseInputs(toQuery(inputs))).toEqual(inputs);
  });

  it("falls back to the defaults on missing or junk values", () => {
    expect(parseInputs("")).toEqual(DEFAULT_INPUTS);
    expect(parseInputs("cars=abc&price=&days=-4&plan=zzz")).toEqual(DEFAULT_INPUTS);
  });

  it("clamps to the limits", () => {
    expect(parseInputs("cars=9999&price=0.2&days=45")).toMatchObject({ cars: 500, price: 1, days: 31 });
  });

  it("reads Next's searchParams object", () => {
    expect(parseInputs({ cars: "3", price: "$1,200", days: ["10", "12"], plan: "70" })).toEqual({
      cars: 3,
      price: 1200,
      days: 10,
      plan: 70,
    });
  });

  it("snaps an older plan number to the nearest current plan", () => {
    expect(nearestPlan(60).id).toBe(70);
    expect(nearestPlan(75).id).toBe(70);
    expect(nearestPlan(85).id).toBe(80);
    expect(nearestPlan(100).id).toBe(90);
  });
});

describe("formatting", () => {
  it("reads numbers people type", () => {
    expect(readNumber("65")).toBe(65);
    expect(readNumber("$1,250.50")).toBe(1250.5);
    expect(readNumber("12abc")).toBeNull();
  });

  it("prints whole dollars with a real minus sign", () => {
    expect(dollars(585_000)).toBe("$5,850");
    expect(dollars(-120_049)).toBe("−$1,200");
    expect(dollars(-20)).toBe("$0");
  });
});
