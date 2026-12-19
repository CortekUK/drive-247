/**
 * Rentals that are over in real life but were never closed.
 *
 * v2 reads an Active rental whose end date has passed as a car that is still
 * out, and a renewing one as a car with no return date. That is right for a
 * customer who is a few days late. It is wrong for a company that came from v1,
 * where finished rentals are often left Active: those cars could never be booked
 * again (Moore Luxe had none of 15 to offer, Paramount 8 of 22; 19 Dec 2026).
 *
 * A past rental stops holding its car when either is true:
 *  - the same car has gone out again since, so it must have come back;
 *  - it ended more than FINISHED_AFTER_DAYS days ago and does not renew. The
 *    portal's "Close finished rentals" draws the same line
 *    (apps/portal/src/hooks/use-finished-rentals.ts); keep the two equal.
 *
 * The database's own overlap guard goes by dates alone, so a car freed here is
 * never refused at checkout because of the old rental.
 *
 * Pure: no database, no React.
 */
export const FINISHED_AFTER_DAYS = 7;

export interface PastRental {
  id: string;
  vehicle_id?: string | null;
  status?: string | null;
  start_date: string;
  end_date: string | null;
}

/** Statuses that prove the car really went out. A Pending booking proves nothing. */
const WENT_OUT = new Set(['Active', 'Started', 'Closed', 'Completed']);

function daysBefore(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d - days)).toISOString().slice(0, 10);
}

/** How far back to read closed rentals as proof that a car went out again. */
export const proofFrom = (today: string): string => daysBefore(today, 60);

/**
 * The same car has really gone out since this rental ended, so it came back.
 * The portal's "cars that haven't come back" asks this too (use-today-operations.ts).
 */
export function wentOutAgain(rental: PastRental, all: readonly PastRental[], today: string): boolean {
  const end = rental.end_date;
  if (end === null || !rental.vehicle_id) return false;
  return all.some(
    (other) =>
      other.id !== rental.id &&
      other.vehicle_id === rental.vehicle_id &&
      !!other.status &&
      WENT_OUT.has(other.status) &&
      other.start_date >= end &&
      other.start_date > rental.start_date &&
      other.start_date <= today,
  );
}

/** Ids of past rentals that no longer hold their car. `all` may include closed ones, as proof. */
export function finishedRentalIds(all: readonly PastRental[], renewing: ReadonlySet<string>, today: string): Set<string> {
  const lateSince = daysBefore(today, FINISHED_AFTER_DAYS);
  const finished = new Set<string>();
  for (const rental of all) {
    const end = rental.end_date;
    if (end === null || end >= today) continue;
    // A booking that never started has nothing to renew.
    const renews = renewing.has(rental.id) && rental.status !== 'Pending';
    if (wentOutAgain(rental, all, today) || (!renews && end < lateSince)) finished.add(rental.id);
  }
  return finished;
}
