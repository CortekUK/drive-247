// feat-024 · spec 03 · The address a renter's code request comes back to.
import { afterEach, describe, expect, it, vi } from "vitest";
import { otpRedirectOrigin } from "../../../../apps/booking/src/northwind-site/lib/otp-redirect";

function onSite(href: string) {
  const u = new URL(href);
  vi.stubGlobal("window", { location: { hostname: u.hostname, origin: u.origin } });
}

describe("03 email codes", () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each([
    ["http://northwind.localhost:3000/forgot-password", "http://northwind.localhost:3000"],
    ["https://northwind.ray2.drive-247.com/portal/settings", "https://northwind.ray2.drive-247.com"],
    ["https://northwind.staging.drive-247.com/forgot-password", "https://northwind.staging.drive-247.com"],
    ["https://northwind.drive-247.com/forgot-password", "https://northwind.drive-247.com"],
    ["http://localhost:3000/forgot-password", "http://localhost:3000"],
  ])("03.1 #%# on %s the code comes back to %s", (href, expected) => {
    onSite(href);
    expect(otpRedirectOrigin("northwind")).toBe(expected);
  });

  it("03.1 #6 on a company's own domain it uses the company's drive-247.com address", () => {
    onSite("https://www.northwindrentals.com/forgot-password");
    expect(otpRedirectOrigin("northwind")).toBe("https://northwind.drive-247.com");
  });

  it("03.1 #7 a look-alike host is not treated as ours", () => {
    onSite("https://northwind.drive-247.com.evil.example/forgot-password");
    expect(otpRedirectOrigin("northwind")).toBe("https://northwind.drive-247.com");
  });
});
