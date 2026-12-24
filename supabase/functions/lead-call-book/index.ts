// =============================================================================
// lead-call-book — a lead books a call on Brian's calendar from the public page
// drive-247.com/book-a-call (Leads, Ghulam 21 Dec 2026).
//
// Leads have no portal, so the portal's own booking (book_onboarding_call) is
// not open to them. This books through book_lead_call(), which uses the same
// free-time rules and the same lock, and whose bookings the portal's check now
// counts as taken, so the two can never overlap.
//
//   POST { leadId?, startsAt, name, email, phone?, notes?, timezone? }
//     → { success, booking: { starts_at, ends_at, moved, host_name, meeting_url } }
//
// Then: a confirmation email to the lead, an email to Brian (the calendar's
// host_email) and to the lead alert list, each written to the lead log.
// No session (a lead has no account): verify_jwt = false, per-IP throttle.
// =============================================================================

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";
import { handleCors, jsonResponse } from "../_shared/cors.ts";
import { checkThrottle, clientIp, recordAttempt } from "../_shared/signup-state.ts";
import { sendResendEmail } from "../_shared/resend-service.ts";
import { DRIVE247_SENDER, escapeHtml, renderDrive247PlainEmail } from "../_shared/drive247-email.ts";
import { adminUrl, firstName } from "../_shared/lead-outreach.ts";

const LOG = "[lead-call-book]";
const HOUR_MS = 60 * 60 * 1000;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function when(iso: string, tz: string): string {
  try {
    return new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      weekday: "long",
      month: "long",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
      timeZoneName: "short",
    }).format(new Date(iso));
  } catch {
    return new Date(iso).toUTCString();
  }
}

function validTz(tz: unknown): string | null {
  if (typeof tz !== "string" || tz.length > 64) return null;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return tz;
  } catch {
    return null;
  }
}

Deno.serve(async (req) => {
  const cors = handleCors(req);
  if (cors) return cors;
  if (req.method !== "POST") return jsonResponse({ error: "Use POST" }, 405);

  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ error: "Invalid JSON body" }, 400);
  }
  // Honeypot: a silent success, nothing booked.
  if (typeof body.companyWebsite === "string" && body.companyWebsite.trim()) return jsonResponse({ success: true });

  const ip = clientIp(req);
  const rules = ip ? [{ scope: "lead_call_book_ip", key: ip, limit: 10, windowMs: HOUR_MS }] : [];
  const allowed = await checkThrottle(supabase, rules);
  await recordAttempt(supabase, {
    scope: "lead_call_book",
    ip_address: ip,
    outcome: allowed ? "allowed" : "blocked",
    throttleRules: rules.map((r) => ({ scope: r.scope, key: r.key })),
  });
  if (!allowed) return jsonResponse({ error: "Too many tries. Please wait a little and try again." }, 429);

  const startsAt = typeof body.startsAt === "string" ? body.startsAt : "";
  if (!startsAt || Number.isNaN(Date.parse(startsAt))) return jsonResponse({ error: "Please pick a time" }, 400);
  const leadId = typeof body.leadId === "string" && UUID_RE.test(body.leadId) ? body.leadId : null;
  const tz = validTz(body.timezone);
  const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

  const { data: booking, error } = await supabase.rpc("book_lead_call", {
    p_lead: leadId,
    p_starts_at: new Date(startsAt).toISOString(),
    p_name: str(body.name, 120),
    p_email: str(body.email, 254).toLowerCase(),
    p_phone: str(body.phone, 40) || null,
    p_notes: str(body.notes, 1000) || null,
    p_timezone: tz,
  });
  if (error) {
    // The refusals are written for people (onboarding_call_message).
    const friendly = error.code === "P0001" || error.code === "22023";
    if (!friendly) console.error(`${LOG} book_lead_call failed`, error);
    return jsonResponse({ error: friendly ? error.message : "Could not book that time. Please try again." }, friendly ? 409 : 500);
  }

  const b = booking as Record<string, string | boolean | null>;
  const hostName = String(b.host_name ?? "Bryan");
  const hostFirst = hostName.split(/\s+/)[0];
  const name = str(body.name, 120);
  const email = str(body.email, 254).toLowerCase();
  const leadTz = tz ?? String(b.timezone ?? "America/New_York");
  const events: Array<Record<string, unknown>> = [];
  const log = (e: Record<string, unknown>) => {
    if (b.lead_id) events.push({ lead_id: b.lead_id, ...e });
  };

  // 1. The lead's confirmation.
  const meeting = typeof b.meeting_url === "string" && b.meeting_url ? b.meeting_url : null;
  const html = renderDrive247PlainEmail({
    preheader: `Your call with ${hostFirst} is booked for ${when(String(b.starts_at), leadTz)}.`,
    eyebrow: b.moved ? "Call moved" : "Call booked",
    title: `See you soon, ${escapeHtml(firstName(name))}`,
    intro: [
      `Your call with ${escapeHtml(hostName)} is booked for <strong>${escapeHtml(when(String(b.starts_at), leadTz))}</strong>.`,
      `${escapeHtml(hostFirst)} will walk you through setting up your Drive247 account, step by step. Bring any questions you have.`,
    ],
    ...(meeting ? { cta: { label: "Join the call", href: meeting } } : {}),
    note: "Need another time? Just reply to this email.",
  });
  const r1 = await sendResendEmail({
    to: email,
    subject: `${b.moved ? "Moved" : "Booked"}: your call with ${hostFirst} from Drive247`,
    html,
    ...DRIVE247_SENDER,
    source: "lead-call-book",
  }, supabase);
  log({
    kind: "call_booked", channel: "email", recipient: email,
    status: r1.success ? "sent" : "failed", http_status: r1.success ? 200 : null,
    summary: r1.success ? "Call confirmation emailed to the lead" : "Call confirmation email failed",
    detail: { error: r1.error ?? null },
  });

  // 2. Brian and the lead alert list.
  const { data: st } = await supabase.from("lead_outreach_settings").select("alert_emails").eq("id", true).maybeSingle();
  const team = new Set<string>(
    [b.host_email, ...((st?.alert_emails as string[] | null) ?? [])]
      .filter((e): e is string => typeof e === "string" && e.includes("@"))
      .map((e) => e.toLowerCase()),
  );
  const teamHtml = renderDrive247PlainEmail({
    preheader: `${name} booked a call for ${when(String(b.starts_at), String(b.timezone ?? leadTz))}.`,
    eyebrow: "Leads",
    title: `${escapeHtml(name)} ${b.moved ? "moved their" : "booked a"} call`,
    details: {
      rows: [
        { label: "When", value: escapeHtml(when(String(b.starts_at), String(b.timezone ?? leadTz))) },
        { label: "Name", value: escapeHtml(name) },
        { label: "Email", value: escapeHtml(email) },
        { label: "Phone", value: escapeHtml(str(body.phone, 40) || "—") },
        { label: "Notes", value: escapeHtml(str(body.notes, 1000) || "—") },
      ],
    },
    cta: { label: "Open the lead", href: `${adminUrl()}/admin/${b.lead_id ? `leads/${b.lead_id}` : "rentals?view=leads"}` },
  });
  for (const to of team) {
    const r = await sendResendEmail({
      to,
      subject: `Lead call ${b.moved ? "moved" : "booked"}: ${name}, ${when(String(b.starts_at), String(b.timezone ?? leadTz))}`,
      html: teamHtml,
      ...DRIVE247_SENDER,
      source: "lead-call-book",
    }, supabase);
    log({
      kind: "team_alert", channel: "email", recipient: to,
      status: r.success ? "sent" : "failed", http_status: r.success ? 200 : null,
      summary: r.success ? `Team told about the call: ${to}` : `Team alert failed: ${to}`,
      detail: { error: r.error ?? null },
    });
  }

  if (events.length) {
    const { error: logError } = await supabase.from("lead_events").insert(events);
    if (logError) console.error(`${LOG} lead log write failed`, logError);
  }

  return jsonResponse({
    success: true,
    booking: {
      starts_at: b.starts_at,
      ends_at: b.ends_at,
      moved: b.moved,
      host_name: hostName,
      meeting_url: meeting,
    },
  });
});
