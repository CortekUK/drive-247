/**
 * feat-005 · spec 01.19 · The referral link opens this site's landing page (findings F5).
 * Runs the portal's real helper, apps/portal/src/lib/referral-site-link.ts.
 */
import { describe, expect, it } from "vitest";
import { landingOriginForPortalHost, referralLinkForHere } from "../../../../apps/portal/src/lib/referral-site-link";

describe("feat-005 01.19 the referral link follows the portal's own address", () => {
  it.each([
    ["northwind.portal.drive-247.com", "https:", "https://drive-247.com"],
    ["northwind.portal.ray2.drive-247.com", "https:", "https://ray2.drive-247.com"],
    ["hamza-both-rounds.portal.ray1.drive-247.com", "https:", "https://ray1.drive-247.com"],
    ["northwind.portal.staging.drive-247.com", "https:", "https://staging.drive-247.com"],
    ["northwind.portal.localhost:3001", "http:", "http://localhost:3002"],
    ["northwind.portal.localhost:4002", "http:", "http://localhost:4003"],
  ])("01.19 %s -> %s", (host, protocol, origin) => {
    expect(landingOriginForPortalHost(host, protocol)).toBe(origin);
  });

  it("01.19 a custom domain keeps the server's link", () => {
    expect(landingOriginForPortalHost("portal.sunsetrentals.com")).toBe(null);
    expect(referralLinkForHere("https://drive-247.com/r/SUNSET-4821", { host: "portal.sunsetrentals.com", protocol: "https:" })).toBe("https://drive-247.com/r/SUNSET-4821");
  });

  it("01.19 only the origin changes; the code path is kept", () => {
    expect(referralLinkForHere("https://drive-247.com/r/HAMZABOTHR-2436", { host: "hamza-both-rounds.portal.ray2.drive-247.com", protocol: "https:" }))
      .toBe("https://ray2.drive-247.com/r/HAMZABOTHR-2436");
  });
});
