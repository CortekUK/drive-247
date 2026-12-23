import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = resolve(__dirname, "../../../..");
const read = (path: string) => readFileSync(resolve(root, path), "utf8").replace(/\r\n/g, "\n");
const PORTAL = "apps/portal/src/";
const SIGNUP = "apps/web/src/components/onboarding/call-calendar/";

/** The calendar itself, without its imports and without where the person's details come from. */
function calendar(path: string): string {
  const all = read(path);
  const from = all.indexOf("/** Free times grouped by the person");
  expect(from, `${path} has the calendar`).toBeGreaterThan(0);
  return all
    .slice(from)
    .replace("  const { appUser } = useAuth();\n", "")
    .replace("  onOpenChange,\n  person,\n}: {", "  onOpenChange,\n}: {")
    .replace(/ {2}\/\*\* Who is signing up:.*\n {2}person: .*\n/, "")
    .replace(/appUser\?\.|person\./g, "who.");
}

describe("02 Bryan's calendar in the signup and in the portal", () => {
  it.each(["onboarding-call-time.ts", "onboarding-call-slots.ts"])("02.12 %s is the same in both", (file) => {
    expect(read(SIGNUP + file)).toBe(read(`${PORTAL}lib/${file}`));
  });

  it("02.12 the calendar is the same in both", () => {
    expect(calendar(`${SIGNUP}onboarding-call-booking.tsx`)).toBe(
      calendar(`${PORTAL}components/onboarding/onboarding-call-booking.tsx`),
    );
  });
});
