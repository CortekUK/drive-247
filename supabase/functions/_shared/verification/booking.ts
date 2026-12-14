// feat-003: the Didit check started by the renter from the booking site's documents page
// (/booking/documents/<token>, after payment). Every company on the v2 portal.
// The documents link's token is the credential; the company and customer come from its rental.

import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";
import { deriveBookingOrigin } from "../booking-origin.ts";
import { isConfigured } from "./didit.ts";
import { newToken, renterUrl } from "./link.ts";
import { isVerificationEnabled } from "./permissions.ts";
import { verificationStanding } from "./standing.ts";
import { addEvent, OPEN, setCustomerStatus } from "./store.ts";

type Sb = SupabaseClient;
const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_PER_HOUR = 10;

/**
 * The booking site the renter is on. Only this company's own hosts are accepted
 * (<slug>.drive-247.com, <slug>.staging.…, <slug>.rayN.…, or its custom booking domain); anything else
 * falls back to the shared rule. The result goes into a link with a bearer token in it.
 */
export function bookingOriginFromSite(slug: string, customDomain: string | null, req: Request): string {
  try {
    const url = new URL(req.headers.get("origin") ?? "");
    const host = url.hostname.toLowerCase();
    const s = slug.toLowerCase().replace(/[^a-z0-9-]/g, "");
    const ours = new RegExp(`^${s}\\.((?:staging|ray\\d{1,2})\\.)?drive-247\\.com$`).test(host);
    const custom = !!customDomain && host === customDomain.toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
    if (url.protocol === "https:" && (ours || custom)) return `https://${host}`;
  } catch {
    // not a URL
  }
  return deriveBookingOrigin(slug, req);
}

/**
 * What the documents page needs to know (spec 06, booking site; spec 13). `standing` is the shared rule:
 * "verified" (licence valid today) skips the check; an expired or unknown expiry asks for it again.
 */
export async function bookingVerificationState(
  sb: Sb, tenant: { slug?: string | null; portal_experience?: string | null } | null, customerId: string | null,
) {
  if (!isVerificationEnabled(tenant?.slug, tenant?.portal_experience) || !isConfigured() || !customerId) return { enabled: false as const, status: null, standing: null, reason: null };
  const { data } = await sb.from("customers").select("verification_status, licence_expiry_date").eq("id", customerId).maybeSingle();
  const status = (data?.verification_status as string | null) ?? "not_verified";
  const answer = verificationStanding(status, data?.licence_expiry_date as string | null);
  return { enabled: true as const, status, standing: answer.standing, reason: answer.reason };
}

/**
 * The documents page's identity words, from the shared rule (spec 13.4 to 13.6): done when verified with a
 * valid licence or waiting on staff; "try again" when it failed; still to do when the licence ran out.
 */
export function identityStatusFromV2(standing: string | null): "submitted" | "rejected" | "pending" | null {
  if (standing === "verified" || standing === "under_review") return "submitted";
  if (standing === "failed") return "rejected";
  if (standing === "in_progress") return "pending";
  return null;
}

/**
 * Start (or reuse) the renter's standard check from the booking site and return the /id/<token> link.
 * No premium checks: those are a staff decision. A check already running is reused, not replaced.
 */
export async function startFromBooking(sb: Sb, a: {
  tenantId: string; tenantSlug: string; portalExperience: string | null; customDomain: string | null; customerId: string; req: Request;
}): Promise<{ ok: true; link: string; reused: boolean } | { ok: false; status: number; error: string }> {
  if (!isVerificationEnabled(a.tenantSlug, a.portalExperience) || !isConfigured()) return { ok: false, status: 403, error: "not_enabled" };

  const { data: open } = await sb.from("verification_sessions").select("id, token, booking_origin, expires_at, status")
    .eq("customer_id", a.customerId).in("status", OPEN).maybeSingle();
  if (open && new Date(open.expires_at).getTime() > Date.now()) {
    return { ok: true, link: renterUrl(open.booking_origin, open.token), reused: true };
  }

  const { count, error: countError } = await sb.from("verification_sessions").select("id", { count: "exact", head: true })
    .eq("customer_id", a.customerId).gte("created_at", new Date(Date.now() - 3_600_000).toISOString());
  if (countError || count === null) return { ok: false, status: 503, error: "try_again" };
  if (count >= MAX_PER_HOUR) return { ok: false, status: 429, error: "too_many" };

  if (open) await sb.from("verification_sessions").update({ status: "expired" }).eq("id", open.id); // past its 24 hours

  const { data: std } = await sb.from("verification_services").select("provider_cost_cents, margin_cents").eq("key", "standard").single();
  const { data: session, error } = await sb.from("verification_sessions").insert({
    tenant_id: a.tenantId, customer_id: a.customerId, started_by: null, status: "link_sent", token: newToken(),
    expires_at: new Date(Date.now() + DAY_MS).toISOString(), sent_via: "copy", sent_to: null,
    booking_origin: bookingOriginFromSite(a.tenantSlug, a.customDomain, a.req),
  }).select("*").single();
  if (error || !session) return { ok: false, status: 503, error: "try_again" };
  await sb.from("verification_session_checks").insert({
    session_id: session.id, tenant_id: a.tenantId, service_key: "standard",
    provider_cost_cents: std?.provider_cost_cents ?? 33, margin_cents: std?.margin_cents ?? 0,
  });
  await addEvent(sb, session, "session_created", { services: ["standard"], source: "booking_site" });
  await setCustomerStatus(sb, a.customerId, session.id, "link_sent");
  return { ok: true, link: renterUrl(session.booking_origin, session.token), reused: false };
}
