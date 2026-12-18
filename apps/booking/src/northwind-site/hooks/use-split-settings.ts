"use client";

import { useQuery } from "@tanstack/react-query";

import { supabase } from "@nw/integrations/supabase/client";
import { DEFAULT_EVERY_DAYS, cleanEveryDays } from "@nw/lib/split/split-rules";

/** A company's Split payments setting (feat-033). No row means it has never switched it on. */
export interface SplitSettings {
  enabled: boolean;
  everyDays: number;
}

export const SPLIT_SETTINGS_KEY = "split-settings";

/**
 * Off by default: a company that has never opened the setting pays as before.
 * A failed read is also "off", so a booking is never split by mistake.
 */
export function useSplitSettings(tenantId: string | null | undefined) {
  return useQuery({
    queryKey: [SPLIT_SETTINGS_KEY, tenantId],
    queryFn: async (): Promise<SplitSettings> => {
      // Newer than the generated types.
      const { data, error } = await (supabase as unknown as { from: (table: string) => any }) // eslint-disable-line @typescript-eslint/no-explicit-any
        .from("tenant_payment_settings")
        .select("split_payments_enabled, split_every_days")
        .eq("tenant_id", tenantId)
        .maybeSingle();
      if (error) throw error;
      return {
        enabled: data?.split_payments_enabled === true,
        everyDays: cleanEveryDays(data?.split_every_days) ?? DEFAULT_EVERY_DAYS,
      };
    },
    enabled: !!tenantId,
    staleTime: 60_000,
  });
}
