"use server";

import { headers } from "next/headers";
import { createClient } from "@supabase/supabase-js";

import { resolveTenant } from "@nw/lib/cms/server";
import { CMS_EDIT_HEADER } from "@nw/lib/constants";

/**
 * Records one page a visitor opened, for the Website dashboard in the portal.
 * A server action rather than an API route: it posts to the page's own
 * address, so the middleware has already worked out the tenant. Written with
 * the service role because the table has no insert policy for the public key.
 */

const SOURCES = new Set(["google", "maps", "facebook", "instagram", "other_search", "direct", "other"]);
const ROBOT = /bot|crawl|spider|slurp|preview|headless|lighthouse|pingdom|monitor/i;
const ID = /^[a-z0-9-]{8,64}$/i;

function deviceOf(ua: string): "phone" | "tablet" | "desktop" {
  if (/iPad|Tablet|PlayBook|Silk/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua))) return "tablet";
  if (/Mobi|iPhone|Android/i.test(ua)) return "phone";
  return "desktop";
}

export async function trackVisit(input: {
  path: string;
  visitorId: string;
  sessionId: string;
  source: string;
  signedIn: boolean;
}): Promise<void> {
  const h = await headers();
  if (h.get(CMS_EDIT_HEADER) === "1") return;
  const ua = h.get("user-agent") ?? "";
  if (!ua || ROBOT.test(ua)) return;

  const path = typeof input.path === "string" ? input.path.slice(0, 200) : "";
  if (!path.startsWith("/") || !ID.test(input.visitorId) || !ID.test(input.sessionId)) return;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const tenant = await resolveTenant();
  if (!url || !key || !tenant) return;

  const db = createClient(url, key, { auth: { persistSession: false } });
  await db.from("site_page_views").insert({
    tenant_id: tenant.id,
    visitor_id: input.visitorId,
    session_id: input.sessionId,
    path,
    source: SOURCES.has(input.source) ? input.source : "other",
    device: deviceOf(ua),
    signed_in: input.signedIn === true,
  });
}
