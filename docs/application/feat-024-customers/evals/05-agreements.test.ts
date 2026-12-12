// feat-024 · spec 05 · BoldSign's signed time, turned into a date the database accepts.
import { describe, expect, it } from "vitest";
import { boldsignTimeToIso } from "../../../../apps/portal/src/lib/boldsign-time";

describe("05 agreements", () => {
  const now = new Date("2026-12-10T18:00:00Z");
  it.each([
    [1796922240, "2026-12-10T17:04:00.000Z"],
    ["1796922240", "2026-12-10T17:04:00.000Z"],
    ["2026-12-10T17:04:00Z", "2026-12-10T17:04:00.000Z"],
    [undefined, "2026-12-10T18:00:00.000Z"],
    ["not a date", "2026-12-10T18:00:00.000Z"],
  ])("05.1 #%# BoldSign time %j is saved as %s", (raw, expected) => {
    expect(boldsignTimeToIso(raw as string | number | undefined, now)).toBe(expected);
  });
});
