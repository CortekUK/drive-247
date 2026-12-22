// =============================================================================
// lead-dropoff-run — the drop-off email + SMS to leads, and the team alert
// (Leads, Ghulam 21 Dec 2026).
//
// A lead is someone who started the drive-247.com signup and has no portal yet.
// When a lead has done nothing for `delay_minutes` (admin → Leads → Messages),
// this sends, once per person:
//   1. the drop-off email (if we have their email), from support@
//   2. the drop-off SMS (if we have their phone), from the lead line
//   3. the team alert email to every address in `alert_emails`
//   4. an audit_logs row `lead_dropped_off`, which pushes to every super admin
//      phone (PWA) that turned that action on in Notifications
// Each one is written to lead_events with its outcome and HTTP status, which is
// the lead log in admin. Leads created before the feature went live are never
// messaged (lead_outreach_settings.starts_from).
//
// Calls:
//   {}                                pg_cron, every 10 minutes (x-platform-secret)
//   { action: "send_now", leadId, only? } a super admin, from the lead's row;
//                                     only "email" or "sms" sends that one alone
//                                     (the Email / SMS pills) and tells nobody
//   { action: "test", email?, phone?} a super admin: the email/SMS with sample
//                                     answers, to them; nothing is logged on a lead
//
// Auth: verify_jwt = false. x-platform-secret (pg_cron), the service role key,
// or a super-admin JWT, the same as card-reminder-run.
// =============================================================================

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";
import { handleCors, jsonResponse } from "../_shared/cors.ts";
import { sendResendEmail } from "../_shared/resend-service.ts";
import { DRIVE247_SENDER } from "../_shared/drive247-email.ts";
import { leadLineKey } from "../_shared/lead-line.ts";
import {
  type LeadLike,
  type LeadOutreachSettings,
  renderDropoffEmail,
  renderDropoffSms,
  renderTeamAlert,
  sendLeadLineSms,
  stepLabel,
} from "../_shared/lead-outreach.ts";

const LOG = "[lead-dropoff-run]";

Deno.serve(async (req) => {
  const cors = handleCors(req);
  if (cors) return cors;
  if (req.method !== "POST") return jsonResponse({ error: "Use POST" }, 405);

  const url = Deno.env.get("SUPABASE_URL")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const supabase = createClient(url, serviceKey, { auth: { persistSession: false } });

  const who = await authorized(req, supabase, serviceKey);
  if (!who) return jsonResponse({ error: "Not allowed" }, 401);

  let body: Record<string, unknown> = {};
  try {
    body = await req.json();
  } catch {
    body = {};
  }

  const { data: st, error: stError } = await supabase.from("lead_outreach_settings").select("*").eq("id", true).maybeSingle();
  if (stError || !st) return jsonResponse({ error: "No lead settings" }, 500);
  const { data: cal } = await supabase.from("onboarding_call_settings").select("host_name").eq("id", true).maybeSingle();
  const hostName = String(cal?.host_name ?? "Bryan").split(/\s+/)[0] || "Bryan";

  // ── test: to the admin, with sample answers ────────────────────────────────
  if (body.action === "test") {
    if (who.kind !== "admin") return jsonResponse({ error: "Only a super admin can send a test" }, 403);
    const sample: LeadLike = {
      id: "00000000-0000-4000-8000-000000000000",
      email: String(body.email ?? who.email ?? ""),
      full_name: "Alex Sample",
      phone: typeof body.phone === "string" ? body.phone : null,
      last_step: "business",
    };
    const out: Record<string, unknown> = {};
    if (sample.email) {
      const mail = renderDropoffEmail(st as LeadOutreachSettings, sample, hostName);
      const r = await sendResendEmail({
        to: sample.email,
        subject: `[Test] ${mail.subject}`,
        html: mail.html,
        text: mail.text,
        ...DRIVE247_SENDER,
        source: "lead-dropoff-run",
      }, supabase);
      out.email = { to: sample.email, status: r.success ? "sent" : "failed", httpStatus: r.success ? 200 : null, error: r.error ?? null };
    }
    if (sample.phone) {
      const r = await sendLeadLineSms(st.lead_line_number, sample.phone, renderDropoffSms(st as LeadOutreachSettings, sample, hostName), await leadLineKey(supabase));
      out.sms = { to: sample.phone, ...r };
    }
    return jsonResponse({ success: true, test: out });
  }

  // ── send_now: one lead, from admin ─────────────────────────────────────────
  if (body.action === "send_now") {
    if (who.kind !== "admin") return jsonResponse({ error: "Only a super admin can send" }, 403);
    const leadId = typeof body.leadId === "string" ? body.leadId : "";
    // The lead with name, email and phone filled from their login when the row has none.
    const { data: lead } = await supabase.from("signup_leads_contact").select("*").eq("id", leadId).maybeSingle();
    if (!lead) return jsonResponse({ error: "Unknown lead" }, 404);
    const { data: portal } = await supabase.rpc("signup_lead_has_portal", { p_auth_user: lead.auth_user_id, p_email: lead.email });
    if (portal === true) return jsonResponse({ error: "This person already has a portal: they are a customer now." }, 409);
    const only = body.only === "email" || body.only === "sms" ? body.only : undefined;
    if (only === "email" && !lead.email) return jsonResponse({ error: "This lead has no email" }, 400);
    if (only === "sms" && !lead.phone) return jsonResponse({ error: "This lead has no phone number" }, 400);
    const result = await handle(supabase, st as LeadOutreachSettings, hostName, lead, "admin", only);
    return jsonResponse({ success: true, result });
  }

  // ── the cron run ───────────────────────────────────────────────────────────
  if (!st.is_enabled) return jsonResponse({ success: true, handled: 0, reason: "off" });
  const { data: due, error: dueError } = await supabase.rpc("lead_dropoff_due", { p_limit: 25 });
  if (dueError) {
    console.error(`${LOG} lead_dropoff_due failed`, dueError);
    return jsonResponse({ error: dueError.message }, 500);
  }
  const ids = (due ?? []) as string[];
  const { data: leads, error: leadsError } = ids.length
    ? await supabase.from("signup_leads_contact").select("*").in("id", ids)
    : { data: [], error: null };
  if (leadsError) {
    console.error(`${LOG} signup_leads_contact failed`, leadsError);
    return jsonResponse({ error: leadsError.message }, 500);
  }
  const results = [];
  for (const lead of leads ?? []) {
    try {
      results.push(await handle(supabase, st as LeadOutreachSettings, hostName, lead, "auto"));
    } catch (e) {
      console.error(`${LOG} lead ${lead.id} failed`, e);
      results.push({ lead: lead.id, error: e instanceof Error ? e.message : String(e) });
    }
  }
  return jsonResponse({ success: true, handled: results.length, results });
});

// deno-lint-ignore no-explicit-any
async function handle(supabase: any, st: LeadOutreachSettings, hostName: string, lead: any, how: "auto" | "admin", only?: "email" | "sms") {
  // Claim first, so two runs never message the same person twice.
  const { data: claimed } = await supabase
    .from("signup_leads")
    .update({ dropoff_sent_at: new Date().toISOString() })
    .eq("id", lead.id)
    .is("dropoff_sent_at", null)
    .select("id");
  if (how === "auto" && (!claimed || claimed.length === 0)) return { lead: lead.id, skipped: "already_claimed" };

  const events: Array<Record<string, unknown>> = [];
  const log = (e: Record<string, unknown>) => events.push({ lead_id: lead.id, ...e });
  const note = how === "admin" ? " (sent by hand)" : "";

  // 1. Email.
  let emailOutcome = "No email on the lead";
  if (lead.email && only !== "sms") {
    const mail = renderDropoffEmail(st, lead, hostName);
    const r = await sendResendEmail({
      to: lead.email,
      subject: mail.subject,
      html: mail.html,
      text: mail.text,
      ...DRIVE247_SENDER,
      idempotencyKey: `lead-dropoff-email-${lead.id}${how === "admin" ? `-${Date.now()}` : ""}`,
      source: "lead-dropoff-run",
    }, supabase);
    emailOutcome = r.success ? "Sent" : `Failed: ${r.error ?? "unknown"}`;
    log({
      kind: "dropoff_email", channel: "email", recipient: lead.email,
      status: r.success ? "sent" : "failed", http_status: r.success ? 200 : null,
      summary: r.success ? `Drop-off email sent${note}` : `Drop-off email failed${note}`,
      detail: { subject: mail.subject, message_id: r.messageId ?? null, error: r.error ?? null },
    });
  }

  // 2. SMS.
  let smsOutcome = "No phone on the lead";
  if (only === "email") {
    smsOutcome = "Not sent this time";
  } else if (lead.phone && (st.sms_enabled || only === "sms")) {
    const text = renderDropoffSms(st, lead, hostName);
    const r = await sendLeadLineSms(st.lead_line_number, lead.phone, text, await leadLineKey(supabase));
    smsOutcome = r.status === "sent" ? "Sent" : `${r.status === "skipped" ? "Not sent" : "Failed"}: ${r.reason}`;
    log({
      kind: "dropoff_sms", channel: "sms", recipient: lead.phone,
      status: r.status, http_status: r.httpStatus,
      summary: r.status === "sent" ? `Drop-off SMS sent${note}` : r.status === "skipped" ? "Drop-off SMS not sent" : `Drop-off SMS failed${note}`,
      detail: { text, from: st.lead_line_number, reason: r.reason, message_id: r.messageId ?? null },
    });
  } else if (lead.phone) {
    smsOutcome = "Not sent: SMS is turned off";
    log({ kind: "dropoff_sms", channel: "sms", recipient: lead.phone, status: "skipped", summary: "Drop-off SMS not sent (turned off)" });
  }

  // 3. Team alert emails (not for a single message sent from a pill).
  const alert = renderTeamAlert(lead, { email: emailOutcome, sms: smsOutcome });
  for (const to of only ? [] : (st.alert_emails ?? []).filter((e) => typeof e === "string" && e.includes("@"))) {
    const r = await sendResendEmail({
      to,
      subject: alert.subject,
      html: alert.html,
      ...DRIVE247_SENDER,
      source: "lead-dropoff-run",
    }, supabase);
    log({
      kind: "team_alert", channel: "email", recipient: to,
      status: r.success ? "sent" : "failed", http_status: r.success ? 200 : null,
      summary: r.success ? `Team told: ${to}` : `Team alert failed: ${to}`,
      detail: { error: r.error ?? null, message_id: r.messageId ?? null },
    });
  }

  // 4. Push to super admins' phones (PWA), through the audit log trigger.
  const name = String(lead.full_name ?? "").trim() || lead.email || "Someone";
  const { error: auditError } = only ? { error: null } : await supabase.from("audit_logs").insert({
    action: "lead_dropped_off",
    entity_type: "signup_lead",
    entity_id: lead.id,
    is_super_admin_action: false,
    details: { reference: `${name} · stopped at ${stepLabel(lead.last_step)}`, lead_id: lead.id, email: lead.email },
  });
  if (!only) log({
    kind: "team_push", channel: "push",
    status: auditError ? "failed" : "ok",
    summary: auditError ? "Phone notification could not be queued" : "Phone notification sent to the team (those who turned it on)",
    detail: auditError ? { error: auditError.message } : null,
  });

  if (events.length) {
    const { error } = await supabase.from("lead_events").insert(events);
    if (error) console.error(`${LOG} could not write the lead log for ${lead.id}`, error);
  }
  if (how === "admin") {
    await supabase.from("signup_leads").update({ dropoff_sent_at: new Date().toISOString() }).eq("id", lead.id);
  }
  return { lead: lead.id, email: emailOutcome, sms: smsOutcome, alerts: only ? 0 : (st.alert_emails ?? []).length };
}

type Who = { kind: "system" } | { kind: "admin"; email: string | null };

// deno-lint-ignore no-explicit-any
async function authorized(req: Request, supabase: any, serviceKey: string): Promise<Who | null> {
  const secret = req.headers.get("x-platform-secret");
  if (secret) {
    const { data: ok, error } = await supabase.rpc("platform_verify_secret", { p_secret: secret });
    if (error) console.error(`${LOG} platform_verify_secret failed`, error);
    if (ok === true) return { kind: "system" };
  }
  const bearer = req.headers.get("Authorization")?.replace("Bearer ", "") ?? "";
  if (!bearer) return null;
  if (bearer === serviceKey) return { kind: "system" };
  // The service role key in its other format (legacy JWT vs sb_secret_): proved
  // by using it for something only the service role may do.
  try {
    const asBearer = createClient(Deno.env.get("SUPABASE_URL")!, bearer, { auth: { persistSession: false } });
    const { error } = await asBearer.auth.admin.listUsers({ page: 1, perPage: 1 });
    if (!error) return { kind: "system" };
  } catch {
    /* not a service key */
  }
  const { data: { user } } = await supabase.auth.getUser(bearer);
  if (!user) return null;
  const { data: appUser } = await supabase
    .from("app_users")
    .select("is_super_admin, is_active, email")
    .eq("auth_user_id", user.id)
    .maybeSingle();
  if (appUser?.is_super_admin === true && appUser?.is_active !== false) {
    return { kind: "admin", email: appUser.email ?? user.email ?? null };
  }
  return null;
}
