import { useQuery } from "@tanstack/react-query";

import { supabaseUntyped } from "@/integrations/supabase/client";
import { squareLinked } from "@/lib/payment-setup";

/** Has this Square company connected its Square account? `undefined` until known, or when it could not be read. */
export function useSquareLinked(tenantId: string | undefined, enabled: boolean): boolean | undefined {
  const { data } = useQuery({
    queryKey: ["square-linked", tenantId],
    queryFn: async () => {
      const { data, error } = await supabaseUntyped
        .from("square_connections_public")
        .select("status, location_id")
        .eq("tenant_id", tenantId!);
      if (error) throw error;
      return squareLinked((data ?? []) as Array<{ status: string | null; location_id: string | null }>);
    },
    enabled: !!tenantId && enabled,
    staleTime: 15_000,
  });
  return data;
}
