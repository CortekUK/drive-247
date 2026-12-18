import { useMemo } from "react";
import { usePendingBookings, type PendingBooking } from "@/hooks/use-pending-bookings";

/** A card hold lasts about a week. Past that there is nothing left to approve. */
const HOLD_DAYS = 7;

/**
 * Can the company still say yes or no to this request?
 *
 * `usePendingBookings` (v1's, left as it is) returns every website booking whose
 * hold was never taken, however old, so home showed requests from months ago for
 * rentals long closed or cancelled. Those rentals stay on the Rentals page.
 */
export function isOpenRequest(b: PendingBooking, now = Date.now()): boolean {
  if (["Closed", "Cancelled", "Rejected"].includes(b.rental?.status ?? "")) return false;
  const end = b.rental?.end_date ? Date.parse(`${b.rental.end_date.slice(0, 10)}T23:59:59`) : NaN;
  const ended = Number.isFinite(end) && end < now;
  return !ended || now - Date.parse(b.created_at) < HOLD_DAYS * 86_400_000;
}

/** Every v2 screen that counts or lists booking requests reads this one, so the numbers agree. */
export function useOpenBookingRequests() {
  const query = usePendingBookings();
  const data = useMemo(() => query.data?.filter((b) => isOpenRequest(b)), [query.data]);
  return { data, isLoading: query.isLoading, isError: query.isError };
}
