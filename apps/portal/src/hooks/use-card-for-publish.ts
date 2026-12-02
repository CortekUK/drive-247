"use client";

/**
 * feat-021 · "Publishing needs a card" (Neema's spec, item 2; Haris, 3 Dec:
 * the "Opening soon" page).
 *
 * A company that skipped the card at signup has its booking site on hold
 * (`tenants.booking_site_held`): the public sees "Opening soon" while the owner
 * sets everything up and previews it. Pressing Publish opens the card form
 * ("Add a card to go live. No charge until [date]."); once the card is saved
 * the hold is lifted by `platform-card`, and the publish goes ahead in the same
 * click. With no hold, Publish works exactly as before.
 */

import { useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import { useTenant } from "@/contexts/TenantContext";
import { openAddCard } from "@/lib/card-skip";

export function useBookingSiteHeld(): { held: boolean; loading: boolean } {
  const { tenant } = useTenant();
  const { data, isLoading } = useQuery({
    queryKey: ["booking-site-held", tenant?.id],
    enabled: !!tenant?.id,
    staleTime: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tenants")
        .select("booking_site_held")
        .eq("id", tenant!.id)
        .maybeSingle();
      if (error) return false;
      return (data as { booking_site_held?: boolean } | null)?.booking_site_held === true;
    },
  });
  return { held: data === true, loading: isLoading };
}

/**
 * `await ensureCard()` before publishing: true when publishing may go ahead
 * (no hold, or the card was just added), false when the card form was closed.
 */
export function useCardForPublish(): { held: boolean; ensureCard: () => Promise<boolean> } {
  const { tenant } = useTenant();
  const queryClient = useQueryClient();
  const { held } = useBookingSiteHeld();

  const ensureCard = useCallback(async () => {
    if (!held) return true;
    const added = await openAddCard("publish");
    if (added) {
      queryClient.setQueryData(["booking-site-held", tenant?.id], false);
      void queryClient.invalidateQueries({ queryKey: ["booking-site-held"] });
    }
    return added;
  }, [held, queryClient, tenant?.id]);

  return { held, ensureCard };
}
