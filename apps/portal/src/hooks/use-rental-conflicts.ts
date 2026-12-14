import type { SupabaseClient } from '@supabase/supabase-js';

export interface RentalConflict {
  id: string;
  start_date: string;
  // null when the conflicting rental is open-ended. Display layer should render as "Ongoing".
  end_date: string | null;
  status: string;
  customerName: string;
}

export interface ConflictResult {
  rentalConflicts: RentalConflict[];
  hasConflicts: boolean;
}

/**
 * Imperatively check for vehicle rental conflicts before creating a new rental.
 * Returns detailed conflict info for the conflict resolution dialog.
 */
export async function checkRentalConflicts(
  supabase: SupabaseClient,
  tenantId: string,
  vehicleId: string,
  startDate: string,
  endDate: string,
  excludeRentalId?: string,
  times?: { pickupTime?: string | null; returnTime?: string | null },
): Promise<ConflictResult> {
  // Query 1: Check for overlapping Pending/Active rentals on the same vehicle.
  // Open-ended rentals (end_date IS NULL) are also detected via the OR clause —
  // they occupy the vehicle until they are closed.
  let rentalQuery = supabase
    .from('rentals')
    .select('id, start_date, end_date, pickup_time, return_time, status, customers(name)')
    .eq('vehicle_id', vehicleId)
    .eq('tenant_id', tenantId)
    .in('status', ['Pending', 'Active'])
    .lte('start_date', endDate)
    .or(`end_date.gte.${startDate},end_date.is.null`);

  if (excludeRentalId) {
    rentalQuery = rentalQuery.neq('id', excludeRentalId);
  }

  const { data: rentalData, error: rentalError } = await rentalQuery;
  if (rentalError) throw rentalError;

  // Same-day turnarounds: the date query above treats both rentals as owning the
  // whole shared day. Compare pickup/return times the way check_rental_overlap
  // does — a missing pickup counts as 00:00 and a missing return as 23:59:59.
  const at = (date: string, time: string | null | undefined, fallback: string) =>
    `${date}T${(time || fallback).slice(0, 8).padEnd(8, ':00')}`;
  const newStart = at(startDate, times?.pickupTime, '00:00:00');
  const newEnd = at(endDate, times?.returnTime, '23:59:59');

  const rentalConflicts: RentalConflict[] = (rentalData || [])
    .filter((r: any) => {
      const otherStart = at(r.start_date, r.pickup_time, '00:00:00');
      const otherEnd = r.end_date ? at(r.end_date, r.return_time, '23:59:59') : '9999-12-31T23:59:59';
      return otherStart < newEnd && otherEnd > newStart;
    })
    .map((r: any) => ({
      id: r.id,
      start_date: r.start_date,
      end_date: r.end_date,
      status: r.status,
      customerName: r.customers?.name || 'Unknown',
    }));

  return {
    rentalConflicts,
    hasConflicts: rentalConflicts.length > 0,
  };
}
