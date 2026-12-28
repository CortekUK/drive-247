import { afterEach, describe, expect, it, vi } from "vitest";
import { makeCompanyReader, splitColumns } from "../../../../apps/portal/src/lib/company-batch";
import { mergeServerRows } from "../../../../apps/portal/src/lib/tour-sync";
import { matchesRentalSearch } from "../../../../apps/portal/src/lib/rental-search";

const ROW: Record<string, unknown> = { logo_url: "a.png", stripe_mode: "test", created_at: "2026-12-01", bonzah_mode: "test" };
/** A company table that refuses the columns in `locked`, and remembers what it was asked. */
function table(locked: string[] = []) {
  const asked: string[] = [];
  return {
    asked,
    ask: async (_id: string, columns: string) => {
      asked.push(columns);
      const want = splitColumns(columns);
      if (want.some((c) => locked.includes(c))) return { data: null, error: { code: "42501" } };
      return { data: Object.fromEntries(want.map((c) => [c, ROW[c]])), error: null };
    },
  };
}

/** A browser holding one tour, written at `at`. */
function browser(at: string) {
  const kept: Record<string, string> = { "d247.tour.tab.u1": "mine", "d247.toursync.times": JSON.stringify({ "d247.tour.tab.u1": at }) };
  const localStorage = {
    getItem: (k: string) => kept[k] ?? null,
    setItem: (k: string, v: string) => void (kept[k] = v),
    removeItem: (k: string) => void delete kept[k],
    key: (i: number) => Object.keys(kept)[i] ?? null,
    get length() { return Object.keys(kept).length; },
  };
  vi.stubGlobal("window", { localStorage });
  return kept;
}
const saved = (updated_at: string) => [{ tour_key: "d247.tour.tab", value: "theirs", updated_at }];

describe("01 the same answers with fewer reads", () => {
  it("01.2 parts that ask at the same moment share one read, each column once", async () => {
    const t = table();
    const read = makeCompanyReader(t.ask, 1);
    const [a, b, c] = await Promise.all([read("n", "logo_url, stripe_mode"), read("n", "stripe_mode"), read("n", "created_at")]);
    expect(t.asked).toEqual(["logo_url, stripe_mode, created_at"]);
    expect([a.data.logo_url, b.data.stripe_mode, c.data.created_at]).toEqual(["a.png", "test", "2026-12-01"]);
  });

  it("01.2 nothing is kept: asking again later reads again, and companies never mix", async () => {
    const t = table();
    const read = makeCompanyReader(t.ask, 1);
    await read("n", "logo_url");
    await read("n", "logo_url");
    expect(t.asked.length).toBe(2);
    await Promise.all([read("n", "logo_url"), read("other", "logo_url")]);
    expect(t.asked.length).toBe(4);
  });

  it("01.3 one refused column does not spoil the others", async () => {
    const t = table(["bonzah_mode"]);
    const read = makeCompanyReader(t.ask, 1);
    const [good, bad] = await Promise.all([read("n", "logo_url"), read("n", "bonzah_mode")]);
    expect(good).toEqual({ data: { logo_url: "a.png" }, error: null });
    expect(bad.error.code).toBe("42501");
  });

  it("01.3 a dropped connection reaches each part as its own failure", async () => {
    const read = makeCompanyReader(async () => { throw new Error("offline"); }, 1);
    const all = await Promise.allSettled([read("n", "logo_url"), read("n", "stripe_mode")]);
    expect(all.map((r) => r.status)).toEqual(["rejected", "rejected"]);
  });

  it.each([
    ["", true], ["r-53", true], ["SARA", true], ["nwd", true], ["zzz", false],
  ])("01.4 typing %j finds the rental: %s", (typed, found) => {
    expect(matchesRentalSearch({ rental_number: "R-53f872", customer: { name: "Sara Test" }, vehicle: { reg: "NWD-1042" } }, typed)).toBe(found);
  });

  it("01.4 missing details never match and never break", () => {
    expect(matchesRentalSearch({ rental_number: null, customer: null, vehicle: { reg: null } }, "a")).toBe(false);
  });

  afterEach(() => vi.unstubAllGlobals());

  it.each(["2026-12-28T14:52:03.452+00:00", "2026-12-28T16:52:03.452+02:00"])("01.8 a tour already saved is not saved again (%s)", (at) => {
    const kept = browser("2026-12-28T14:52:03.452Z");
    expect(mergeServerRows(saved(at), "u1")).toEqual([]);
    expect(kept["d247.tour.tab.u1"]).toBe("mine");
  });

  it("01.8 a later change here is saved, and a later one elsewhere wins", () => {
    browser("2026-12-28T14:52:03.453Z");
    expect(mergeServerRows(saved("2026-12-28T14:52:03.452+00:00"), "u1")).toEqual(["d247.tour.tab.u1"]);
    const kept = browser("2026-12-28T14:52:03.451Z");
    expect(mergeServerRows(saved("2026-12-28T14:52:03.452+00:00"), "u1")).toEqual([]);
    expect(kept["d247.tour.tab.u1"]).toBe("theirs");
  });

  it("01.8 a tour the database does not have is saved", () => {
    browser("2026-12-28T14:52:03.452Z");
    expect(mergeServerRows([], "u1")).toEqual(["d247.tour.tab.u1"]);
  });
});
