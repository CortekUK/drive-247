/**
 * Growth > Leads > Sources (feat-035 Part 2).
 *
 * Reads the tenant's growth_sources + alert settings and drives the connect
 * edge function (growth-sources). Meta uses a Facebook Login popup; Google shows
 * a URL + key to paste into a lead form. Only a head admin or admin may act.
 */
"use client";

import { useCallback, useEffect, useState } from "react";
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

export interface GrowthMetaPage {
  id: string;
  name: string;
}

export interface GrowthGoogleAccount {
  id: string;
  name: string;
}

export function useGrowthSources() {
  const { tenant } = useTenant();
  const qc = useQueryClient();
  // After the Facebook popup returns, these are the Pages the account manages.
  // The operator ticks which belong to THIS tenant before anything is subscribed.
  const [pendingMetaPages, setPendingMetaPages] = useState<GrowthMetaPage[] | null>(null);
  // After the Google popup returns, the Ads accounts the login can reach. The
  // operator ticks which belong to THIS tenant before any are polled.
  const [pendingGoogleAccounts, setPendingGoogleAccounts] = useState<GrowthGoogleAccount[] | null>(null);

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
      // One fixed callback per environment (not per tenant), so Meta only ever
      // needs a single whitelisted redirect URI. The tenant's own origin and a
      // CSRF nonce ride along in `state`; the callback forwards the code home.
      const redirectUri = brokerCallback("meta");
      const nonce = crypto.randomUUID();
      const state = encodeOAuthState({ o: window.location.origin, n: nonce });
      const { url } = await call<{ url: string }>("meta_oauth_url", { redirect_uri: redirectUri, state });
      const code = await openOAuthPopup(url, "meta", nonce);
      if (!code) throw new Error("Facebook sign-in was cancelled");
      return call<{ pages: GrowthMetaPage[] }>("meta_connect", { code, redirect_uri: redirectUri });
    },
    // Don't connect anything yet — show the Pages so the operator picks the one
    // that belongs to this tenant (an account can manage many Pages).
    onSuccess: (r) => { setPendingMetaPages(r.pages); },
    onError: (e: Error) => toast.error(e.message),
  });

  const attachMeta = useMutation({
    mutationFn: (pageIds: string[]) => call<{ pages: GrowthMetaPage[] }>("meta_attach", { page_ids: pageIds }),
    onSuccess: (r) => {
      setPendingMetaPages(null);
      invalidate();
      toast.success(`Connected ${r.pages.length} Page${r.pages.length === 1 ? "" : "s"}`);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  // One-click: Google sign-in popup → pick the Ads account(s) → the poller pulls
  // leads onto the board (like Facebook). Nothing is polled until attachGoogle.
  const connectGoogle = useMutation({
    mutationFn: async () => {
      const redirectUri = brokerCallback("google");
      const nonce = crypto.randomUUID();
      const state = encodeOAuthState({ o: window.location.origin, n: nonce });
      const { url } = await call<{ url: string }>("google_oauth_url", { redirect_uri: redirectUri, state });
      const code = await openOAuthPopup(url, "google", nonce);
      if (!code) throw new Error("Google sign-in was cancelled");
      return call<{ accounts: GrowthGoogleAccount[] }>("google_oauth_connect", { code, redirect_uri: redirectUri });
    },
    onSuccess: (r) => { setPendingGoogleAccounts(r.accounts); },
    onError: (e: Error) => toast.error(e.message),
  });

  const attachGoogle = useMutation({
    mutationFn: (customerIds: string[]) => call<{ accounts: GrowthGoogleAccount[] }>("google_attach", { customer_ids: customerIds }),
    onSuccess: (r) => {
      setPendingGoogleAccounts(null);
      invalidate();
      toast.success(`Connected ${r.accounts.length} account${r.accounts.length === 1 ? "" : "s"}`);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  // Fallback: the paste-a-webhook path (mints a URL + key), for anyone who
  // prefers it or before the Google sign-in app is set up.
  const connectGoogleWebhook = useMutation({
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
    connectMeta, connectGoogle, connectGoogleWebhook, rotateGoogle, disconnect, setDemo, setAlert, sendTestLead,
    attachMeta, attachGoogle,
    pendingMetaPages,
    cancelMetaPicker: () => setPendingMetaPages(null),
    pendingGoogleAccounts,
    cancelGooglePicker: () => setPendingGoogleAccounts(null),
  };
}

/** The tenant whose portal host is the shared OAuth broker for the environment. */
const OAUTH_BROKER_SLUG = "northwind";

/**
 * The single redirect URI Meta sees, the same for every tenant in an
 * environment. From `acme.portal.ray1.drive-247.com` this yields
 * `https://northwind.portal.ray1.drive-247.com/growth/oauth/meta`; only that one
 * URI needs whitelisting in the Meta app, no matter how many customers connect.
 */
function brokerCallback(provider: string): string {
  const { origin, host } = window.location;
  const marker = ".portal.";
  const i = host.indexOf(marker);
  if (i > 0) {
    const envRoot = host.slice(i + marker.length); // e.g. ray1.drive-247.com
    return `https://${OAUTH_BROKER_SLUG}.portal.${envRoot}/growth/oauth/${provider}`;
  }
  return `${origin}/growth/oauth/${provider}`; // localhost / non-standard host
}

/** URL-safe base64 of the OAuth state (tenant origin + CSRF nonce). */
function encodeOAuthState(obj: { o: string; n: string }): string {
  return btoa(JSON.stringify(obj)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function decodeOAuthState(s: string): { o?: string; n?: string } {
  try {
    const b = s.replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(atob(b));
  } catch {
    return {};
  }
}

/** Open the Facebook OAuth dialog in a popup and resolve with the returned code. */
function openOAuthPopup(url: string, provider: string, nonce: string): Promise<string | null> {
  return new Promise((resolve) => {
    const w = 600, h = 720;
    const left = window.screenX + (window.outerWidth - w) / 2;
    const top = window.screenY + (window.outerHeight - h) / 2;
    const popup = window.open(url, `growth-oauth-${provider}`, `width=${w},height=${h},left=${left},top=${top}`);
    if (!popup) { resolve(null); return; }
    const onMessage = (ev: MessageEvent) => {
      if (ev.origin !== window.location.origin) return;
      if (ev.data?.type === "growth-oauth" && ev.data?.provider === provider) {
        // The code only counts if it carries back our own nonce (CSRF guard).
        const st = decodeOAuthState(ev.data?.state ?? "");
        if (st.n !== nonce || st.o !== window.location.origin) return;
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
