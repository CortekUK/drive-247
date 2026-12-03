import { BookingFlowSkeleton } from "@nw/site-v2/book/booking-flow-page";

/** /booking/<vehicleId> while it loads: the booking screens' own skeleton. */
export default function VehicleBookingLoadingV2() {
  return <BookingFlowSkeleton />;
}
