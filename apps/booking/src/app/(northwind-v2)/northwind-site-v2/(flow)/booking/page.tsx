import type { Metadata } from "next";
import { Suspense } from "react";

import { BookingFlowPage, BookingFlowSkeleton } from "@nw/site-v2/book/booking-flow-page";

/**
 * /booking (v2). The booking, one screen at a time: when, where, car, extras,
 * then pay. See `booking-flow-page.tsx`.
 *
 * Suspense because the flow keeps its step in the query (`useSearchParams`).
 */

export const metadata: Metadata = {
  title: "Book a car",
  description: "Choose your dates and place, pick a car that is free for them, and see the full price before you pay.",
};

export default function BookingFlowRouteV2() {
  return (
    <Suspense fallback={<BookingFlowSkeleton />}>
      <BookingFlowPage />
    </Suspense>
  );
}
