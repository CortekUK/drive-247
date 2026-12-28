import { describe, expect, it, vi } from "vitest";
import { releaseUnfinishedRental } from "../../../../apps/booking/src/northwind-site/lib/booking/release-unfinished";

/** Remembers what was written, and answers each try in turn. */
function fakeDb(...results: Array<{ error: { message: string } | null } | Error>) {
  const writes: any[] = [];
  return {
    writes,
    from(table: string) {
      const write: any = { table, where: {} };
      const chain: any = {
        update: (values: any) => ((write.values = values), writes.push(write), chain),
        eq: (column: string, value: string) => ((write.where[column] = value), chain),
        then: (ok: any, no: any) => {
          const r = results[Math.min(writes.length - 1, results.length - 1)];
          return (r instanceof Error ? Promise.reject(r) : Promise.resolve(r)).then(ok, no);
        },
      };
      return chain;
    },
  };
}
const quiet = () => vi.spyOn(console, "error").mockImplementation(() => {});

describe("03 a booking that fails halfway", () => {
  it("03.1 03.2 cancels that one rental, and only while it is unpaid", async () => {
    const db = fakeDb({ error: null });
    expect(await releaseUnfinishedRental(db, "r1")).toBe(true);
    expect(db.writes).toEqual([{
      table: "rentals",
      values: { status: "Cancelled", cancellation_reason: "customer_requested" },
      where: { id: "r1", status: "Pending", payment_status: "pending" },
    }]);
  });

  it("03.3 tries once more when the connection drops, then gives up without breaking the answer", async () => {
    quiet();
    const second = fakeDb(new Error("fetch failed"), { error: null });
    expect(await releaseUnfinishedRental(second, "r1")).toBe(true);
    expect(second.writes.length).toBe(2);
    const never = fakeDb({ error: { message: "offline" } });
    expect(await releaseUnfinishedRental(never, "r1")).toBe(false);
    expect(never.writes.length).toBe(2);
  });
});
