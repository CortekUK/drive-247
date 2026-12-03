// review-requests-run — feat-014 (Bryan's document, item 12): ask renters for a Google review.
//
// Called every 15 minutes by the pg_cron job `review-requests-run` with the service role key
// (migration 20261201150000). Nobody else may call it.
//
// For each rental returned (status Closed) whose end date is in the last 3 days, at a company that has
// added its Google review link and left review requests on: one "How was your trip?" email to the
// renter, and a text when the company can send texts and the renter has a phone. Each rental is
// claimed in rental_review_requests BEFORE anything is sent, so two runs can never ask twice. Only real
// renters (test addresses are skipped), nothing pre-written: the link opens the company's own review page.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";
import { errorResponse, handleCors, jsonResponse } from "../_shared/cors.ts";
import { emailBodyToPlainText, escapeEmailHtml, renderNotificationEmailHtml } from "../_shared/notification-email-layout-v2.ts";
import { getTenantTwilioCredentials, normalizePhoneNumber, sendTenantSMS } from "../_shared/twilio-sms-client.ts";
import { isTestAddress } from "../_shared/verification/send.ts";
import { reviewMessage } from "../_shared/review-request.ts";

const WINDOW_DAYS = 3;
const MAX_PER_RUN = 50;
const LOG = "[review-requests-run]";

/** The role in a JWT the gateway has already verified (verify_jwt is on for this function). */
function jwtRole(token: string): string | null {
  try {
    const part = token.split(".")[1];
    return JSON.parse(atob(part.replace(/-/g, "+").replace(/_/g, "/"))).role ?? null;
  } catch {
    return null;
  }
}

Deno.serve(async (req) => {
  const cors = handleCors(req);
  if (cors) return cors;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const bearer = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (bearer !== serviceKey && jwtRole(bearer) !== "service_role") return errorResponse("Forbidden", 403);
  const db = createClient(Deno.env.get("SUPABASE_URL")!, serviceKey, { auth: { persistSession: false } });

  const since = new Date(Date.now() - WINDOW_DAYS * 86_400_000).toISOString().slice(0, 10);
  const today = new Date().toISOString().slice(0, 10);
  const { data: tenants } = await db.from("tenants")
    .select("id, slug, company_name, logo_url, primary_color, accent_color, contact_email, contact_phone, phone, google_review_url, integration_twilio_sms")
    .not("google_review_url", "is", null).eq("review_requests_enabled", true);
  const byId = new Map((tenants ?? []).filter((t) => /^https:\/\//i.test(t.google_review_url ?? "")).map((t) => [t.id, t]));
  if (byId.size === 0) return jsonResponse({ ok: true, considered: 0, sent: 0 });

  const { data: rentals } = await db.from("rentals")
    .select("id, tenant_id, customer_id, end_date, customers(name, email, phone)")
    .in("tenant_id", [...byId.keys()]).eq("status", "Closed").gte("end_date", since).lte("end_date", today)
    .order("end_date", { ascending: false }).limit(500);
  const { data: done } = await db.from("rental_review_requests").select("rental_id").in("rental_id", (rentals ?? []).map((r) => r.id));
  const asked = new Set((done ?? []).map((d) => d.rental_id));
  const todo = (rentals ?? []).filter((r) => !asked.has(r.id)).slice(0, MAX_PER_RUN);

  let sent = 0;
  for (const r of todo) {
    const t = byId.get(r.tenant_id)!;
    const c = (r as any).customers as { name: string | null; email: string | null; phone: string | null } | null;
    // Claim first: the primary key stops a second run, and a crash after this never repeats a send.
    const { error: claimErr } = await db.from("rental_review_requests").insert({ rental_id: r.id, tenant_id: r.tenant_id, customer_id: r.customer_id });
    if (claimErr) continue;
    const msg = reviewMessage({ company: t.company_name || "us", firstName: c?.name ?? null, reviewUrl: t.google_review_url! });
    let emailSent = false, smsSent = false;
    const errors: string[] = [];
    try {
      const to = c?.email?.trim();
      if (to && !isTestAddress(to) && Deno.env.get("RESEND_API_KEY")) {
        const text = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
        const html = renderNotificationEmailHtml({
          bodyHtml: msg.emailHtml(escapeEmailHtml),
          brand: { companyName: t.company_name || "Drive 247", logoUrl: text(t.logo_url), primaryColor: text(t.primary_color), accentColor: text(t.accent_color), contactEmail: text(t.contact_email), contactPhone: text(t.contact_phone) ?? text(t.phone) },
          preheader: msg.preheader,
        });
        const res = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: { Authorization: `Bearer ${Deno.env.get("RESEND_API_KEY")}`, "Content-Type": "application/json" },
          body: JSON.stringify({ from: `${t.company_name || "Drive 247"} <${t.slug}@drive-247.com>`, to: [to], subject: msg.subject, html, text: emailBodyToPlainText(msg.emailHtml(escapeEmailHtml)) }),
        });
        emailSent = res.ok;
        if (!res.ok) errors.push(`email ${res.status}`);
      }
      if (t.integration_twilio_sms && c?.phone?.trim()) {
        const creds = await getTenantTwilioCredentials(db, t.id);
        if (creds.isConfigured) {
          const s = await sendTenantSMS(creds, normalizePhoneNumber(c.phone), msg.sms);
          smsSent = !!s.success;
          if (!s.success) errors.push(`sms ${s.error ?? "failed"}`);
        }
      }
    } catch (e) {
      errors.push(String(e).slice(0, 200));
      console.error(LOG, "send threw", r.id, e);
    }
    await db.from("rental_review_requests").update({ email_sent: emailSent, sms_sent: smsSent, error: errors.join("; ") || null }).eq("rental_id", r.id);
    if (emailSent || smsSent) sent++;
  }
  return jsonResponse({ ok: true, considered: todo.length, sent });
});
