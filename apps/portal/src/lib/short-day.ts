/**
 * "Dec 30", and "Dec 30, 2025" when it is not this year. Rentals that came from
 * v1 can be a year old and still open: "Overdue · Dec 30" read in December as a
 * date still to come.
 */
export function shortDay(date: Date, now: Date = new Date()): string {
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    ...(date.getFullYear() === now.getFullYear() ? {} : { year: "numeric" }),
  });
}
