import { useCallback, useSyncExternalStore } from "react";
import { useQuery } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import { useTenant } from "@/contexts/TenantContext";
import { useSquareLinked } from "@/hooks/use-square-linked";
import { useIsLean } from "@/lib/lean-context";
import { takingCash } from "@/lib/payment-setup";
import { usePortalOnV2 } from "@/lib/v2-context";
import {
  dismissRentalGate,
  getRentalGateDismissalServerVersion,
  getRentalGateDismissalVersion,
  isRentalGateDismissed,
  subscribeRentalGateDismissal,
} from "@/lib/rental-gate-dismissal";
import {
  isRentalCreationBlocked,
  mayWaveRentalGate,
  type StripeConnectTenant,
} from "@/lib/stripe-connect-status";

/**
 * Should the New Rental flow be blocked because the company cannot take money yet (Stripe or Square)?
 *
 * Lean tenants only — see isRentalCreationBlocked for why this must not go
 * global. The query is skipped entirely for non-lean tenants, so the other ~35
 * production tenants pay nothing for this gate: no extra round trip, and
 * `blocked` is a constant false for them.
 *
 * The Connect columns are NOT on TenantContext (it carries branding and
 * operational config, not the Express/OAuth account fields), so they are read
 * here — the same columns, and the same rule, as use-setup-status.
 *
 * DISMISSAL IS FOLDED INTO `blocked` ON PURPOSE
 * ---------------------------------------------
 * The /rentals/new route does not merely render the dialog: it early-returns
 * the dialog INSTEAD of the form. So a dismissal held as local dialog state
 * would close the dialog and leave the operator staring at nothing — the route
 * would still be refusing to build the form behind it.
 *
 * Making the dismissal part of `blocked` itself means the single boolean the
 * route already branches on becomes false, and the form renders on the very
 * next paint. Every other consumer (the New Rental buttons on /rentals,
 * rentals/[id] and customers/[id]) reads the same boolean, so a dismissal is
 * consistent across the whole visit rather than per-component.
 */
export function useRentalCreationGate() {
  const { tenant, tenantSlug } = useTenant();
  const lean = useIsLean();
  // The RAW column flag, because `isRentalCreationBlocked` ORs it with the
  // canary slug list itself — the house convention for every gate the
  // v2-column work touched. Handing it the already-resolved `lean` would
  // un-gate northwind, whose row is not 'v2' until the SQL lands.
  const onV2 = usePortalOnV2();

  // Re-render this consumer when any component dismisses the gate. The version
  // is only a change signal; the actual answer is read below, per slug.
  useSyncExternalStore(
    subscribeRentalGateDismissal,
    getRentalGateDismissalVersion,
    getRentalGateDismissalServerVersion,
  );

  const { data, isLoading } = useQuery({
    queryKey: ["rental-creation-gate", tenant?.id],
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("tenants")
        .select(
          "stripe_onboarding_complete, stripe_account_status, own_stripe_account_id, own_stripe_test_account_id, payment_provider, cash_payments_since",
        )
        .eq("id", tenant!.id)
        .single();

      if (error) throw error;
      return data as StripeConnectTenant & { cash_payments_since?: string | null };
    },
    // Only lean tenants can be blocked, so only they need the lookup.
    enabled: !!tenant?.id && lean,
    staleTime: 15_000,
  });

  // Read only for a company that chose Square.
  const squareConnected = useSquareLinked(tenant?.id, lean && data?.payment_provider === "square");

  /** May this company carry on without payments? Our own test company only. */
  const canDismiss = lean && mayWaveRentalGate(tenantSlug);

  // Guarded by `canDismiss` so a stray call from a non-lean surface cannot
  // record a dismissal that would later be honoured if the tenant list changed.
  const dismissed = canDismiss && isRentalGateDismissed(tenantSlug);

  const dismiss = useCallback(() => {
    if (!canDismiss) return;
    dismissRentalGate(tenantSlug);
  }, [canDismiss, tenantSlug]);

  const cannotTakeCards = isRentalCreationBlocked(data && { ...data, square_connected: squareConnected }, tenantSlug, onV2);
  const cashOnly = takingCash(data?.cash_payments_since, cannotTakeCards);

  return {
    /**
     * The company chose "I'll take cash for now" and has nothing connected (feat-030, spec 05):
     * rentals may be added, and every card or payment link button is left out. Always false in v1.
     */
    cashOnly,
    /**
     * True only for a lean tenant that has no way to take money yet and
     * who has not waved the gate away during this visit.
     */
    blocked: cannotTakeCards && !cashOnly && !dismissed,
    /** True while the lookup is in flight; callers must not block on unknown. */
    isLoading: lean && isLoading,
    /** True only for the canary: drives whether a close control may exist. */
    canDismiss,
    /** Records the dismissal for the rest of this visit. No-op if !canDismiss. */
    dismiss,
  };
}
