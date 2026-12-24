import { describe, expect, it } from "vitest";
import { isLeadQuiet, QUIET_AFTER_MS } from "../../../../apps/portal/src/components/growth/quiet-rule";

// Spec 06.7 / 06.10: a card is quiet after two whole days of no human activity.
// The boundary is proved against the one place the rule lives (isLeadQuiet).
describe("06 the quiet clock", () => {
  const now = Date.parse("2027-06-10T12:00:00Z");
  const ago = (ms: number) => new Date(now - ms).toISOString();

  it("06.7 #1 a New card untouched for 2 days − 1 min is NOT quiet", () => {
    expect(isLeadQuiet(ago(QUIET_AFTER_MS - 60_000), "new", now)).toBe(false);
  });
  it("06.7 #2 a New card untouched for exactly 2 days IS quiet", () => {
    expect(isLeadQuiet(ago(QUIET_AFTER_MS), "new", now)).toBe(true);
  });
  it("06.7 #3 a New card untouched for 2 days + 1 min IS quiet", () => {
    expect(isLeadQuiet(ago(QUIET_AFTER_MS + 60_000), "new", now)).toBe(true);
  });
  it("06.7 #4 a custom-stage card follows the same clock", () => {
    expect(isLeadQuiet(ago(QUIET_AFTER_MS + 1), "custom", now)).toBe(true);
    expect(isLeadQuiet(ago(QUIET_AFTER_MS - 1), "custom", now)).toBe(false);
  });
  it("06.7 #5 a Booked card is never quiet", () => {
    expect(isLeadQuiet(ago(QUIET_AFTER_MS * 10), "booked", now)).toBe(false);
  });
  it("06.7 #6 a Lost card is never quiet", () => {
    expect(isLeadQuiet(ago(QUIET_AFTER_MS * 10), "lost", now)).toBe(false);
  });
  it("06.10 #7 any human touch (recent time) clears the mark", () => {
    expect(isLeadQuiet(ago(60_000), "new", now)).toBe(false);
  });
});
