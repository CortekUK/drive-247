// site-visit — the landing page's own visitor counter (Ads tab, 23 Dec 2026).
//
// drive-247.com sends one beacon per page load (apps/web/src/lib/site-visit.ts),
// only on the live site and only where the privacy gate allows analytics (a
// UK/EU visitor who has not accepted cookies sends nothing):
//
//   POST (text/plain JSON) { v, p, r, s?, m?, g?, f? }
//     v  the visitor's random id, kept in the browser (no IP, no name)
//     p  the page path
//     r  the referrer
//     s  utm_source, m  utm_medium
//     g  1 when the link carried a Google Ads click id (gclid, gbraid, wbraid)
//     f  1 when it carried a Meta click id (fbclid)
//
// The first view of the day says where the visitor came from: google_ads,
// meta_ads, search, referral or direct. Counting only happens while the
// Landing page connection is on (Ads tab → Landing page → Connect).
//
// No login: verify_jwt = false (config.toml). It always answers 204, so a
// visitor's page never waits on it or learns anything from it.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const done = () => new Response(null, { status: 204, headers: CORS });

const BOT = /bot|crawl|spider|slurp|headless|lighthouse|preview|facebookexternalhit|bingpreview|curl|wget|python|axios|node-fetch|vercel|uptime|monitor/i;
const SEARCH = /(^|\.)(google|bing|duckduckgo|yahoo|baidu|yandex|ecosia|brave|search)\./i;
const META = /(^|\.)(facebook|fb|instagram|messenger|threads)\.(com|me|net)$|^l\.facebook\.com$|^lm\.facebook\.com$/i;

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

// Whether counting is on, read at most once a minute per instance.
let onCache: { on: boolean; at: number } | null = null;
async function trackingOn(): Promise<boolean> {
  if (onCache && Date.now() - onCache.at < 60_000) return onCache.on;
  const { data } = await db.from("ad_connections").select("status").eq("provider", "landing").maybeSingle();
  onCache = { on: !!data, at: Date.now() };
  return onCache.on;
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return "";
  }
}

/** Where this visit came from. */
export function sourceOf(b: { r?: string; s?: string; m?: string; g?: unknown; f?: unknown }): string {
  const s = String(b.s ?? "").toLowerCase();
  const m = String(b.m ?? "").toLowerCase();
  const paid = /cpc|ppc|paid|ads?$|display|social_paid|paidsocial/.test(m);
  if (b.g || (s === "google" && paid) || s === "google_ads" || s === "adwords") return "google_ads";
  if (b.f || ["facebook", "fb", "instagram", "ig", "meta"].includes(s)) return "meta_ads";
  const host = hostOf(String(b.r ?? ""));
  if (!host || /(^|\.)drive-247\.com$/.test(host)) return "direct";
  if (META.test(host)) return "meta_ads";
  if (SEARCH.test(host)) return "search";
  return "referral";
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return done();
  try {
    if (BOT.test(req.headers.get("user-agent") ?? "")) return done();
    const raw = await req.text();
    if (raw.length > 4000) return done();
    const b = JSON.parse(raw || "{}");
    const visitor = String(b.v ?? "");
    if (!/^[a-zA-Z0-9-]{8,64}$/.test(visitor)) return done();
    if (!(await trackingOn())) return done();

    const ref = String(b.r ?? "");
    const refHost = hostOf(ref);
    const { error } = await db.rpc("site_visit_record", {
      p_visitor: visitor,
      p_source: sourceOf(b),
      p_path: String(b.p ?? "/").slice(0, 300),
      // The referrer's site only: a full address can carry someone's search.
      p_referrer: refHost && !/(^|\.)drive-247\.com$/.test(refHost) ? refHost : null,
    });
    if (error) console.error("[site-visit] record failed:", error.message);
  } catch (e) {
    console.error("[site-visit]", (e as Error).message);
  }
  return done();
});
