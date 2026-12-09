"use client";

/**
 * feat-023: which provider a company texts and calls through.
 *
 * Ghulam, 10 Dec 2026: everyone moves to Telnyx. A company still on its old
 * Twilio connection keeps Twilio until it connects Telnyx, and every new
 * connection is Telnyx. The edge functions have the same rule in
 * supabase/functions/_shared/telnyx-pure.ts (`commsProvider`).
 */
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useTenant } from "@/contexts/TenantContext";

import { commsProvider, type CommsProvider } from "./comms-provider-rule";

export { commsProvider, type CommsProvider };

export const commsProviderKey = (tenantId: string | undefined) => ["comms-provider", tenantId] as const;

/** The company's provider. `undefined` until the tenant row has been read. */
export function useCommsProvider(): CommsProvider | undefined {
  const { tenant } = useTenant();
  const { data } = useQuery({
    queryKey: commsProviderKey(tenant?.id),
    queryFn: async (): Promise<CommsProvider> => {
      const { data, error } = await supabase
        .from("tenants")
        .select("telnyx_account_label, twilio_account_sid")
        .eq("id", tenant!.id)
        .maybeSingle();
      if (error) throw error;
      return commsProvider(data as unknown as Record<string, string | null> | null);
    },
    enabled: !!tenant?.id,
    staleTime: 60_000,
  });
  return data;
}
