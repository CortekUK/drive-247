// feat-013 · Booking-site SEO text (Bryan's document, item 2).
// No imports: the portal keeps a byte-for-byte copy (apps/portal/src/lib/seo-text.ts), and
// docs/application/feat-013-booking-seo/evals/01-seo.test.ts fails if the two differ.

export interface VehicleSeoInput {
  make: string | null;
  model: string | null;
  year: number | string | null;
  city: string | null;
  daily: number | null;
  currencySymbol: string;
  company: string | null;
}

export interface SeoText {
  title: string;
  description: string;
  keywords: string;
}

const clean = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim();
const money = (n: number, sym: string) => `${sym}${Number.isInteger(n) ? n : n.toFixed(2)}`;

/** The automatic search fields for one car, used when the operator has not written their own. */
export function vehicleSeoDefaults(v: VehicleSeoInput): SeoText {
  const car = [clean(String(v.year ?? "")), clean(v.make), clean(v.model)].filter(Boolean).join(" ") || "Car";
  const makeModel = [clean(v.make), clean(v.model)].filter(Boolean).join(" ");
  const city = clean(v.city);
  const company = clean(v.company);
  const price = v.daily && v.daily > 0 ? money(v.daily, v.currencySymbol) : "";
  const title = `${car} rental${city ? ` in ${city}` : ""}${company ? ` | ${company}` : ""}`;
  const description =
    `Rent a ${car}${city ? ` in ${city}` : ""}${company ? ` from ${company}` : ""}` +
    `${price ? `, from ${price} a day` : ""}. See the full price and book online in minutes.`;
  const keywords = [
    makeModel && `${makeModel} rental`,
    makeModel && city && `${makeModel} rental ${city}`,
    clean(v.make) && `${clean(v.make)} rental`,
    city && `car rental ${city}`,
    city && `rent a car ${city}`,
  ].filter(Boolean).join(", ");
  return { title, description, keywords };
}

/** "Tampa International Airport" → "tampa-international-airport". */
export function slugify(name: string): string {
  return clean(name).toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);
}

export type LocalKind = "city" | "zip" | "airport";

export interface LocalDraftInput {
  kind: LocalKind;
  name: string;
  company: string;
  cars: { name: string; daily: number | null }[];
  currencySymbol: string;
  pickupLocations: string[];
  delivery: boolean;
  minimumAge: number | null;
}

/**
 * A first draft of a local page, written from the operator's own details (their cars, prices, pickup
 * places, delivery and age rule), so no two operators' pages read the same. The operator edits it.
 */
export function localPageDraft(d: LocalDraftInput): SeoText & { body: string } {
  const place = clean(d.name);
  const company = clean(d.company);
  const where = d.kind === "zip" ? `the ${place} area` : d.kind === "airport" ? place : place;
  const label = d.kind === "airport" ? `${place} car rental pickup` : `Car rental in ${place}`;
  const priced = d.cars.filter((c) => c.daily && c.daily > 0).sort((a, b) => (a.daily! - b.daily!));
  const from = priced.length ? money(priced[0].daily!, d.currencySymbol) : "";
  const carNames = d.cars.map((c) => clean(c.name)).filter(Boolean).slice(0, 6);

  const paras: string[] = [];
  paras.push(
    `${company} rents cars in ${where}${from ? `, from ${from} a day` : ""}. ` +
    `Book online, see the full price before you pay, and pick up when it suits you.`,
  );
  if (carNames.length) paras.push(`Cars you can book in ${place}: ${carNames.join(", ")}.`);
  if (d.pickupLocations.length) {
    paras.push(`Pick up from ${d.pickupLocations.slice(0, 4).map(clean).join("; ")}.`);
  }
  if (d.delivery) paras.push(`We can also deliver your car in ${where}.`);
  if (d.minimumAge) paras.push(`Drivers must be ${d.minimumAge} or older with a valid licence.`);

  return {
    title: `${label}${company ? ` | ${company}` : ""}`,
    description: `${label} with ${company}${from ? ` from ${from} a day` : ""}. ${carNames.length ? `${carNames.slice(0, 3).join(", ")} and more.` : ""} Book online.`.replace(/\s+/g, " ").trim(),
    keywords: [`car rental ${place}`, `rent a car ${place}`, d.kind === "airport" ? `${place} car rental` : `${place} car hire`].join(", "),
    body: paras.join("\n\n"),
  };
}

/**
 * How alike two page texts are, 0 to 1 (shared three-word runs). Google penalises pages that are the
 * same text with only the place swapped, so the portal warns at 0.7 or more within one company.
 */
export function textSimilarity(a: string, b: string): number {
  const grams = (s: string) => {
    const w = clean(s).toLowerCase().replace(/[^a-z0-9 ]/g, "").split(" ").filter(Boolean);
    const out = new Set<string>();
    for (let i = 0; i + 2 < w.length; i++) out.add(`${w[i]} ${w[i + 1]} ${w[i + 2]}`);
    return out;
  };
  const x = grams(a), y = grams(b);
  if (!x.size || !y.size) return 0;
  let same = 0;
  for (const g of x) if (y.has(g)) same++;
  return same / (x.size + y.size - same);
}

export const TOO_SIMILAR = 0.7;
