import { describe, expect, it } from "vitest";
import {
  buildSchedule, cleanEveryDays, extensionPeriods, lateDays, linkHoldEndsMs, shareOut, taxAtRentalRate, todayIn, zonedMs,
} from "../../../../supabase/functions/_shared/split-payments-rules";

// Spec 01. Money in whole cents. Pickup 4 Jan 2027, booked 18 Dec 2026.
const base = { startDate: "2027-01-04", today: "2026-12-18" };

// [row, days, every, rental, tax, oneOff, deposit, parts as rental+tax totals, first, later, total]
const rows: Array<[number, number, number | null, number, number, number, number, number[], number, number, number]> = [
  [1, 90, 30, 540000, 0, 0, 0, [180000, 180000, 180000], 180000, 360000, 540000],
  [2, 10, 7, 60000, 0, 0, 0, [42000, 18000], 42000, 18000, 60000],
  [3, 14, 7, 84000, 0, 5000, 0, [42000, 42000], 47000, 42000, 89000],
  [4, 3, 1, 10000, 0, 0, 0, [3333, 3334, 3333], 3333, 6667, 10000],
  [5, 90, 30, 540000, 44550, 0, 0, [194850, 194850, 194850], 194850, 389700, 584550],
  [6, 21, 7, 100000, 7000, 0, 0, [35666, 35668, 35666], 35666, 71334, 107000],
  [7, 7, 7, 42000, 2940, 1500, 0, [44940], 46440, 0, 46440],
  [8, 90, null, 540000, 0, 0, 0, [540000], 540000, 0, 540000],
  [9, 60, 30, 360000, 36000, 2500, 50000, [198000, 198000], 250500, 198000, 448500],
  [10, 17, 7, 65571, 6557, 2000, 0, [29700, 29700, 12728], 31700, 42428, 74128],
];
const scheduleOf = (r: (typeof rows)[number]) =>
  buildSchedule({ ...base, days: r[1], everyDays: r[2], rentalCents: r[3], taxCents: r[4], oneOffCents: r[5], depositCents: r[6] });

describe("01 the parts of a rental", () => {
  it.each(rows)("01.1 #%i every amount is whole cents", (...r) => {
    const s = scheduleOf(r);
    for (const p of s.periods) for (const n of [p.rentalCents, p.taxCents, p.totalCents]) expect(Number.isInteger(n)).toBe(true);
    for (const n of [s.firstTotalCents, s.laterTotalCents, s.grandTotalCents, s.dailyRateCents]) expect(Number.isInteger(n)).toBe(true);
  });

  it.each(rows)("01.2 #%i split only when it is on and the rental is longer than the days between", (...r) => {
    const [, days, every, , , , , parts] = r;
    const s = scheduleOf(r);
    expect(s.split).toBe(every !== null && days > every);
    expect(s.periods.length).toBe(parts.length);
  });

  it.each(rows)("01.3 #%i the parts run back to back from pickup, the last takes the days left over", (...r) => {
    const [, days, every] = r;
    const s = scheduleOf(r);
    expect(s.periods[0].start).toBe(base.startDate);
    s.periods.forEach((p, i) => { if (i > 0) expect(p.start).toBe(s.periods[i - 1].end); });
    const lengths = s.periods.map((p) => (Date.parse(p.end) - Date.parse(p.start)) / 86_400_000);
    expect(lengths.reduce((n, x) => n + x, 0)).toBe(days);
    if (s.split) for (const n of lengths.slice(0, -1)) expect(n).toBe(every);
  });

  it.each(rows)("01.4 #%i the parts' rental money adds up to the rental price exactly", (...r) => {
    expect(scheduleOf(r).periods.reduce((n, p) => n + p.rentalCents, 0)).toBe(r[3]);
  });

  it.each(rows)("01.5 #%i the parts' tax adds up to the rental's tax exactly", (...r) => {
    expect(scheduleOf(r).periods.reduce((n, p) => n + p.taxCents, 0)).toBe(r[4]);
  });

  it.each(rows)("01.6 #%i every one-off cost is in the first payment and in no later one", (...r) => {
    const [, , , , , oneOff, deposit, parts, first, later] = r;
    const s = scheduleOf(r);
    expect(s.firstTotalCents - s.periods[0].totalCents).toBe(oneOff + deposit);
    expect(s.laterTotalCents).toBe(parts.slice(1).reduce((n, x) => n + x, 0));
    expect([s.firstTotalCents, s.laterTotalCents]).toEqual([first, later]);
  });

  it("01.7 #9 a charged deposit is taken whole with the first payment, never split", () => {
    const withDeposit = scheduleOf(rows[8]);
    const without = buildSchedule({ ...base, days: 60, everyDays: 30, rentalCents: 360000, taxCents: 36000, oneOffCents: 2500, depositCents: 0 });
    expect(withDeposit.firstTotalCents - without.firstTotalCents).toBe(50000);
    expect(withDeposit.laterTotalCents).toBe(without.laterTotalCents);
    expect(withDeposit.periods.map((p) => p.totalCents)).toEqual(without.periods.map((p) => p.totalCents));
  });

  it.each(rows)("01.8 #%i %i days every %s: the parts, the first payment and the total", (...r) => {
    const [, , , , , , , parts, first, later, total] = r;
    const s = scheduleOf(r);
    expect(s.periods.map((p) => p.totalCents)).toEqual(parts);
    expect(s.firstTotalCents).toBe(first);
    expect(s.laterTotalCents).toBe(later);
    expect(s.grandTotalCents).toBe(total);
    expect(s.firstTotalCents + s.laterTotalCents).toBe(total);
  });

  it("01.4 #6 the uneven cents of the rental price", () => {
    expect(scheduleOf(rows[5]).periods.map((p) => p.rentalCents)).toEqual([33333, 33334, 33333]);
  });

  it("01.5 #6 the uneven cents of the tax", () => {
    expect(scheduleOf(rows[5]).periods.map((p) => p.taxCents)).toEqual([2333, 2334, 2333]);
  });

  it("01.3 #1 the days each part covers", () => {
    expect(scheduleOf(rows[0]).periods.map((p) => [p.start, p.end])).toEqual([
      ["2027-01-04", "2027-02-03"], ["2027-02-03", "2027-03-05"], ["2027-03-05", "2027-04-04"],
    ]);
  });

  it("01.9 #1 part 1 is taken at booking, each later part the day before its days start", () => {
    expect(scheduleOf(rows[0]).periods.map((p) => p.chargeOn)).toEqual(["2026-12-18", "2027-02-02", "2027-03-04"]);
  });

  it("01.10 the daily price", () => {
    expect(buildSchedule({ ...base, days: 90, everyDays: 30, rentalCents: 540000, taxCents: 0, oneOffCents: 0, depositCents: 0 }).dailyRateCents).toBe(6000);
    expect(buildSchedule({ ...base, days: 17, everyDays: 7, rentalCents: 65571, taxCents: 0, oneOffCents: 0, depositCents: 0 }).dailyRateCents).toBe(3857);
    // A same-day rental is one day's price.
    expect(buildSchedule({ ...base, days: 0, everyDays: 7, rentalCents: 4500, taxCents: 0, oneOffCents: 0, depositCents: 0 }).dailyRateCents).toBe(4500);
  });

  it("01.2 a rental with no price is one payment", () => {
    const s = buildSchedule({ ...base, days: 30, everyDays: 7, rentalCents: 0, taxCents: 0, oneOffCents: 2000, depositCents: 0 });
    expect([s.split, s.periods.length, s.firstTotalCents]).toEqual([false, 1, 2000]);
  });

  it.each([[10000, [1, 1, 1], [3333, 3334, 3333]], [1, [1, 1], [1, 0]], [0, [7, 7], [0, 0]], [999, [7, 7, 3], [411, 412, 176]]])(
    "01.4 sharing %i over %j", (total, weights, shares) => {
      expect(shareOut(total, weights)).toEqual(shares);
      expect(shareOut(total, weights).reduce((n, x) => n + x, 0)).toBe(total);
    });

  it.each([[7, 7], ["30", 30], [1, 1], [365, 365], [0, null], [366, null], [7.9, 7], ["", null], ["abc", null], [null, null], [-3, null]])(
    "01.14 days between payments from %j is %j", (given, clean) => {
      expect(cleanEveryDays(given)).toBe(clean);
    });
});

describe("01 staying longer", () => {
  it("01.11 #1 ten more days, every 7", () => {
    const parts = extensionPeriods({ fromDate: "2027-01-14", toDate: "2027-01-24", everyDays: 7, rentalCents: 60000, taxCents: 0, lastSeq: 2, today: "2027-01-10" });
    expect(parts.map((p) => [p.seq, p.start, p.end, p.chargeOn, p.totalCents])).toEqual([
      [3, "2027-01-14", "2027-01-21", "2027-01-13", 42000],
      [4, "2027-01-21", "2027-01-24", "2027-01-20", 18000],
    ]);
  });
  it("01.11 #2 paid at once, agreed on the old return day: taken that day", () => {
    const parts = extensionPeriods({ fromDate: "2027-01-14", toDate: "2027-01-17", everyDays: null, rentalCents: 18000, taxCents: 1260, lastSeq: 1, today: "2027-01-14" });
    expect(parts.map((p) => [p.seq, p.chargeOn, p.totalCents])).toEqual([[2, "2027-01-14", 19260]]);
  });
  it("01.11 a new return day that is not later gives nothing", () => {
    expect(extensionPeriods({ fromDate: "2027-01-14", toDate: "2027-01-14", everyDays: 7, rentalCents: 100, taxCents: 0, lastSeq: 1, today: "2027-01-10" })).toEqual([]);
  });
  it("01.12 #3 tax at the rental's own rate", () => {
    expect(taxAtRentalRate(18000, 540000, 44550)).toBe(1485);
    expect(taxAtRentalRate(18000, 540000, 0)).toBe(0);
    expect(taxAtRentalRate(18000, 0, 100)).toBe(0);
  });
});

describe("01 late, and holding the car", () => {
  const due = zonedMs("2027-04-04", "10:00", "America/New_York");
  it("01.13 the return time is read in the company's own time zone", () => {
    expect(new Date(due).toISOString()).toBe("2027-04-04T14:00:00.000Z");
    expect(new Date(zonedMs("2027-01-04", "10:00", "America/New_York")).toISOString()).toBe("2027-01-04T15:00:00.000Z");
    expect(todayIn("America/Los_Angeles", Date.UTC(2027, 0, 5, 3))).toBe("2027-01-04");
  });
  const H = 3_600_000;
  it.each([[1, 0.5, 0], [2, 2, 1], [3, 24.5, 1], [4, 25, 2], [5, 48 + 38 / 60, 2], [6, 48 + 61 / 60, 3], [7, 72, 3]])(
    "01.13 #%i %f hours late is %i day(s)", (_row, hours, days) => {
      expect(lateDays(due, due + hours * H)).toBe(days);
    });
  it("01.15 a link holds the car 24 hours, or until pickup if that is sooner", () => {
    const made = Date.UTC(2027, 0, 1, 12);
    expect(linkHoldEndsMs(made, made + 5 * 24 * H) - made).toBe(24 * H);
    expect(linkHoldEndsMs(made, made + 6 * H) - made).toBe(6 * H);
  });
});
