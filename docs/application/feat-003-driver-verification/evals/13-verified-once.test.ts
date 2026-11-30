import { describe, expect, it } from "vitest";
import { verificationStanding } from "../../../../supabase/functions/_shared/verification/standing";
import { readDetails } from "../../../../supabase/functions/_shared/verification/standard";

// Spec 13 · worked examples. Today is 30 Nov 2026.
const TODAY = "2026-11-30";

describe("13 verified once", () => {
  it.each([
    [1, "verified", "2029-05-01", "verified", true],
    [2, "verified", "2026-11-30", "verified", true],
    [3, "verified", "2026-11-29", "licence_expired", false],
    [4, "verified", null, "expiry_unknown", false],
    [5, "needs_review", "2029-05-01", "under_review", false],
    [6, "in_progress", null, "in_progress", false],
    [7, "failed", "2029-05-01", "failed", false],
    [8, "not_verified", "2029-05-01", "not_verified", false],
  ] as Array<[number, string, string | null, string, boolean]>)("13.3 #%i %s, expiry %s: %s, skip %s", (_row, status, expiry, standing, skip) => {
    const a = verificationStanding(status, expiry, TODAY);
    expect(a.standing).toBe(standing);
    expect(a.canSkip).toBe(skip);
    expect(a.reason.length).toBeGreaterThan(0);
  });

  it("13.3 a link_sent check is in progress too, and an unknown status is not verified", () => {
    expect(verificationStanding("link_sent", null, TODAY).standing).toBe("in_progress");
    expect(verificationStanding(undefined, "2029-05-01", TODAY).standing).toBe("not_verified");
  });

  it("13.5 the reason names the expiry date", () => {
    expect(verificationStanding("verified", "2026-11-29", TODAY).reason).toContain("2026-11-29");
  });

  it("13.1 the name as printed and the issue date are read off the licence", () => {
    // Shape of Didit's id_verifications[0] (sandbox decision of 29 Nov 2026, images left out).
    const d = readDetails({ id_verifications: [{
      first_name: "Gustavo", last_name: "Matsumoto", full_name: "Gustavo Matsumoto",
      document_number: "YC531181", date_of_issue: "2025-06-15", expiration_date: "2035-06-15",
    }] });
    expect(d).toMatchObject({ full_name: "Gustavo Matsumoto", document_number: "YC531181", issued: "2025-06-15", expiry: "2035-06-15" });
  });

  it("13.2 a missing full name falls back to first and last; missing dates stay empty", () => {
    const d = readDetails({ id_verifications: [{ first_name: "Ana", last_name: "Ruiz" }] });
    expect(d.full_name).toBe("Ana Ruiz");
    expect(d.issued).toBeNull();
    expect(d.expiry).toBeNull();
    expect(readDetails({}).full_name).toBeNull();
  });
});
