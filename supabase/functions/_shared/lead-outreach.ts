// =============================================================================
// Leads (Ghulam, 21 Dec 2026): the drop-off email and SMS, and the team alert.
//
// A lead is someone who started the drive-247.com signup and has no portal yet.
// The ONE email and ONE SMS are edited in admin → Leads → Messages and stored in
// lead_outreach_settings with {{placeholders}}:
//
//   {{first_name}}   the lead's first name ("there" when we have none)
//   {{full_name}}    the whole name
//   {{step}}         the step they stopped at (Your details / Business / Card)
//   {{host_name}}    Brian's name, from the call calendar's settings
//   {{booking_link}} the public booking page on Brian's calendar, for this lead
//   {{signup_link}}  the signup page
//
// The email always ends with a "Book a call with <host>" button, so the link is
// there even if someone edits {{booking_link}} out of the text.
//
// SMS goes from the lead line (lead_outreach_settings.lead_line_number) through
// Telnyx with LEAD_LINE_TELNYX_API_KEY. A +1 555 number is a placeholder: the
// SMS is then logged as "not sent" with the reason, never attempted.
// =============================================================================

import { escapeHtml, renderDrive247PlainEmail } from "./drive247-email.ts";
import { TELNYX_API } from "./telnyx-client.ts";

export interface LeadOutreachSettings {
  is_enabled: boolean;
  delay_minutes: number;
  email_subject: string;
  email_body: string;
  sms_enabled: boolean;
  sms_body: string;
  alert_emails: string[];
  lead_line_number: string;
}

export interface LeadLike {
  id: string;
  email: string | null;
  full_name: string | null;
  phone: string | null;
  last_step: string | null;
  fleet_size?: string | null;
  city_state?: string | null;
  heard_about?: string | null;
  plan_id?: string | null;
  created_at?: string;
  updated_at?: string;
}

const STAGING_REF = "csjouxrkblpsoihyejel";

/** www for production, the staging site for the staging project. */
export function siteUrl(): string {
  return (Deno.env.get("SUPABASE_URL") ?? "").includes(STAGING_REF)
    ? "https://staging.drive-247.com"
    : "https://www.drive-247.com";
}

export function adminUrl(): string {
  return (Deno.env.get("SUPABASE_URL") ?? "").includes(STAGING_REF)
    ? "https://admin.staging.drive-247.com"
    : "https://admin.drive-247.com";
}

export function bookingLink(leadId: string | null): string {
  return `${siteUrl()}/book-a-call${leadId ? `?lead=${encodeURIComponent(leadId)}` : ""}`;
}

export function stepLabel(step: string | null | undefined): string {
  switch (step) {
    case "business":
      return "Business";
    case "card":
      return "Card";
    case "done":
      return "Finished";
    default:
      return "Your details";
  }
}

export function firstName(full: string | null | undefined): string {
  const f = String(full ?? "").trim().split(/\s+/)[0] ?? "";
  return f ? f.charAt(0).toUpperCase() + f.slice(1) : "there";
}

export function placeholders(lead: LeadLike, hostName: string): Record<string, string> {
  return {
    first_name: firstName(lead.full_name),
    full_name: String(lead.full_name ?? "").trim() || "there",
    step: stepLabel(lead.last_step),
    host_name: hostName,
    booking_link: bookingLink(lead.id),
    signup_link: `${siteUrl()}/signup`,
  };
}

/** {{key}} → value. Unknown keys are left as typed so a typo is visible. */
export function fill(template: string, values: Record<string, string>): string {
  return template.replace(/\{\{\s*([a-z_]+)\s*\}\}/g, (m, k) => (k in values ? values[k] : m));
}

/** Plain text → HTML paragraphs, with links made clickable. Input is escaped first. */
export function textToHtml(text: string): string[] {
  return text
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) =>
      escapeHtml(p)
        .replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" style="color:#4f46e5;text-decoration:underline;">$1</a>')
        .replace(/\n/g, "<br>")
    );
}

export function renderDropoffEmail(st: LeadOutreachSettings, lead: LeadLike, hostName: string) {
  const values = placeholders(lead, hostName);
  const subject = fill(st.email_subject, values).replace(/\s+/g, " ").trim();
  const text = fill(st.email_body, values);
  // The button goes above the sign-off ("Thanks, …"), as in a letter.
  const paras = textToHtml(text);
  const signoff = paras.length > 1 && /^(thanks|thank you|best|cheers|regards|kind regards|all the best)\b/i.test(paras[paras.length - 1]) ? 1 : 0;
  const html = renderDrive247PlainEmail({
    preheader: `Book a free call with ${hostName} and we'll finish your setup with you.`,
    intro: paras.slice(0, paras.length - signoff),
    outro: paras.slice(paras.length - signoff),
    cta: { label: `Book a call with ${hostName}`, href: values.booking_link },
  });
  return { subject, html, text: `${text}\n\nBook a call with ${hostName}: ${values.booking_link}` };
}

export function renderDropoffSms(st: LeadOutreachSettings, lead: LeadLike, hostName: string): string {
  return fill(st.sms_body, placeholders(lead, hostName)).trim();
}

/** The internal "a lead dropped off" email for our team. */
export function renderTeamAlert(lead: LeadLike, sent: { email: string; sms: string }) {
  const name = String(lead.full_name ?? "").trim() || lead.email || "Someone";
  const rows = [
    { label: "Name", value: escapeHtml(lead.full_name || "—") },
    { label: "Email", value: escapeHtml(lead.email || "—") },
    { label: "Phone", value: escapeHtml(lead.phone || "—") },
    { label: "Stopped at", value: escapeHtml(stepLabel(lead.last_step)) },
    { label: "Fleet size", value: escapeHtml(lead.fleet_size || "—") },
    { label: "City", value: escapeHtml(lead.city_state || "—") },
    { label: "Heard about us", value: escapeHtml(lead.heard_about || "—") },
    { label: "Drop-off email", value: escapeHtml(sent.email) },
    { label: "Drop-off SMS", value: escapeHtml(sent.sms) },
  ];
  const link = `${adminUrl()}/admin/leads/${encodeURIComponent(lead.id)}`;
  return {
    subject: `Lead dropped off: ${name} stopped at ${stepLabel(lead.last_step)}`,
    html: renderDrive247PlainEmail({
      preheader: `${name} stopped at ${stepLabel(lead.last_step)}.`,
      eyebrow: "Leads",
      title: `${escapeHtml(name)} stopped at ${escapeHtml(stepLabel(lead.last_step))}`,
      details: { rows },
      cta: { label: "Open the lead", href: link },
    }),
  };
}

/** A 555 number is fictional: the lead line has not been set up yet. */
export function isPlaceholderNumber(n: string | null | undefined): boolean {
  const digits = String(n ?? "").replace(/\D/g, "");
  return !digits || /^1?555/.test(digits);
}

/** E.164 for a US/CA number typed loosely; null when it cannot be one. */
export function toE164(raw: string | null | undefined): string | null {
  const s = String(raw ?? "").trim();
  if (!s) return null;
  const digits = s.replace(/\D/g, "");
  if (s.startsWith("+")) return digits.length >= 8 && digits.length <= 15 ? `+${digits}` : null;
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith("1")) return `+${digits}`;
  return null;
}

export interface SmsResult {
  status: "sent" | "failed" | "skipped";
  httpStatus: number | null;
  reason: string;
  messageId?: string;
}

/** One SMS from the lead line. Never throws. */
export async function sendLeadLineSms(from: string, to: string, text: string, apiKey = ""): Promise<SmsResult> {
  if (isPlaceholderNumber(from)) {
    return { status: "skipped", httpStatus: null, reason: "The lead line is a placeholder number; set the real number in Leads → Automatic messages." };
  }
  const key = apiKey || (Deno.env.get("LEAD_LINE_TELNYX_API_KEY") ?? "");
  if (!key) return { status: "skipped", httpStatus: null, reason: "No Telnyx key for the lead line yet (LEAD_LINE_TELNYX_API_KEY)." };
  const toNum = toE164(to);
  if (!toNum) return { status: "skipped", httpStatus: null, reason: `"${to}" is not a phone number we can text.` };
  try {
    const res = await fetch(`${TELNYX_API}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ from: toE164(from) ?? from, to: toNum, text }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      const first = Array.isArray(body?.errors) ? body.errors[0] : null;
      return { status: "failed", httpStatus: res.status, reason: first?.detail || first?.title || `Telnyx answered ${res.status}` };
    }
    return { status: "sent", httpStatus: res.status, reason: "Sent", messageId: body?.data?.id };
  } catch (e) {
    return { status: "failed", httpStatus: null, reason: e instanceof Error ? e.message : String(e) };
  }
}
