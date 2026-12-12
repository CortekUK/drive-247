import type { Metadata } from "next";
import { Suspense } from "react";

import { getTenantSlug } from "@nw/lib/cms/server";
import { BookingFlowPage, BookingFlowSkeleton } from "@nw/site-v2/book/booking-flow-page";
import { SimpleBookingPage } from "@nw/site-v2/book-simple/simple-booking-page";
import { isSimpleBookingTenant } from "@nw/site-v2/book-simple/tenants";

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

export default async function BookingFlowRouteV2() {
  // Northwind books in two screens (feat-025); everyone else keeps this flow.
  const simple = isSimpleBookingTenant(await getTenantSlug());
  return (
    <Suspense fallback={<BookingFlowSkeleton />}>
      {simple ? <SimpleBookingPage /> : <BookingFlowPage />}
    </Suspense>
  );
}
