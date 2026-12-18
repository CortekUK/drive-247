"use client";

/**
 * A rental made in v2, seen in v1 (Ghulam, 14 Dec 2026).
 *
 * A company on v1 can also make rentals from its v2 link. Such a rental still
 * shows here, so the car reads as booked, but it is not changed or paid for
 * from v1: its payments follow the v2 model (feat-033), which v1 knows nothing
 * about. One button opens it where it belongs.
 *
 * What marks a rental as made in v2 is its row in `rental_payment_plans`. A
 * rental without one, which is every rental v1 has ever made, is not touched:
 * the page under this renders exactly as it always has. If the read fails, the
 * same: v1 as before.
 */

import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { V2_LINK_PREFIX } from "@/lib/v2-link";

/** This rental in the same company's v2 portal: acme.portal… -> v2-acme.portal…, on whatever site we are on. */
function v2Address(rentalId: string): string {
  if (typeof window === "undefined") return `/rentals/${rentalId}`;
  const { protocol, host } = window.location;
  return `${protocol}//${V2_LINK_PREFIX}${host}/rentals/${rentalId}`;
}

export function V2RentalLock({ rentalId, children }: { rentalId: string; children: ReactNode }) {
  const { data: madeInV2 } = useQuery({
    queryKey: ["rental-made-in-v2", rentalId],
    queryFn: async () => {
      // Newer than the generated types.
      const { data, error } = await (supabase as unknown as { from: (table: string) => any }) // eslint-disable-line @typescript-eslint/no-explicit-any
        .from("rental_payment_plans")
        .select("rental_id")
        .eq("rental_id", rentalId)
        .maybeSingle();
      if (error) return false;
      return data !== null;
    },
    enabled: !!rentalId,
    staleTime: 5 * 60_000,
  });

  if (!madeInV2) return <>{children}</>;

  return (
    <>
      <div
        role="status"
        className="sticky top-0 z-30 mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3"
      >
        <p className="text-sm text-amber-900">
          <span className="font-semibold">This rental was made in v2.</span> You can see it here, but it is changed and paid for in v2.
        </p>
        <a
          href={v2Address(rentalId)}
          className="inline-flex h-9 items-center gap-1.5 rounded-md bg-amber-900 px-4 text-sm font-medium text-white hover:bg-amber-800"
        >
          Open in v2
          <ArrowUpRight className="size-4" aria-hidden />
        </a>
      </div>
      {/* Shown, not usable: nothing under here can be clicked, typed in or tabbed to. */}
      <div {...({ inert: true } as object)} aria-disabled="true" className="pointer-events-none select-none opacity-70">
        {children}
      </div>
    </>
  );
}
