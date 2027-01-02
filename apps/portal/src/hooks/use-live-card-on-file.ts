import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useTenant } from "@/contexts/TenantContext";
import { useAuth } from "@/stores/auth-store";

export interface LiveCardOnFile {
  brand: string | null;
  /** Null for a Link / wallet card — Stripe hides the underlying number. */
  last4: string | null;
  exp_month: number | null;
  exp_year: number | null;
}

/**
 * The card Stripe currently has on the platform subscription, read LIVE.
 *
 * Why this exists: the Billing page shows the card from the stored
 * `tenant_subscriptions` row, which `subscription-webhook` only fills when
 * Stripe hands us a plain card (brand + last4). A card added on Stripe's own
 * billing portal as a Link / Apple Pay / Google Pay wallet arrives with no plain
 * card number, so the row stayed empty and the page said "No payment method on
 * file" even though Stripe will bill that wallet. This asks `get-subscription-
 * details` for the live default payment method so the page can show it instead.
 *
 * Only runs when `enabled` (i.e. the stored row has no card), so a tenant whose
 * card is already stored never makes the extra Stripe call. Fails closed: a read
 * error returns no card, and the page falls back to "No payment method on file"
 * exactly as before.
 */
export function useLiveCardOnFile(enabled: boolean) {
  const { tenant } = useTenant();
  const { session } = useAuth();
  return useQuery({
    queryKey: ["live-card-on-file", tenant?.id],
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke("get-subscription-details", {
        body: { tenantId: tenant!.id },
      });
      if (error) throw error;
      return ((data?.cardOnFile as LiveCardOnFile | null) ?? null);
    },
    enabled: enabled && !!tenant && !!session,
    staleTime: 60_000,
    retry: false,
  });
}
