/**
 * Growth > Leads > Sources (feat-035 Part 2).
 *
 * Reads the tenant's growth_sources + alert settings and drives the connect
 * edge function (growth-sources). Meta uses a Facebook Login popup; Google shows
 * a URL + key to paste into a lead form. Only a head admin or admin may act.
 */
"use client";

import { useCallback, useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase, supabaseUntyped } from "@/integrations/supabase/client";
import { useTenant } from "@/contexts/TenantContext";
import { throwEdgeError } from "@/lib/edge-error";

export type GrowthProvider = "meta" | "google";
export type GrowthSourceStatus = "waiting" | "connected" | "error" | "disconnected";

export interface GrowthSourceRow {
  id: string;
  tenant_id: string;
  provider: GrowthProvider;
  status: GrowthSourceStatus;
  account_label: string | null;
  demo_report_back: boolean;
  last_error: string | null;
  updated_at: string;
}

export interface GrowthAlertSettings {
  email_enabled: boolean;
  sms_enabled: boolean;
}

export function useGrowthSources() {
  const { tenant } = useTenant();
  const qc = useQueryClient();

  useEffect(() => {
    if (!tenant?.id) return;
    const ch = supabaseUntyped
      .channel(`growth-sources-${tenant.id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "growth_sources", filter: `tenant_id=eq.${tenant.id}` },
        () => qc.invalidateQueries({ queryKey: ["growth-sources", tenant.id] }))
      .subscribe();
    return () => { void supabaseUntyped.removeChannel(ch); };
  }, [tenant?.id, qc]);

  const sources = useQuery({
    queryKey: ["growth-sources", tenant?.id],
    enabled: !!tenant?.id,
    queryFn: async (): Promise<GrowthSourceRow[]> => {
      const { data, error } = await supabaseUntyped
        .from("growth_sources").select("*").eq("tenant_id", tenant!.id);
      if (error) throw error;
      return (data ?? []) as GrowthSourceRow[];
    },
  });

  const alerts = useQuery({
    queryKey: ["growth-alert-settings", tenant?.id],
    enabled: !!tenant?.id,
    queryFn: async (): Promise<GrowthAlertSettings> => {
      const { data } = await supabaseUntyped
        .from("growth_alert_settings").select("email_enabled, sms_enabled").eq("tenant_id", tenant!.id).maybeSingle();
      return { email_enabled: data?.email_enabled ?? true, sms_enabled: data?.sms_enabled ?? false };
    },
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["growth-sources", tenant?.id] });
    qc.invalidateQueries({ queryKey: ["growth-alert-settings", tenant?.id] });
  };

  const call = async <T,>(action: string, body: Record<string, unknown> = {}): Promise<T> => {
    const { data, error } = await supabase.functions.invoke("growth-sources", { body: { action, ...body } });
    if (error) await throwEdgeError(error);
    return data as T;
  };

  const connectMeta = useMutation({
    mutationFn: async () => {
      const redirectUri = `${window.location.origin}/growth/oauth/meta`;
      const { url } = await call<{ url: string }>("meta_oauth_url", { redirect_uri: redirectUri });
      const code = await openOAuthPopup(url, "meta");
      if (!code) throw new Error("Facebook sign-in was cancelled");
      return call<{ pages: { id: string; name: string }[] }>("meta_connect", { code, redirect_uri: redirectUri });
    },
    onSuccess: (r) => { invalidate(); toast.success(`Connected ${r.pages.length} Page${r.pages.length === 1 ? "" : "s"}`); },
    onError: (e: Error) => toast.error(e.message),
  });

  const connectGoogle = useMutation({
    mutationFn: () => call<{ webhook_url: string; key: string }>("google_connect"),
    onSuccess: invalidate,
    onError: (e: Error) => toast.error(e.message),
  });

  const rotateGoogle = useMutation({
    mutationFn: () => call<{ webhook_url: string; key: string }>("google_rotate"),
    onSuccess: () => { invalidate(); toast.success("New key issued"); },
    onError: (e: Error) => toast.error(e.message),
  });

  const disconnect = useMutation({
    mutationFn: (provider: GrowthProvider) => call("disconnect", { provider }),
    onSuccess: () => { invalidate(); toast.success("Disconnected"); },
    onError: (e: Error) => toast.error(e.message),
  });

  const setDemo = useMutation({
    mutationFn: ({ provider, on }: { provider: GrowthProvider; on: boolean }) => call("set_demo", { provider, on }),
    onSuccess: invalidate,
    onError: (e: Error) => toast.error(e.message),
  });

  const setAlert = useMutation({
    mutationFn: (s: GrowthAlertSettings) => call("set_alert", { email_enabled: s.email_enabled, sms_enabled: s.sms_enabled }),
    onSuccess: invalidate,
    onError: (e: Error) => toast.error(e.message),
  });

  const sendTestLead = useMutation({
    mutationFn: async (provider: GrowthProvider) => {
      const { data, error } = await supabase.functions.invoke("growth-test-lead", { body: { provider } });
      if (error) await throwEdgeError(error);
      return data;
    },
    onSuccess: () => toast.success("Test lead sent — look on the board"),
    onError: (e: Error) => toast.error(e.message),
  });

  const byProvider = useCallback(
    (p: GrowthProvider) => sources.data?.find((s) => s.provider === p) ?? null,
    [sources.data],
  );

  return {
    loading: sources.isLoading,
    meta: byProvider("meta"),
    google: byProvider("google"),
    alerts: alerts.data ?? { email_enabled: true, sms_enabled: false },
    connectMeta, connectGoogle, rotateGoogle, disconnect, setDemo, setAlert, sendTestLead,
  };
}

/** Open the Facebook OAuth dialog in a popup and resolve with the returned code. */
function openOAuthPopup(url: string, provider: string): Promise<string | null> {
  return new Promise((resolve) => {
    const w = 600, h = 720;
    const left = window.screenX + (window.outerWidth - w) / 2;
    const top = window.screenY + (window.outerHeight - h) / 2;
    const popup = window.open(url, `growth-oauth-${provider}`, `width=${w},height=${h},left=${left},top=${top}`);
    if (!popup) { resolve(null); return; }
    const onMessage = (ev: MessageEvent) => {
      if (ev.origin !== window.location.origin) return;
      if (ev.data?.type === "growth-oauth" && ev.data?.provider === provider) {
        window.removeEventListener("message", onMessage);
        clearInterval(timer);
        resolve(ev.data.code ?? null);
      }
    };
    window.addEventListener("message", onMessage);
    const timer = setInterval(() => {
      if (popup.closed) { clearInterval(timer); window.removeEventListener("message", onMessage); resolve(null); }
    }, 500);
  });
}
