import { describe, expect, it } from "vitest";

import { V2_INVITE_FOR, parseV2InviteSeen, seesV2Invite, v2InviteDue, v2InviteLinks } from "@/lib/v2-invite";

const HOUR = 60 * 60 * 1000;
const now = Date.parse("2026-12-19T12:00:00Z");
const monday = "2026-12-18T09:00:00Z";

describe("the V2 invitation", () => {
  it("is due the first time, on a new sign-in, and 24 hours after it was last shown", () => {
    expect(v2InviteDue(null, monday, now)).toBe(true);
    expect(v2InviteDue({ signIn: monday, at: now - HOUR }, monday, now)).toBe(false);
    expect(v2InviteDue({ signIn: monday, at: now - HOUR }, "2026-12-19T11:59:00Z", now)).toBe(true);
    expect(v2InviteDue({ signIn: monday, at: now - 23.9 * HOUR }, monday, now)).toBe(false);
    expect(v2InviteDue({ signIn: monday, at: now - 24 * HOUR }, monday, now)).toBe(true);
  });

  it("does not open twice when the sign-in time is not known yet", () => {
    expect(v2InviteDue({ signIn: monday, at: now - HOUR }, null, now)).toBe(false);
  });

  it("is not silenced by a broken record or a clock that was set back", () => {
    expect(parseV2InviteSeen("not json")).toBeNull();
    expect(parseV2InviteSeen('{"at":"x"}')).toBeNull();
    expect(v2InviteDue({ signIn: monday, at: now + 48 * HOUR }, monday, now)).toBe(true);
  });

  it("is for companies on v1 only, and only the test company until it is opened to everyone", () => {
    expect(seesV2Invite("test", false)).toBe(true);
    expect(seesV2Invite("test", true)).toBe(false);
    expect(seesV2Invite(null, false)).toBe(false);
    if (V2_INVITE_FOR !== "everyone") expect(seesV2Invite("revtekrentals", false)).toBe(false);
  });

  it("gives the company its own two addresses, on the site it is on", () => {
    expect(v2InviteLinks("revtekrentals", "revtekrentals.portal.drive-247.com")).toEqual({
      portal: "https://v2-revtekrentals.portal.drive-247.com",
      booking: "https://v2-revtekrentals.drive-247.com",
    });
    expect(v2InviteLinks("test", "test.portal.staging.drive-247.com").booking).toBe("https://v2-test.staging.drive-247.com");
    expect(v2InviteLinks("test", "portal.theirowndomain.com").portal).toBe("https://v2-test.portal.drive-247.com");
    expect(v2InviteLinks("test", "test.portal.evil.com").portal).toBe("https://v2-test.portal.drive-247.com");
  });
});
