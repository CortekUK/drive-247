import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { bookingHref, carsNear, milesBetween, normaliseZip, type FinderCar } from "../../../../apps/web/src/lib/vehicle-finder";

const centroids = JSON.parse(readFileSync(join(__dirname, "../../../../apps/web/public/data/us-zip-centroids.json"), "utf8"));
const car = (id: string, zip: string, daily: number): FinderCar => ({
  tenant_slug: "co", company_name: "Co", booking_base_url: "https://co.drive-247.com", operator_zip: zip, currency_code: "USD",
  vehicle_id: id, vehicle_name: `Car ${id}`, photo_url: null, daily_rent: daily, car_url: `https://co.drive-247.com/booking/${id}`,
});

describe("01 vehicle finder", () => {
  it("01.1 the zip file covers the US (Census zip centres)", () => {
    expect(Object.keys(centroids).length).toBeGreaterThan(30000);
    for (const z of ["10001", "33602", "19103", "90001"]) expect(centroids[z]).toHaveLength(2);
  });
  it("01.2 distances are right: New York to Philadelphia is about 80 miles", () => {
    const d = milesBetween(centroids["10001"], centroids["19103"]);
    expect(d).toBeGreaterThan(75);
    expect(d).toBeLessThan(90);
  });
  it("01.3 a zip is 5 digits (zip+4 accepted), anything else is refused", () => {
    expect(normaliseZip(" 33602 ")).toBe("33602");
    expect(normaliseZip("33602-1234")).toBe("33602");
    expect(normaliseZip("3360")).toBeNull();
    expect(normaliseZip("abcde")).toBeNull();
  });
  it("01.4 only cars within 50 miles, nearest first, then cheapest", () => {
    const res = carsNear("33602", [car("far", "10001", 30), car("b", "33602", 60), car("a", "33602", 40), car("near", "33606", 20)], centroids)!;
    expect(res.map((c) => c.vehicle_id)).toEqual(["a", "b", "near"]);
    expect(res.find((c) => c.vehicle_id === "far")).toBeUndefined();
    expect(res[0].miles).toBe(0);
  });
  it("01.5 an unknown zip is told apart from 'no cars'", () => {
    expect(carsNear("00000", [car("a", "33602", 40)], centroids)).toBeNull();
    expect(carsNear("99501", [car("a", "33602", 40)], centroids)).toEqual([]);
  });
  it("01.6 'Book' goes to the company's own site, tagged as sent by Drive247", () => {
    const h = new URL(bookingHref("https://co.drive-247.com/booking/abc"));
    expect(h.origin + h.pathname).toBe("https://co.drive-247.com/booking/abc");
    expect(h.searchParams.get("utm_source")).toBe("drive247");
  });
});
