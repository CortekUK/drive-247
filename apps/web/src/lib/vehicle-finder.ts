// feat-018 · Vehicle finder rules (Bryan's document, item 3). No imports, so Vitest runs them.

export type Centroids = Record<string, [number, number]>;

export interface FinderCar {
  tenant_slug: string;
  company_name: string;
  booking_base_url: string;
  operator_zip: string;
  currency_code: string;
  vehicle_id: string;
  vehicle_name: string;
  photo_url: string | null;
  daily_rent: number;
  car_url: string;
}

export const DEFAULT_RADIUS_MILES = 50;

/** Straight-line distance in miles between two [lat, lng] points. */
export function milesBetween(a: [number, number], b: [number, number]): number {
  const R = 3958.8;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b[0] - a[0]);
  const dLng = rad(b[1] - a[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function normaliseZip(input: string): string | null {
  const m = input.trim().match(/^(\d{5})(?:-\d{4})?$/);
  return m ? m[1] : null;
}

/** Cars within the radius of the zip, nearest first, cheapest first at the same distance. */
export function carsNear(zip: string, cars: readonly FinderCar[], centroids: Centroids, radiusMiles = DEFAULT_RADIUS_MILES) {
  const here = centroids[zip];
  if (!here) return null;
  return cars
    .map((c) => {
      const there = centroids[c.operator_zip];
      return there ? { ...c, miles: Math.round(milesBetween(here, there)) } : null;
    })
    .filter((c): c is FinderCar & { miles: number } => c !== null && c.miles <= radiusMiles)
    .sort((a, b) => a.miles - b.miles || a.daily_rent - b.daily_rent);
}

/** The link out, tagged so the company's analytics can see Drive247 sent the renter. */
export function bookingHref(carUrl: string): string {
  const u = new URL(carUrl);
  u.searchParams.set("utm_source", "drive247");
  u.searchParams.set("utm_medium", "vehicle-finder");
  return u.toString();
}
