import { describe, expect, it } from "vitest";
import { codeWaitOnOpen } from "../../../../apps/portal/src/lib/signup-verify";

describe("03 the wait before another code can be asked for", () => {
  const now = new Date("2026-12-23T12:00:00Z");
  it.each([
    [1, "2026-12-23T11:59:50Z", 60],
    [2, "2026-12-23T11:55:00Z", 60],
    [3, "2026-12-23T11:30:01Z", 60],
    [4, "2026-12-23T11:30:00Z", 0],
    [5, "2026-12-22T12:00:00Z", 0],
    [6, undefined, 0],
    [7, "not a date", 0],
  ])("03.19 #%i code sent at %s: wait %i seconds", (_n, sentAt, wait) => {
    expect(codeWaitOnOpen(sentAt as string | undefined, now)).toBe(wait);
  });
});
