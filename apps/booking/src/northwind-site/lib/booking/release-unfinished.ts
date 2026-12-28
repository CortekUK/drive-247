/**
 * A booking that was saved but never finished must not keep the car (feat-046, 03.1).
 *
 * The rental is written first, then its extras, invoice and charges. If one of those
 * fails the customer is told nothing was booked, so the rental is cancelled at once:
 * a Pending one blocks the car on those days for everybody.
 */
// deno-lint-ignore no-explicit-any
type AnyDb = { from(table: string): any };

/** True when the car is free again. One more try, because a dropped connection is the usual cause. */
export async function releaseUnfinishedRental(db: AnyDb, rentalId: string): Promise<boolean> {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const { error } = await db
        .from("rentals")
        // The same reason as a replaced draft: the renter is not shown it, staff are.
        .update({ status: "Cancelled", cancellation_reason: "customer_requested" })
        .eq("id", rentalId)
        .eq("status", "Pending")
        .eq("payment_status", "pending");
      if (!error) return true;
      console.error("[booking] unfinished rental not released:", rentalId, error.message);
    } catch (cause) {
      console.error("[booking] unfinished rental not released:", rentalId, cause);
    }
  }
  return false;
}
