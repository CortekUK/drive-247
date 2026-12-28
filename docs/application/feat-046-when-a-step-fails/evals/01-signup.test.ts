import { describe, expect, it } from "vitest";
import { ownerEmailPatch } from "../../../../supabase/functions/_shared/signup-account-rules";

const OLD = "saraa@example.com";
const NEW = "sara@example.com";

describe("01 signup", () => {
  it("01.4 a corrected email replaces the wrong one on the company record", () => {
    expect(ownerEmailPatch({ contact_email: OLD, admin_email: OLD }, OLD, NEW)).toEqual({ contact_email: NEW, admin_email: NEW });
    expect(ownerEmailPatch({ contact_email: " Saraa@Example.com ", admin_email: OLD }, OLD, NEW)).toEqual({ contact_email: NEW, admin_email: NEW });
  });

  it("01.5 an address the owner has since changed is left alone", () => {
    expect(ownerEmailPatch({ contact_email: "office@example.com", admin_email: OLD }, OLD, NEW)).toEqual({ admin_email: NEW });
    expect(ownerEmailPatch({ contact_email: null, admin_email: "office@example.com" }, OLD, NEW)).toEqual({});
    expect(ownerEmailPatch({}, OLD, NEW)).toEqual({});
  });
});
