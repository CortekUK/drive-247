import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { localPageDraft, slugify, textSimilarity, TOO_SIMILAR, vehicleSeoDefaults } from "../../../../apps/booking/src/northwind-site/lib/seo-text";

const root = join(__dirname, "../../../..");

describe("01 booking-site SEO text", () => {
  it("01.1 a car's automatic title, description and keywords use make, model, year, city and price", () => {
    const s = vehicleSeoDefaults({ make: "Toyota", model: "Corolla", year: 2022, city: "Philadelphia, PA", daily: 45, currencySymbol: "$", company: "Northwind Rentals" });
    expect(s.title).toBe("2022 Toyota Corolla rental in Philadelphia, PA | Northwind Rentals");
    expect(s.description).toContain("from $45 a day");
    expect(s.keywords).toContain("Toyota Corolla rental Philadelphia, PA");
  });
  it("01.1 missing details are left out, never written as empty words", () => {
    const s = vehicleSeoDefaults({ make: "Kia", model: null, year: null, city: null, daily: null, currencySymbol: "$", company: null });
    expect(s.title).toBe("Kia rental");
    expect(s.description).not.toMatch(/undefined|null| in \.|from  /);
  });
  it("01.3 a place name becomes a clean address", () => {
    expect(slugify("Tampa International Airport")).toBe("tampa-international-airport");
    expect(slugify("  São Paulo! ")).toBe("sao-paulo");
    expect(slugify("33602")).toBe("33602");
  });
  it("01.4 a local page draft is written from the operator's own cars, prices and pickup places", () => {
    const d = localPageDraft({ kind: "city", name: "Tampa", company: "Northwind", cars: [{ name: "2022 Toyota Corolla", daily: 45 }, { name: "2023 Ford Mustang", daily: 89 }], currencySymbol: "$", pickupLocations: ["Downtown office, 1 Main St"], delivery: true, minimumAge: 21 });
    expect(d.title).toBe("Car rental in Tampa | Northwind");
    expect(d.body).toContain("from $45 a day");
    expect(d.body).toContain("2023 Ford Mustang");
    expect(d.body).toContain("Downtown office");
    expect(d.body).toContain("21 or older");
  });
  it("01.5 two operators' drafts for the same city are not alike", () => {
    const a = localPageDraft({ kind: "city", name: "Tampa", company: "Northwind", cars: [{ name: "2022 Toyota Corolla", daily: 45 }], currencySymbol: "$", pickupLocations: ["Downtown office"], delivery: false, minimumAge: 21 });
    const b = localPageDraft({ kind: "city", name: "Tampa", company: "Sunshine Cars", cars: [{ name: "2021 Tesla Model 3", daily: 99 }, { name: "2020 Jeep Wrangler", daily: 75 }], currencySymbol: "$", pickupLocations: ["Tampa airport garage"], delivery: true, minimumAge: 25 });
    expect(textSimilarity(a.body, b.body)).toBeLessThan(TOO_SIMILAR);
  });
  it("01.6 the same text with only the place swapped is flagged", () => {
    const t = (c: string) => `We rent cars in ${c} with free delivery to your hotel, airport pickup and a full tank on every rental. Book online in two minutes.`;
    expect(textSimilarity(t("Tampa"), t("Orlando"))).toBeGreaterThanOrEqual(TOO_SIMILAR);
    expect(textSimilarity("", t("Tampa"))).toBe(0);
  });
  it("01.7 the portal's copy is the booking site's, byte for byte", () => {
    const a = readFileSync(join(root, "apps/booking/src/northwind-site/lib/seo-text.ts"), "utf8").replace(/\r\n/g, "\n");
    const b = readFileSync(join(root, "apps/portal/src/lib/seo-text.ts"), "utf8").replace(/\r\n/g, "\n");
    expect(a).toBe(b);
  });
  it("01.8 local pages are a v2 route, in the sitemap, and the car page has structured data", () => {
    expect(readFileSync(join(root, "apps/booking/src/lib/booking-design.ts"), "utf8")).toContain("'car-rental'");
    const sitemap = readFileSync(join(root, "apps/booking/src/app/sitemap.ts"), "utf8");
    expect(sitemap).toContain("/car-rental/${lp.slug}");
    expect(sitemap).toContain("/booking/${car.id}");
    expect(sitemap).toContain("custom_domain_live_at");
    expect(readFileSync(join(root, "apps/booking/src/app/(northwind-v2)/northwind-site-v2/(site)/booking/[vehicleId]/page.tsx"), "utf8")).toContain("application/ld+json");
  });
});
