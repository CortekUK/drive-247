import { describe, expect, it } from "vitest";
import { makeCompanyReader, splitColumns } from "../../../../apps/portal/src/lib/company-batch";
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
});
