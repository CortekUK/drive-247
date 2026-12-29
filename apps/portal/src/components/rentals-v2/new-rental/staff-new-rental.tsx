"use client";

/**
 * New Rental, as the booking site has it (Ghulam, 12 Dec 2026, Northwind only).
 *
 * The screens are the booking site's own files, imported as they are: place,
 * dates and car, then the card. What staff do differently is in the provider
 * below, and is described in `staff-booking.tsx` beside those screens.
 */

import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast as sonnerToast } from "sonner";
import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";

import { StaffBookingProvider, type PickedCustomer, type StaffBooking } from "@nw/components/booking/staff-booking";
import { TenantProvider as BookingTenantProvider } from "@nw/contexts/TenantContext";
import { SimpleBookingPage } from "@nw/site-v2/book-simple/simple-booking-page";
import { ConnectStripeRequiredDialog } from "@/components/rentals/connect-stripe-required-dialog";
import { useTenant } from "@/contexts/TenantContext";
import { useRentalCreationGate } from "@/hooks/use-rental-creation-gate";
import { supabase } from "@/integrations/supabase/client";
import { bookingOriginFor } from "@/lib/booking-origin";
import { useAuth } from "@/stores/auth-store";

import { CustomerChoice } from "./customer-choice";

/**
 * Every way in ends up here (the phone's + button, search, Finances, a typed address),
 * so payments are asked for here and not only by the buttons (Hamza, 29 Dec 2026).
 */
export default function StaffNewRental() {
  const { blocked, cashOnly, dismiss } = useRentalCreationGate();
  if (blocked) return <ConnectStripeRequiredDialog open onDismiss={dismiss} />;
  return <NewRentalFlow cashOnly={cashOnly} />;
}

function NewRentalFlow({ cashOnly }: { cashOnly: boolean }) {
  const { tenant } = useTenant();
  const { appUser } = useAuth();
  const mayConnect = !!appUser?.is_super_admin || appUser?.role === "head_admin" || appUser?.role === "admin";
  const router = useRouter();
  const portalQueries = useQueryClient();
  // Its own cache: the booking site's keys ("tenant", "vehicles") hold other shapes.
  const [queries] = useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: 60_000, refetchOnWindowFocus: false } } }));
  const [customer, setCustomer] = useState<PickedCustomer | null>(null);

  // New Rental pressed on a customer's own page: that customer is picked already.
  const [wanted] = useState(useSearchParams().get("customer"));
  const tenantId = tenant?.id;
  useEffect(() => {
    if (!wanted || !tenantId) return;
    let gone = false;
    void supabase
      .from("customers")
      .select("id, name, email, phone, is_blocked")
      .eq("id", wanted)
      .eq("tenant_id", tenantId)
      .maybeSingle()
      .then(({ data }) => {
        if (gone || !data || data.is_blocked) return;
        setCustomer((now) => now ?? { id: data.id, name: data.name, email: data.email, phone: data.phone });
      });
    return () => {
      gone = true;
    };
  }, [wanted, tenantId]);

  const slug = tenant?.slug ?? null;
  const staff = useMemo<StaffBooking>(
    () => ({
      customer,
      details: (error) => <CustomerChoice customer={customer} onPick={setCustomer} error={error} />,
      termsUrl: `${bookingOriginFor(slug)}/terms`,
      onClose: () => router.push("/rentals"),
      onPaid: (rentalId, notice) => {
        if (notice) sonnerToast.success(notice);
        void portalQueries.invalidateQueries();
        // Back must not land on a finished booking.
        router.replace(`/rentals/${rentalId}`);
      },
      cashOnly,
      onSetUpPayments: mayConnect ? () => router.push("/integrations") : undefined,
    }),
    [customer, slug, router, portalQueries, cashOnly, mayConnect],
  );

  if (!slug) return null;
  return (
    <QueryClientProvider client={queries}>
      <BookingTenantProvider initialTenantSlug={slug}>
        <StaffBookingProvider value={staff}>
          <SimpleBookingPage />
        </StaffBookingProvider>
      </BookingTenantProvider>
    </QueryClientProvider>
  );
}
