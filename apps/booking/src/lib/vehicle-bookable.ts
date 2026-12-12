/**
 * The last check before a booking is saved: can this car still be booked?
 *
 * Checkout used to ask only "is it paused?", so a car the operator had sold, or
 * put in repair, could still be booked through a saved selection or a direct link.
 * The fleet lists offer only Available and Rented cars that are not paused or
 * retired; this is the same rule. No row at all means the car is gone or retired
 * (a visitor cannot read a retired car), which is not bookable either.
 */
export const VEHICLE_BOOKABLE_COLUMNS = "is_paused, is_disposed, status";

export function isVehicleBookable(
  row: { is_paused?: boolean | null; is_disposed?: boolean | null; status?: string | null } | null | undefined,
): boolean {
  if (!row) return false;
  if (row.is_paused || row.is_disposed) return false;
  // Case-insensitive, like the fleet list's `ilike`, so a car the list shows is never refused here.
  const status = (row.status ?? "").trim().toLowerCase();
  return status === "available" || status === "rented";
}
