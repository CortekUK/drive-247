/**
 * Turo Sync choices (5 Dec 2026): what the company wants Turo Sync to bring in.
 *
 *  - Import automatically (tenants.turo_auto_import)
 *  - Turo cars switched off (turo_sync_car_exclusions)
 *  - One trip skipped (turo_bridge_reservations.sync_state = 'ignored')
 *
 * Reads are RLS-scoped; every write goes through the `turo-sync-choices` edge
 * function, which checks the signed-in user and their company.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useTenant } from "@/contexts/TenantContext";
import { describeInvokeError, turoBridgeQueryKey } from "@/hooks/use-turo-bridge";

export const TURO_CHOICES_FN = "turo-sync-choices";

export type TuroSyncSettings = {
  autoImport: boolean;
  /** Lower-cased Turo vehicle ids the company switched off. */
  carsOff: Set<string>;
};

export function turoSyncSettingsKey(tenantId: string | undefined) {
  return ["turo-sync-settings", tenantId] as const;
}

export function useTuroSyncSettings() {
  const { tenant } = useTenant();
  const tenantId = tenant?.id;
  return useQuery({
    queryKey: turoSyncSettingsKey(tenantId),
    enabled: !!tenantId,
    queryFn: async (): Promise<TuroSyncSettings> => {
      // `(supabase as any)`: the new column and table postdate the generated types.
      const [{ data: t, error: tErr }, { data: ex, error: exErr }] = await Promise.all([
        (supabase as any).from("tenants").select("turo_auto_import").eq("id", tenantId!).maybeSingle(),
        (supabase as any).from("turo_sync_car_exclusions").select("turo_vehicle_id").eq("tenant_id", tenantId!),
      ]);
      if (tErr) throw tErr;
      if (exErr) throw exErr;
      return {
        autoImport: (t as { turo_auto_import?: boolean } | null)?.turo_auto_import !== false,
        carsOff: new Set(((ex ?? []) as { turo_vehicle_id: string }[]).map((r) => r.turo_vehicle_id.trim().toLowerCase())),
      };
    },
  });
}

export type TuroChoice =
  | { action: "set_auto_import"; on: boolean }
  | { action: "set_car"; turo_vehicle_id: string; sync: boolean }
  | { action: "set_trip"; reservation_row_id: string; skip: boolean };

export function useSetTuroChoice() {
  const { tenant } = useTenant();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (choice: TuroChoice) => {
      const { data, error } = await supabase.functions.invoke(TURO_CHOICES_FN, {
        body: { ...choice, tenant_id: tenant?.id },
      });
      if (error) throw new Error(await describeInvokeError(error, TURO_CHOICES_FN));
      if (data && typeof data === "object" && (data as Record<string, unknown>).error) {
        throw new Error(String((data as Record<string, unknown>).error));
      }
      return data as Record<string, unknown>;
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: turoSyncSettingsKey(tenant?.id) });
      qc.invalidateQueries({ queryKey: turoBridgeQueryKey(tenant?.id) });
      qc.invalidateQueries({ queryKey: ["turo-vehicle-map"] });
    },
  });
}
