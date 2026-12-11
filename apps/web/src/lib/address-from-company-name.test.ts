import { describe, expect, it } from "vitest";
import { addressFromCompanyName, checkSlugShape, repairSlug } from "./signup-validation";

// Neema, 11 Dec 2026: "Web address" is optional, so a blank box must become a valid address
// whatever the business is called.
describe("addressFromCompanyName", () => {
  const fixed = () => 0;
  it.each([
    ["Sunny Cars", "sunny-cars"],
    ["4x4 Rentals", "rent-4x4-rentals"],
    ["123 Cars", "rent-123-cars"],
    ["AB", "rent-ab"],
    ["Admin", "rent-admin"],
    ["東京レンタカー", "rentals-aaaa"],
    ["", "rentals-aaaa"],
  ])("%s -> %s", (name, address) => {
    expect(addressFromCompanyName(name, fixed)).toBe(address);
    expect(checkSlugShape(address).ok).toBe(true);
  });

  it("a blank box is rebuilt for any name", () => {
    for (const name of ["4x4 Rentals", "AB", "東京レンタカー", "Sunny Cars"]) {
      const repaired = repairSlug({ companyName: name, slug: "", slugTouched: true });
      expect(repaired && checkSlugShape(repaired).ok).toBe(true);
    }
  });

  it("an address the visitor typed is still theirs", () => {
    expect(repairSlug({ companyName: "Sunny Cars", slug: "my-own", slugTouched: true })).toBeNull();
  });
});
