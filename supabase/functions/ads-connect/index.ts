// ads-connect — the Ads tab's connections (Ghulam, 23 Dec 2026). Super admins only.
//
//   { action: "status" }
//       What is set up on the server, what is connected, and the last sync.
//   { action: "start", provider: "google" | "meta", redirectUri }
//       The sign-in address to send the browser to (OAuth, with a one-time state).
//   { action: "finish", state, code, redirectUri }
//       Back from Google or Meta: the code is swapped for a lasting token, which
//       is kept server side (ad_connection_secrets, never sent to a browser), and
//       the ad accounts it can read are listed. One account is picked by itself;
//       with several, the tab asks which (action "choose_account").
//   { action: "choose_account", provider, accountId }
//   { action: "sync", provider? }
//       Visitors per day for the last 185 days (90 days, and the 90 before them
//       for the growth figure) into ad_daily_stats. The tab asks for it when it
//       opens and the last sync is older than 30 minutes.
//   { action: "disconnect", provider: "google" | "meta" | "landing" }
//       Google's token is revoked at Google; the token and the numbers are
//       deleted. Landing page: counting stops (what was counted stays).
//   { action: "connect_landing" }
//       The landing page starts counting visitors (site-visit).
//
// "Visitors": Google Ads clicks, Meta link clicks (inline_link_clicks).
//
// Server settings (edge function env vars):
//   Google  GOOGLE_ADS_CLIENT_ID, GOOGLE_ADS_CLIENT_SECRET  (Google Cloud OAuth client,
//           redirect URI https://admin.drive-247.com/admin/ads)
//           GOOGLE_ADS_DEVELOPER_TOKEN                      (Google Ads → API Center)
//           GOOGLE_ADS_LOGIN_CUSTOMER_ID (optional: the manager account, digits only)
//           GOOGLE_ADS_CUSTOMER_ID (optional: preferred account when several)
//           GOOGLE_ADS_API_VERSION (optional, default v26)
//   Meta    the project's Meta app (META_LEADS_APP_ID/SECRET, else
//           META_WHATSAPP_APP_ID/SECRET), with https://admin.drive-247.com/admin/ads
//           as a Valid OAuth Redirect URI; permission ads_read.
//           META_ADS_GRAPH_VERSION (optional, default v26.0)
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { handleCors, jsonResponse, errorResponse } from "../_shared/cors.ts";
import { metaAppCredentials } from "../_shared/lead-intake.ts";

type Provider = "google" | "meta";
interface Account { id: string; name: string; currency?: string | null; loginCustomerId?: string | null }

const GOOGLE_VERSION = Deno.env.get("GOOGLE_ADS_API_VERSION") || "v26";
const META_GRAPH = `https://graph.facebook.com/${Deno.env.get("META_ADS_GRAPH_VERSION") || "v26.0"}`;
const GOOGLE_ADS = `https://googleads.googleapis.com/${GOOGLE_VERSION}`;
const SYNC_DAYS = 185;
const DAY_MS = 86_400_000;

// deno-lint-ignore no-explicit-any
type Db = any;

class AuthLost extends Error {}

function googleConfig() {
  const clientId = Deno.env.get("GOOGLE_ADS_CLIENT_ID") ?? "";
  const clientSecret = Deno.env.get("GOOGLE_ADS_CLIENT_SECRET") ?? "";
  const devToken = Deno.env.get("GOOGLE_ADS_DEVELOPER_TOKEN") ?? "";
  const loginCustomerId = (Deno.env.get("GOOGLE_ADS_LOGIN_CUSTOMER_ID") ?? "").replace(/\D/g, "");
  const preferred = (Deno.env.get("GOOGLE_ADS_CUSTOMER_ID") ?? "").replace(/\D/g, "");
  const missing = [
    !clientId && "GOOGLE_ADS_CLIENT_ID",
    !clientSecret && "GOOGLE_ADS_CLIENT_SECRET",
    !devToken && "GOOGLE_ADS_DEVELOPER_TOKEN",
  ].filter(Boolean) as string[];
  return { clientId, clientSecret, devToken, loginCustomerId, preferred, missing };
}

function metaConfig() {
  const { appId, appSecret } = metaAppCredentials();
  const missing = [!appId && "META_LEADS_APP_ID", !appSecret && "META_LEADS_APP_SECRET"].filter(Boolean) as string[];
  return { appId, appSecret, missing };
}

const ymd = (d: Date) => d.toISOString().slice(0, 10);
const randomState = () => Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => b.toString(16).padStart(2, "0")).join("");

/** Only our own admin sites may receive the code. */
function redirectAllowed(uri: string): boolean {
  try {
    const u = new URL(uri);
    if (u.pathname !== "/admin/ads" || u.search || u.hash) return false;
    if (u.protocol === "https:" && /(^|\.)drive-247\.com$/.test(u.hostname)) return true;
    return u.protocol === "http:" && (u.hostname === "localhost" || u.hostname === "127.0.0.1");
  } catch {
    return false;
  }
}

/* ── Google ──────────────────────────────────────────────────────────────── */

function googleError(body: any, status: number): string {
  const detail = body?.error?.details?.[0]?.errors?.[0];
  const msg = detail?.message || body?.error?.message || body?.error_description || body?.error || `HTTP ${status}`;
  return String(msg);
}

async function googleAccessToken(refreshToken: string): Promise<string> {
  const g = googleConfig();
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: g.clientId,
      client_secret: g.clientSecret,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.access_token) {
    if (body?.error === "invalid_grant") throw new AuthLost("Google access was removed or has expired. Reconnect.");
    throw new Error(`Google sign-in failed: ${googleError(body, res.status)}`);
  }
  return body.access_token as string;
}

async function googleSearch(accessToken: string, customerId: string, loginCustomerId: string | null, query: string) {
  const g = googleConfig();
  const rows: any[] = [];
  let pageToken: string | undefined;
  for (let page = 0; page < 20; page++) {
    const res = await fetch(`${GOOGLE_ADS}/customers/${customerId}/googleAds:search`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "developer-token": g.devToken,
        "Content-Type": "application/json",
        ...(loginCustomerId ? { "login-customer-id": loginCustomerId } : {}),
      },
      body: JSON.stringify(pageToken ? { query, pageToken } : { query }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (res.status === 401) throw new AuthLost("Google refused the saved access. Reconnect.");
      throw new Error(`Google Ads: ${googleError(body, res.status)}`);
    }
    rows.push(...(body.results ?? []));
    pageToken = body.nextPageToken;
    if (!pageToken) break;
  }
  return rows;
}

/** Every ad account the signed-in Google user can read, managers' clients included. */
async function googleAccounts(accessToken: string): Promise<Account[]> {
  const g = googleConfig();
  const res = await fetch(`${GOOGLE_ADS}/customers:listAccessibleCustomers`, {
    headers: { Authorization: `Bearer ${accessToken}`, "developer-token": g.devToken },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Google Ads: ${googleError(body, res.status)}`);
  const ids = ((body.resourceNames ?? []) as string[]).map((r) => r.split("/")[1]).slice(0, 25);

  const out = new Map<string, Account>();
  for (const id of ids) {
    try {
      const [row] = await googleSearch(
        accessToken, id, g.loginCustomerId || id,
        "SELECT customer.id, customer.descriptive_name, customer.manager, customer.currency_code FROM customer LIMIT 1",
      );
      const c = row?.customer;
      if (!c) continue;
      if (!c.manager) {
        out.set(String(c.id), { id: String(c.id), name: c.descriptiveName || `Account ${c.id}`, currency: c.currencyCode, loginCustomerId: g.loginCustomerId || null });
        continue;
      }
      // A manager account: its client accounts are where the ads run.
      const clients = await googleSearch(
        accessToken, id, id,
        "SELECT customer_client.id, customer_client.descriptive_name, customer_client.currency_code, customer_client.manager, customer_client.status FROM customer_client WHERE customer_client.manager = FALSE AND customer_client.status = 'ENABLED'",
      );
      for (const r of clients) {
        const cc = r.customerClient;
        if (cc?.id && !out.has(String(cc.id))) {
          out.set(String(cc.id), { id: String(cc.id), name: cc.descriptiveName || `Account ${cc.id}`, currency: cc.currencyCode, loginCustomerId: id });
        }
      }
    } catch (e) {
      // An account this user cannot query (cancelled, no access) is skipped.
      console.warn("[ads-connect] google account skipped", id, (e as Error).message);
    }
  }
  return [...out.values()];
}

async function googleDaily(refreshToken: string, account: Account, since: string, until: string) {
  const access = await googleAccessToken(refreshToken);
  const rows = await googleSearch(
    access, account.id, account.loginCustomerId || googleConfig().loginCustomerId || null,
    `SELECT segments.date, metrics.clicks, metrics.impressions, metrics.cost_micros FROM customer WHERE segments.date BETWEEN '${since}' AND '${until}'`,
  );
  return rows.map((r) => ({
    day: r.segments?.date as string,
    visitors: Number(r.metrics?.clicks ?? 0),
    impressions: Number(r.metrics?.impressions ?? 0),
    spend: Math.round(Number(r.metrics?.costMicros ?? 0) / 10_000) / 100,
  }));
}

/* ── Meta ────────────────────────────────────────────────────────────────── */

async function graph(path: string): Promise<any> {
  const res = await fetch(path.startsWith("http") ? path : `${META_GRAPH}${path}`);
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.error) {
    const err = body.error ?? {};
    if (err.code === 190 || err.type === "OAuthException" && /expired|session|validat/i.test(err.message ?? "")) {
      throw new AuthLost("Meta access has expired or was removed. Reconnect.");
    }
    throw new Error(`Meta: ${err.message ?? `HTTP ${res.status}`}`);
  }
  return body;
}

async function metaAccounts(token: string): Promise<Account[]> {
  const body = await graph(`/me/adaccounts?fields=name,account_id,account_status,currency&limit=100&access_token=${encodeURIComponent(token)}`);
  return ((body.data ?? []) as any[])
    // 1 active, 3 unsettled, 7 pending review, 9 in grace period: all still report.
    .filter((a) => [1, 3, 7, 9].includes(Number(a.account_status)))
    .map((a) => ({ id: String(a.account_id), name: a.name || `Ad account ${a.account_id}`, currency: a.currency ?? null }));
}

async function metaDaily(token: string, account: Account, since: string, until: string) {
  const out: { day: string; visitors: number; impressions: number; spend: number }[] = [];
  let next: string | null =
    `${META_GRAPH}/act_${account.id}/insights?fields=inline_link_clicks,clicks,impressions,spend&time_increment=1&limit=500` +
    `&time_range=${encodeURIComponent(JSON.stringify({ since, until }))}&access_token=${encodeURIComponent(token)}`;
  for (let page = 0; next && page < 20; page++) {
    const body = await graph(next);
    for (const r of body.data ?? []) {
      out.push({
        day: r.date_start,
        visitors: Number(r.inline_link_clicks ?? r.clicks ?? 0),
        impressions: Number(r.impressions ?? 0),
        spend: Number(r.spend ?? 0),
      });
    }
    next = body.paging?.next ?? null;
  }
  return out;
}

/* ── Sync ────────────────────────────────────────────────────────────────── */

async function syncProvider(db: Db, provider: Provider): Promise<{ ok: boolean; days?: number; error?: string }> {
  const { data: conn } = await db.from("ad_connections").select("*").eq("provider", provider).maybeSingle();
  if (!conn?.account_id) return { ok: false, error: "Not connected" };
  const { data: secret } = await db.from("ad_connection_secrets").select("*").eq("provider", provider).maybeSingle();
  const nowIso = new Date().toISOString();
  const fail = async (msg: string) => {
    await db.from("ad_connections").update({ status: "error", last_error: msg, updated_at: nowIso }).eq("provider", provider);
    return { ok: false, error: msg };
  };
  if (!secret?.token) return fail("The saved access is missing. Reconnect.");
  if (secret.expires_at && new Date(secret.expires_at).getTime() < Date.now()) return fail("Meta access has expired. Reconnect.");

  const account: Account = ((secret.accounts ?? []) as Account[]).find((a) => a.id === conn.account_id)
    ?? { id: conn.account_id, name: conn.account_name ?? conn.account_id };
  const until = ymd(new Date());
  const since = ymd(new Date(Date.now() - SYNC_DAYS * DAY_MS));
  try {
    const rows = provider === "google"
      ? await googleDaily(secret.token, account, since, until)
      : await metaDaily(secret.token, account, since, until);
    // Days with no ads come back empty: write 0 so an old figure never lingers.
    const byDay = new Map(rows.map((r) => [r.day, r]));
    const all = [];
    for (let t = new Date(`${since}T00:00:00Z`).getTime(); t <= new Date(`${until}T00:00:00Z`).getTime(); t += DAY_MS) {
      const day = ymd(new Date(t));
      const r = byDay.get(day);
      all.push({ provider, day, visitors: r?.visitors ?? 0, impressions: r?.impressions ?? 0, spend: r?.spend ?? 0, updated_at: nowIso });
    }
    const { error } = await db.from("ad_daily_stats").upsert(all, { onConflict: "provider,day" });
    if (error) throw new Error(error.message);
    await db.from("ad_connections")
      .update({ status: "connected", last_error: null, last_sync_at: nowIso, updated_at: nowIso })
      .eq("provider", provider);
    return { ok: true, days: rows.length };
  } catch (e) {
    return fail((e as Error).message);
  }
}

async function setAccount(db: Db, provider: Provider, account: Account, staffId: string) {
  const nowIso = new Date().toISOString();
  await db.from("ad_connections").upsert({
    provider,
    status: "connected",
    account_id: account.id,
    account_name: account.name,
    currency: account.currency ?? null,
    connected_by: staffId,
    last_error: null,
    updated_at: nowIso,
  }, { onConflict: "provider" });
  // A different account's numbers must not mix with this one's.
  await db.from("ad_daily_stats").delete().eq("provider", provider);
  return await syncProvider(db, provider);
}

/* ── Handler ─────────────────────────────────────────────────────────────── */

Deno.serve(async (req) => {
  const cors = handleCors(req);
  if (cors) return cors;

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return errorResponse("Missing authorization header", 401);
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: { user }, error: userError } = await db.auth.getUser(authHeader.replace("Bearer ", ""));
    if (userError || !user) return errorResponse("Unauthorized", 401);
    const { data: staff } = await db
      .from("app_users")
      .select("id, is_super_admin, is_active")
      .eq("auth_user_id", user.id)
      .eq("is_super_admin", true)
      .maybeSingle();
    if (!staff || staff.is_active === false) return errorResponse("Only Drive247 super admins can do this", 403);

    const body = await req.json().catch(() => ({}));
    const action = String(body?.action ?? "");
    const provider = body?.provider === "google" || body?.provider === "meta" ? (body.provider as Provider) : null;

    switch (action) {
      case "status": {
        const [{ data: conns }, { data: secrets }, { data: lastVisit }] = await Promise.all([
          db.from("ad_connections").select("*"),
          db.from("ad_connection_secrets").select("provider, expires_at, accounts"),
          db.from("site_visitor_days").select("last_at").order("last_at", { ascending: false }).limit(1).maybeSingle(),
        ]);
        const conn = (p: string) => (conns ?? []).find((c: any) => c.provider === p) ?? null;
        const sec = (p: string) => (secrets ?? []).find((s: any) => s.provider === p) ?? null;
        const g = googleConfig();
        const m = metaConfig();
        const pick = (p: Provider) => {
          const c = conn(p);
          const s = sec(p);
          return c && !c.account_id ? ((s?.accounts ?? []) as Account[]).map(({ id, name, currency }) => ({ id, name, currency })) : null;
        };
        return jsonResponse({
          google: { configured: g.missing.length === 0, missing: g.missing, connection: conn("google"), accounts: pick("google") },
          meta: { configured: m.missing.length === 0, missing: m.missing, connection: conn("meta"), accounts: pick("meta"), expiresAt: sec("meta")?.expires_at ?? null },
          landing: { configured: true, missing: [], connection: conn("landing"), lastVisitAt: lastVisit?.last_at ?? null },
        });
      }

      case "start": {
        if (!provider) return errorResponse("provider must be google or meta");
        const redirectUri = String(body?.redirectUri ?? "");
        if (!redirectAllowed(redirectUri)) return errorResponse("That return address is not allowed", 400);
        const state = randomState();
        await db.from("ad_oauth_states").delete().lt("expires_at", new Date().toISOString());
        await db.from("ad_oauth_states").insert({ state, provider, created_by: staff.id });
        if (provider === "google") {
          const g = googleConfig();
          if (g.missing.length) return errorResponse(`Google Ads is not set up on the server yet (missing ${g.missing.join(", ")}).`, 412);
          const url = "https://accounts.google.com/o/oauth2/v2/auth?" + new URLSearchParams({
            client_id: g.clientId,
            redirect_uri: redirectUri,
            response_type: "code",
            scope: "https://www.googleapis.com/auth/adwords",
            access_type: "offline",
            prompt: "consent",
            include_granted_scopes: "true",
            state,
          });
          return jsonResponse({ url });
        }
        const m = metaConfig();
        if (m.missing.length) return errorResponse("The Meta app is not set up on the server yet.", 412);
        const url = `https://www.facebook.com/${Deno.env.get("META_ADS_GRAPH_VERSION") || "v26.0"}/dialog/oauth?` + new URLSearchParams({
          client_id: m.appId,
          redirect_uri: redirectUri,
          state,
          scope: "ads_read",
          response_type: "code",
        });
        return jsonResponse({ url });
      }

      case "finish": {
        const state = String(body?.state ?? "");
        const code = String(body?.code ?? "");
        const redirectUri = String(body?.redirectUri ?? "");
        if (!state || !code || !redirectAllowed(redirectUri)) return errorResponse("The sign-in came back incomplete. Try Connect again.");
        const { data: st } = await db.from("ad_oauth_states").select("*").eq("state", state).maybeSingle();
        await db.from("ad_oauth_states").delete().eq("state", state);
        if (!st || new Date(st.expires_at).getTime() < Date.now()) {
          return errorResponse("That sign-in link has expired. Press Connect again.", 400);
        }
        const p = st.provider as Provider;
        let token = "";
        let expiresAt: string | null = null;
        let accounts: Account[] = [];

        if (p === "google") {
          const g = googleConfig();
          const res = await fetch("https://oauth2.googleapis.com/token", {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body: new URLSearchParams({ code, client_id: g.clientId, client_secret: g.clientSecret, redirect_uri: redirectUri, grant_type: "authorization_code" }),
          });
          const tok = await res.json().catch(() => ({}));
          if (!res.ok) return errorResponse(`Google refused the sign-in: ${googleError(tok, res.status)}`, 502);
          if (!tok.refresh_token) {
            return errorResponse("Google did not give lasting access. Remove Drive247 at myaccount.google.com/permissions, then press Connect again.", 502);
          }
          token = tok.refresh_token;
          accounts = await googleAccounts(tok.access_token);
        } else {
          const m = metaConfig();
          const short = await graph(`/oauth/access_token?client_id=${m.appId}&client_secret=${m.appSecret}&redirect_uri=${encodeURIComponent(redirectUri)}&code=${encodeURIComponent(code)}`);
          const long = await graph(`/oauth/access_token?grant_type=fb_exchange_token&client_id=${m.appId}&client_secret=${m.appSecret}&fb_exchange_token=${encodeURIComponent(short.access_token)}`);
          token = long.access_token;
          expiresAt = long.expires_in ? new Date(Date.now() + Number(long.expires_in) * 1000).toISOString() : null;
          accounts = await metaAccounts(token);
        }

        await db.from("ad_connection_secrets").upsert(
          { provider: p, token, expires_at: expiresAt, accounts, updated_at: new Date().toISOString() },
          { onConflict: "provider" },
        );
        if (accounts.length === 0) {
          await db.from("ad_connections").upsert({
            provider: p, status: "error", account_id: null, account_name: null, connected_by: staff.id,
            last_error: p === "google" ? "This Google login has no Google Ads account it can read." : "This Facebook login has no ad account it can read.",
            updated_at: new Date().toISOString(),
          }, { onConflict: "provider" });
          return jsonResponse({ provider: p, accounts: [], needsPick: false });
        }
        const preferred = p === "google" ? accounts.find((a) => a.id === googleConfig().preferred) : undefined;
        const only = preferred ?? (accounts.length === 1 ? accounts[0] : null);
        if (only) {
          const sync = await setAccount(db, p, only, staff.id);
          return jsonResponse({ provider: p, account: only, sync, needsPick: false });
        }
        await db.from("ad_connections").upsert({
          provider: p, status: "connected", account_id: null, account_name: null, connected_by: staff.id,
          last_error: null, updated_at: new Date().toISOString(),
        }, { onConflict: "provider" });
        return jsonResponse({ provider: p, accounts: accounts.map(({ id, name, currency }) => ({ id, name, currency })), needsPick: true });
      }

      case "choose_account": {
        if (!provider) return errorResponse("provider must be google or meta");
        const { data: secret } = await db.from("ad_connection_secrets").select("accounts").eq("provider", provider).maybeSingle();
        const account = ((secret?.accounts ?? []) as Account[]).find((a) => a.id === String(body?.accountId ?? ""));
        if (!account) return errorResponse("That account is not one this login can read. Reconnect.", 404);
        const sync = await setAccount(db, provider, account, staff.id);
        return jsonResponse({ account, sync });
      }

      case "sync": {
        const which: Provider[] = provider ? [provider] : ["google", "meta"];
        const out: Record<string, unknown> = {};
        for (const p of which) out[p] = await syncProvider(db, p);
        return jsonResponse(out);
      }

      case "connect_landing": {
        await db.from("ad_connections").upsert({
          provider: "landing", status: "connected", account_id: "drive-247.com", account_name: "drive-247.com",
          connected_by: staff.id, last_error: null, updated_at: new Date().toISOString(),
        }, { onConflict: "provider" });
        return jsonResponse({ ok: true });
      }

      case "disconnect": {
        const p = String(body?.provider ?? "");
        if (p === "landing") {
          await db.from("ad_connections").delete().eq("provider", "landing");
          return jsonResponse({ ok: true });
        }
        if (p !== "google" && p !== "meta") return errorResponse("provider must be google, meta or landing");
        const { data: secret } = await db.from("ad_connection_secrets").select("token").eq("provider", p).maybeSingle();
        if (p === "google" && secret?.token) {
          // Best effort: the token stops working at Google too.
          await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(secret.token)}`, { method: "POST" }).catch(() => null);
        }
        await db.from("ad_connection_secrets").delete().eq("provider", p);
        await db.from("ad_connections").delete().eq("provider", p);
        await db.from("ad_daily_stats").delete().eq("provider", p);
        return jsonResponse({ ok: true });
      }

      default:
        return errorResponse("Unknown action", 400);
    }
  } catch (e) {
    console.error("[ads-connect]", e);
    return errorResponse((e as Error)?.message ?? String(e), e instanceof AuthLost ? 502 : 500);
  }
});
