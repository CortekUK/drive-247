import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  BONZAH_EXTENSION_CUTOFF_MIN,
  bonzahCoverExpiresAt,
  bonzahExpiryLabel,
} from "@/lib/bonzah-dates";

/**
 * How far a rental's live Bonzah cover reaches, for Bonzah's rule that an
 * extension may only continue cover that has not lapsed.
 *
 * To the minute, not to the day (Brandon Rockow, 2026-11-30): a policy expires
 * at the pickup time on its last day, and an extension bought after that is
 * not valid. bonzah-create-quote and bonzah-confirm-payment enforce the same.
 *
 * `coverEnd`: last covered date (YYYY-MM-DD), null when there is no live
 * policy, undefined while loading. `lapsed` stays false while loading so the
 * UI does not flash a refusal; the server is the backstop.
 */
export function useBonzahCoverEnd(
  rentalId: string | null | undefined,
  timeZone: string | null | undefined,
  enabled = true
) {
  const { data } = useQuery({
    queryKey: ["bonzah-cover-end", rentalId],
    queryFn: async () => {
      const [policies, rental] = await Promise.all([
        supabase
          .from("bonzah_insurance_policies")
          .select("trip_start_date, trip_end_date, created_at")
          .eq("rental_id", rentalId!)
          .in("status", ["active", "payment_confirmed"])
          .order("trip_end_date", { ascending: false })
          .limit(1),
        supabase.from("rentals").select("pickup_time").eq("id", rentalId!).maybeSingle(),
      ]);
      if (policies.error) throw policies.error;
      const row = policies.data?.[0];
      if (!row?.trip_end_date) return { coverEnd: null, expiresAt: null };
      const coverEnd = String(row.trip_end_date).slice(0, 10);
      const expiresAt = bonzahCoverExpiresAt({
        coverEnd,
        pickupTime: (rental.data as { pickup_time?: string | null } | null)?.pickup_time ?? null,
        timeZone,
        coverStart: row.trip_start_date,
        createdAt: row.created_at,
      });
      return { coverEnd, expiresAt: expiresAt.toISOString() };
    },
    enabled: enabled && !!rentalId,
  });
  const coverEnd: string | null | undefined = data === undefined ? undefined : data.coverEnd;
  const expiresAt = data?.expiresAt ? new Date(data.expiresAt) : null;
  const now = Date.now();
  const expired = !!expiresAt && now >= expiresAt.getTime();
  const lapsed =
    data !== undefined &&
    (!expiresAt || now >= expiresAt.getTime() - BONZAH_EXTENSION_CUTOFF_MIN * 60_000);
  const label = expiresAt ? bonzahExpiryLabel(expiresAt, timeZone) : null;
  const lapsedReason = !lapsed
    ? null
    : !label
      ? "This rental has no Bonzah policy to extend, and Bonzah insurance can never be added after a rental has started."
      : expired
        ? `Bonzah cover on this rental expired on ${label}. Bonzah policies run in 24-hour blocks from the pickup time, and an extension can only be bought before the current policy runs out. After that it is a new rental agreement and a new policy.`
        : `Bonzah cover on this rental expires on ${label}. An extension has to be bought at least ${BONZAH_EXTENSION_CUTOFF_MIN} minutes before that, so the new cover starts the moment the old one ends.`;
  return { coverEnd, lapsed, lapsedReason, expiresAt };
}
