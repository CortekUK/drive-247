"use client";

/**
 * The discount saved on the company at signup (the running campaign's: JAN20,
 * NEWYEAR20, BF30), or null. One reader for the no-card strip and the "Add
 * card" window (feat-048), so the two can never say different numbers.
 */

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";

import { supabaseUntyped } from "@/integrations/supabase/client";
import { useTenant } from "@/contexts/TenantContext";
import { savedPercentOff, type SavedDiscountRow, type SavedPercentOff } from "@/lib/card-skip";

export function useSignupDiscount(): SavedPercentOff | null {
  const { tenant } = useTenant();
  const { data: saved } = useQuery({
    queryKey: ["signup-discount", tenant?.id],
    enabled: !!tenant?.id,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data } = await supabaseUntyped
        .from("promo_code_redemptions")
        .select("discount_snapshot, discount_ends_at")
        .eq("tenant_id", tenant!.id)
        .order("redeemed_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      return (data ?? null) as SavedDiscountRow | null;
    },
  });
  return useMemo(() => savedPercentOff(saved, Date.now()), [saved]);
}
