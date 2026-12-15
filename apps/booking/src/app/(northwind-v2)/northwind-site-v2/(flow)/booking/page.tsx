import type { Metadata } from "next";
import { Suspense } from "react";

import { BookingFlowSkeleton } from "@nw/site-v2/book/booking-flow-page";
import { SimpleBookingPage } from "@nw/site-v2/book-simple/simple-booking-page";

/**
 * /booking (v2). The booking in two screens: place, dates and car, then details
 * and payment. See `simple-booking-page.tsx`.
 *
 * Suspense because the flow keeps its step in the query (`useSearchParams`).
 */

export const metadata: Metadata = {
  title: "Book a car",
  description: "Choose your dates and place, pick a car that is free for them, and see the full price before you pay.",
};

export default function BookingRouteV2() {
  return (
    <Suspense fallback={<BookingFlowSkeleton />}>
      <SimpleBookingPage />
    </Suspense>
  );
}
