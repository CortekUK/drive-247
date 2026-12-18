import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { readSiteLabel } from "@/lib/v2-link";

/**
 * feat-024 privacy (docs/application/feat-024-customers/privacy-plan.md).
 *
 * The public booking site used to read and write customers, rentals, invoices and the ledger
 * straight from the visitor's browser, which needed those tables open to anyone holding the
 * public key. That work now happens here, on the booking site's own server, with the server key.
 *
 * Two rules every route built on this file keeps:
 *   1. The company is decided by the site address the request came to, never by anything the
 *      browser sends. A tenant id in the body is only checked against it.
 *   2. A route does one named job and returns only what the page needs. No route passes a
 *      table name, a filter or a column list through from the browser.
 */

let cached: SupabaseClient<Database> | null = null;

// Imported only by app/api routes (server code). Never import this from a client component.

/** The server's own database client. Bypasses row security, so it never leaves the server. */
export function serverDb(): SupabaseClient<Database> {
  if (cached) return cached;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  // No fallback to the public key: a route that silently ran as a visitor would fail in
  // confusing ways once the tables are closed (feat-024, the esign routes did exactly this).
  if (!url || !key) throw new Error("SUPABASE_SERVICE_ROLE_KEY is not set on the booking site");
  cached = createClient<Database>(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  return cached;
}

const RESERVED = new Set(["www", "admin", "portal", "api", "app", "bonzah"]);

/** Same reading of the address as src/middleware.ts (extractSubdomain). */
function slugFromHost(hostname: string): string | null {
  const host = hostname.split(":")[0].toLowerCase();
  const parts = host.split(".");
  if (parts.length >= 2 && parts[parts.length - 1] === "localhost") {
    return parts[0] === "localhost" ? null : parts[0];
  }
  if (parts.length >= 3 && !RESERVED.has(parts[0])) return parts[0];
  return null;
}

const PLATFORM_DOMAINS = ["drive-247.com", "localhost", "vercel.app"];

/** Same list as src/middleware.ts (isPlatformDomain). */
function isPlatformHost(hostname: string): boolean {
  const host = hostname.split(":")[0].toLowerCase();
  return PLATFORM_DOMAINS.some((d) => host === d || host.endsWith("." + d));
}

export interface RequestTenant {
  id: string;
  slug: string;
}

/**
 * The company this request belongs to, from its address: a subdomain, else a company's own
 * booking domain, else (plain localhost only) NEXT_PUBLIC_DEFAULT_TENANT_SLUG.
 */
export async function tenantFromRequest(req: Request): Promise<RequestTenant | null> {
  const hostname = req.headers.get("host") ?? "";
  const db = serverDb();

  // v2-ghulam.… is ghulam's own site, on its v2 link.
  let slug = readSiteLabel(slugFromHost(hostname)).slug;
  if (!slug && hostname.split(":")[0] === "localhost") {
    slug = process.env.NEXT_PUBLIC_DEFAULT_TENANT_SLUG ?? null;
  }

  if (slug) {
    const { data } = await db.from("tenants").select("id, slug").eq("slug", slug).maybeSingle();
    return data ? { id: data.id, slug: data.slug } : null;
  }

  if (!isPlatformHost(hostname)) {
    const host = hostname.split(":")[0].toLowerCase().replace(/^www\./, "");
    const { data } = await db
      .from("tenants")
      .select("id, slug")
      .eq("custom_booking_domain", host)
      .eq("status", "active")
      .maybeSingle();
    return data ? { id: data.id, slug: data.slug } : null;
  }
  return null;
}

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });
}
