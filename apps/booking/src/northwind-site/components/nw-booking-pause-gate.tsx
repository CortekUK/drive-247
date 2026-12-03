"use client";

import { useTenant } from "@nw/contexts/TenantContext";
import { BookingPauseGateFor } from "@/components/BookingPauseGate";

/**
 * "Booking on hold" for the new booking sites (northwind, northwind-v2), which
 * keep their own tenant context. Same rule and screen as the legacy site.
 */
export function NwBookingPauseGate({ children }: { children: React.ReactNode }) {
  const { tenant } = useTenant();
  return (
    <BookingPauseGateFor tenantId={tenant?.id ?? null} companyName={tenant?.company_name ?? null}>
      {children}
    </BookingPauseGateFor>
  );
}
