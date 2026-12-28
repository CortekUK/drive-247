/**
 * The few date-fns calls the portal's calendar makes, with the same names, so
 * the calendar itself can stay a copy (date-fns is not a dependency here).
 * They only ever see whole days ("yyyy-MM-dd"), in the device's own time.
 */

const PATTERNS: Record<string, Intl.DateTimeFormatOptions> = {
  "MMMM yyyy": { month: "long", year: "numeric" },
  MMMM: { month: "long" },
};

/** "yyyy-MM-dd" as that day's midnight. */
export function parseISO(day: string): Date {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function addMonths(date: Date, n: number): Date {
  return new Date(date.getFullYear(), date.getMonth() + n, 1);
}

export function getDay(date: Date): number {
  return date.getDay();
}

export function getDaysInMonth(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
}

/** Only the patterns the calendar uses. */
export function format(date: Date, pattern: "yyyy-MM" | "MMMM yyyy" | "MMMM" | "EEEE d MMMM" | "EEE d MMM"): string {
  if (pattern === "yyyy-MM") return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
  if (pattern === "EEEE d MMMM" || pattern === "EEE d MMM") {
    const width = pattern === "EEEE d MMMM" ? "long" : "short";
    const weekday = date.toLocaleDateString("en-US", { weekday: width });
    return `${weekday} ${date.getDate()} ${date.toLocaleDateString("en-US", { month: width })}`;
  }
  return date.toLocaleDateString("en-US", PATTERNS[pattern]);
}
