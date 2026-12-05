// Pure-helper tests for turo-bridge-promote. Run:
//   cd supabase/functions/turo-bridge-promote && npx -y deno test --no-config --allow-env --allow-net index_test.ts
//
// index.ts calls Deno.serve at module load, so it is stubbed before the
// dynamic import: these tests never open a port or reach a database.
import { assertEquals } from "jsr:@std/assert@1";

// deno-lint-ignore no-explicit-any
(Deno as any).serve = () => ({ finished: Promise.resolve(), shutdown: () => Promise.resolve() });
const { isPlaceholderPlate, wallClockTime } = await import("./index.ts");

Deno.test("placeholder plates are treated as no plate", () => {
  for (const p of [
    "TEMPTAG", "temp tag", "TEMP-TAG", "MYTAGGSS", "NOPLATE", "No Plate", "NONE", "N/A", "n/a",
    "TBD", "PENDING", "TEMP", "", "   ", "A", "AB", "XXXXXXX", "0000000", "unknown",
  ]) {
    assertEquals(isPlaceholderPlate(p), true, `expected placeholder: "${p}"`);
  }
  assertEquals(isPlaceholderPlate(null), true);
  assertEquals(isPlaceholderPlate(undefined), true);
});

Deno.test("real plates are not placeholders", () => {
  for (const p of ["9DUC203", "DJKE82", "FCEC13", "ABC 1234", "8-XYZ-123", "TEMP123", "NONE1"]) {
    assertEquals(isPlaceholderPlate(p), false, `expected real plate: "${p}"`);
  }
});

Deno.test("wallClockTime reads the stored local clock, never converts it", () => {
  assertEquals(wallClockTime("2026-12-05T14:00:00+00:00"), "14:00");
  assertEquals(wallClockTime("2026-12-05 09:30:00+00"), "09:30");
  assertEquals(wallClockTime("2026-12-05T23:59:59.000Z"), "23:59");
  assertEquals(wallClockTime("2026-12-05T00:15:00-08:00"), "00:15");
});

Deno.test("wallClockTime refuses what it cannot read", () => {
  assertEquals(wallClockTime(null), null);
  assertEquals(wallClockTime(""), null);
  assertEquals(wallClockTime("2026-12-05"), null);
  assertEquals(wallClockTime("2026-12-05T25:00:00Z"), null);
  assertEquals(wallClockTime("not a date"), null);
});
