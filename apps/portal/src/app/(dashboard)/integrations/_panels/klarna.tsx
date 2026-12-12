"use client";

// ── Installments with Klarna (feat-026) ──────────────────────────────────────
//
// One switch. The customer pays Klarna in parts; the company gets the whole
// amount up front from Stripe, so there is no plan to see or manage here.
//
// Whether it CAN be on is Stripe's answer, read by the `klarna-switch` edge
// function each time this opens, and that function refuses to switch it on for
// an account Klarna does not take. Nothing here writes to `tenants` itself.

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";

import { PaymentsEmptyArt } from "@/components/illustrations-v2/scenes/payments";
import { Button } from "@/components/ui-v2/button";
import { toast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { throwEdgeError } from "@/lib/edge-error";
import { useAuth } from "@/stores/auth-store";
import type { IntegrationPanelProps, PanelTenant } from "./_kit";
import { PanelError, PanelLoading, PanelNote, StatusChip } from "./_kit";
import { Hero } from "./_screens";

/** Northwind only, until Ghulam says otherwise. `_shared/klarna.ts` keeps the same list. */
export const KLARNA_SLUGS: readonly string[] = ["northwind"];

type Standing = "ready" | "no_stripe" | "square" | "not_available";
interface KlarnaState {
  enabled: boolean;
  standing: Standing;
}

async function callSwitch(tenantId: string, action: "status" | "on" | "off"): Promise<KlarnaState> {
  const { data, error } = await supabase.functions.invoke("klarna-switch", { body: { tenantId, action } });
  if (error) await throwEdgeError(error);
  return data as KlarnaState;
}

const stateKey = (tenantId: string) => ["klarna-switch", tenantId];

const useKlarna = (tenant: PanelTenant) =>
  useQuery({ queryKey: stateKey(tenant.id), queryFn: () => callSwitch(tenant.id, "status"), staleTime: 60_000, retry: 1 });

/** Why it cannot be turned on, in the operator's words. */
const BLOCKED: Record<Exclude<Standing, "ready">, string> = {
  no_stripe: "Connect Stripe first. Klarna payments arrive through your Stripe account.",
  square: "Klarna works with Stripe only. Your payments run on Square.",
  not_available: "Not available for your account yet. Stripe and Klarna decide which accounts can use it.",
};

export function KlarnaStatus({ tenant }: { tenant: PanelTenant }) {
  const { data, isPending, isError } = useKlarna(tenant);
  if (isPending) return <StatusChip state="loading" />;
  if (isError) return <StatusChip state="attention" label="Could not check" />;
  if (data.enabled && data.standing !== "ready") return <StatusChip state="attention" label="Customers can't use it" />;
  if (data.enabled) return <StatusChip state="connected" label="On" />;
  return <StatusChip state="disconnected" label={data.standing === "ready" ? "Off" : "Not available"} />;
}

export default function KlarnaPanel({ tenant }: IntegrationPanelProps) {
  const queryClient = useQueryClient();
  const { appUser } = useAuth();
  const canManage = appUser?.is_super_admin === true || appUser?.role === "head_admin" || appUser?.role === "admin";
  const state = useKlarna(tenant);
  const change = useMutation({
    mutationFn: (next: "on" | "off") => callSwitch(tenant.id, next),
    onSuccess: (data) => {
      queryClient.setQueryData(stateKey(tenant.id), data);
      toast({ title: data.enabled ? "Klarna is on" : "Klarna is off" });
    },
    onError: (error) => {
      toast({ title: "Nothing was changed", description: (error as Error).message, variant: "destructive" });
      void queryClient.invalidateQueries({ queryKey: stateKey(tenant.id) });
    },
  });

  if (state.isPending) return <PanelLoading />;
  if (state.isError) return <PanelError message={(state.error as Error).message} onRetry={() => void state.refetch()} />;

  const { enabled, standing } = state.data;
  const blocked = standing === "ready" ? null : BLOCKED[standing];
  return (
    <Hero
      art={PaymentsEmptyArt}
      title="Installments with Klarna"
      actions={
        <div className="flex flex-col items-center gap-3">
          {blocked ? <PanelNote tone={enabled ? "warn" : "info"}>{blocked}</PanelNote> : null}
          {enabled || !blocked ? (
            <Button
              className="h-10 rounded-2xl px-6"
              variant={enabled ? "outline" : "default"}
              disabled={!canManage || change.isPending}
              onClick={() => change.mutate(enabled ? "off" : "on")}
            >
              {change.isPending ? <Loader2 className="animate-spin" /> : null}
              {enabled ? "Turn off" : "Turn on"}
            </Button>
          ) : null}
          {!canManage ? <p className="text-xs text-muted-foreground">Only an admin can change this.</p> : null}
        </div>
      }
    >
      Let customers split the cost. You get the full amount up front.
      <span className="mt-3 block">
        Stripe charges 5.99% + $0.30 for each Klarna payment, instead of your normal card fee. Klarna decides which customers are approved.
      </span>
    </Hero>
  );
}
