/** Rentals list: does this rental match what was typed? Pure, so Vitest runs it (feat-047, 01.4). */
export function matchesRentalSearch(
  rental: { rental_number?: string | null; customer?: { name?: string | null } | null; vehicle?: { reg?: string | null } | null },
  search: string,
): boolean {
  if (!search) return true;
  const typed = search.toLowerCase();
  return [rental.rental_number, rental.customer?.name, rental.vehicle?.reg].some((v) => !!v && v.toLowerCase().includes(typed));
}
