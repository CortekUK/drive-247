import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { matchesTeam } from "../../../../apps/admin/lib/team-email";
import { pickSignupMode } from "../../../../supabase/functions/_shared/signup-mode";

const root = join(__dirname, "../../../..");

describe("02 team signups run on test mode", () => {
  it("02.1 a team member's signup is locked to test mode; a customer's stays live", () => {
    expect(pickSignupMode(null, true, "live")).toBe("test");
    expect(pickSignupMode(null, false, "live")).toBe("live");
    expect(pickSignupMode(null, false, "test")).toBe("test");
  });
  it("02.2 the rehearsal keeps its own mode", () => {
    expect(pickSignupMode("live", true, "live")).toBe("live");
  });
  it("02.3 both ways in (email and Google) ask whether the address is the team's", () => {
    for (const f of ["signup-begin", "signup-begin-oauth"]) {
      expect(readFileSync(join(root, `supabase/functions/${f}/index.ts`), "utf8")).toContain("signupModeFor(rehearsal, await isTeamEmail(supabase, email))");
    }
  });
  it("02.4 the admin list hides the same addresses the database calls team", () => {
    const p = ["@cortek.uk", "neema@gmail.com"];
    expect(matchesTeam("Neema@Cortek.uk", p)).toBe(true);
    expect(matchesTeam("neema@gmail.com", p)).toBe(true);
    expect(matchesTeam("x@evilcortek.uk", p)).toBe(false);
    expect(matchesTeam(null, p)).toBe(false);
  });
});
