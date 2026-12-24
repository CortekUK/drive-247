import { loadFleetSeed } from "@nw/components/fleet/fleet-seed";
import { formatMoney } from "@nw/components/fleet/format";
import type { StatsContent } from "@nw/lib/cms/types";
import { getTenantSlug, loadSection } from "@nw/lib/cms/server";
import { ABOUT_TODAY } from "@nw/site-v2/sections/about-today";

/**
 * The operator's numbers, as the home page's "Why rent" strip and the About
 * page's picture show them. Two are real, read from the fleet: how many cars
 * there are and the lowest daily price. Two are the operator's own, from their
 * `about / stats` CMS rows: the average rating and years on the road — shown
 * only when the operator wrote them. "Rentals completed" is not used: a small
 * number there reads as a warning, not a boast.
 */

export type SiteNumber = {
  key: "cars" | "from" | "rating" | "years";
  to: number;
  decimals: number;
  prefix: string;
  suffix: string;
  label: string;
  /** Shown as written when the operator's value is not a number ("24/7"). */
  text?: string;
  /** Hidden by the operator; only ever present in the editor. */
  hidden?: boolean;
};

/** "4.8" + "/5" → a number to count to, and what goes around it. */
function fromCms(key: SiteNumber["key"], value: string, suffix: string, label: string): SiteNumber | null {
  const match = value.trim().match(/^([^\d]*)(\d+(?:\.\d+)?)(.*)$/);
  if (!match) return null;
  const [, before, digits, after] = match;
  return {
    key,
    to: Number(digits),
    decimals: digits.includes(".") ? digits.split(".")[1].length : 0,
    prefix: before,
    suffix: `${after}${suffix ?? ""}`,
    label,
  };
}

/** "$45" → prefix "$", 45, suffix "" — so the currency stays put while the number counts. */
function fromMoney(amount: number, currencyCode: string | null): Pick<SiteNumber, "to" | "prefix" | "suffix"> {
  const text = formatMoney(amount, currencyCode);
  const first = text.search(/\d/);
  const last = text.length - [...text].reverse().join("").search(/\d/);
  return { to: amount, prefix: text.slice(0, first), suffix: text.slice(last) };
}

/**
 * No defaults for these: "15+ years" and "4.9/5" were shown as facts about every
 * company that had not typed its own (19 Dec 2026). Nothing typed, nothing shown.
 */
const NO_STATS: StatsContent = { items: [] };

/** The numbers, in the order cars → lowest price → rating → years; any without data are left out. */
export async function loadSiteNumbers(): Promise<SiteNumber[]> {
  const slug = await getTenantSlug();
  const [seed, stats, today] = await Promise.all([
    loadFleetSeed(slug),
    loadSection("about", "stats", NO_STATS),
    loadSection("about", "about_today", ABOUT_TODAY),
  ]);

  const cars = seed?.vehicles ?? [];
  const rates = cars.map((v) => v.dailyRent).filter((r): r is number => r != null && r > 0);
  const rows = stats.items ?? [];
  const cms = (key: SiteNumber["key"], pattern: RegExp) => {
    const row = rows.find((item) => pattern.test(item.label ?? "") && item.value?.trim());
    return row ? fromCms(key, row.value, row.suffix, row.label) : null;
  };

  // The years the owner typed on the About page win, so Home and About show the same number.
  const ownYears = today.years_value.trim()
    ? fromCms("years", today.years_value, today.years_suffix, today.years_label.trim() || "Years in business")
    : null;

  return [
    ...(cars.length > 0
      ? [{ key: "cars" as const, to: cars.length, decimals: 0, prefix: "", suffix: "", label: "Cars to choose from" }]
      : []),
    ...(rates.length > 0
      ? [{ key: "from" as const, ...fromMoney(Math.min(...rates), seed?.currencyCode ?? null), decimals: 0, label: "A day, our lowest price" }]
      : []),
    ...[cms("rating", /rating/i), ownYears ?? cms("years", /year/i)].filter((stat): stat is SiteNumber => stat !== null),
  ];
}

/**
 * The home page's own edits over the numbers: a value or label the operator
 * typed replaces the computed one, and a hidden number is left out (kept,
 * marked, in the editor so it can be shown again). A blank value keeps the
 * live one, so clearing a number puts the real count back.
 */
export function applyNumberOverrides(
  numbers: SiteNumber[],
  overrides: Partial<Record<SiteNumber["key"], { value?: string; label?: string; hidden?: boolean }>>,
  editing: boolean,
): SiteNumber[] {
  return numbers
    .map((stat) => {
      const own = overrides[stat.key];
      if (!own) return stat;
      const label = own.label?.trim() || stat.label;
      const value = own.value?.trim() ?? "";
      const parsed = value ? fromCms(stat.key, value, "", label) : null;
      const next: SiteNumber = value
        ? (parsed ?? { ...stat, label, text: value })
        : { ...stat, label };
      return { ...next, hidden: own.hidden === true };
    })
    .filter((stat) => editing || !stat.hidden);
}
