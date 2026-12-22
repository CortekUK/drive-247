// =============================================================================
// lead-contact — Bryan reaching a lead himself (Leads part 2, Ghulam 22 Dec 2026).
//
// Super admin only. Every action is written to lead_events (the lead log) and
// the first one moves the lead to the Contacted tab (signup_leads.contacted_at).
//
//   { action: "email", leadId, subject, body }  an email from support@, replies
//                                               go to the call host (Bryan)
//   { action: "sms", leadId, text }             a text from the lead line
//   { action: "call", leadId, outcome, notes }  a call Bryan made, with his notes
//   { action: "offer", leadId, offer }          a one-time promo code for this
//   { action: "remove_offer", leadId }          turns the lead's code off (not
//                                               once it has been used). A new
//                                               offer also turns the old one off.
//                                               lead: percent10 | free1 | free2
//   { action: "move", leadId, contacted }       move between Leads and Contacted
//   { action: "add", fullName, email, phone?, note? }  a lead added by hand
//
// The lead line (Telnyx, 22 Dec): calls from the lead page, recorded and
// transcribed by lead-voice.
//   { action: "line_setup" }                    points the line number at the
//                                               "Drive247 lead line" TeXML app
//   { action: "line_token" }                    a browser-phone login for this
//                                               super admin
//   { action: "line_call", leadId, mode, mobile? }  records the call first (no
//                                               record, no call); "mobile" rings
//                                               the mobile, then the lead
//   { action: "line_status", callId }           where a call is, and its transcript
//   { action: "call", leadId, outcome, notes, callId? }  callId links the line
//                                               call, its recording and transcript
//
// Auth: verify_jwt = false; a super-admin JWT.
// =============================================================================

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";
import {
  assignNumberToMessagingProfile, createTelephonyCredential, ensureCredentialConnection, ensureMessagingProfile, ensureOutboundVoiceProfile, ensureTexmlApp, findOwnedNumber,
  normalizeE164, placeTexmlCall, setNumberVoiceConnection, telephonyCredentialToken,
} from "../_shared/telnyx-client.ts";
import { handleCors, jsonResponse } from "../_shared/cors.ts";
import { sendResendEmail } from "../_shared/resend-service.ts";
import { DRIVE247_SENDER, renderDrive247PlainEmail } from "../_shared/drive247-email.ts";
import { firstName, sendLeadLineSms, siteUrl, textToHtml } from "../_shared/lead-outreach.ts";
import { leadLineKey, lineUrl, personIds, refreshSummary, transcribe } from "../_shared/lead-line.ts";

// Supabase keeps the worker alive for work handed to waitUntil after the reply.
declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void } | undefined;
const later = (p: Promise<unknown>) => {
  const safe = p.catch((e) => console.error(LOG, "background", e));
  if (typeof EdgeRuntime !== "undefined") EdgeRuntime.waitUntil(safe);
};

const LOG = "[lead-contact]";

const OFFERS = {
  percent10: { label: "10% off your first 3 months", discount_value: 10, duration: "repeating", duration_months: 3 },
  free1: { label: "Your first month free", discount_value: 100, duration: "once", duration_months: null },
  free2: { label: "Your first 2 months free", discount_value: 100, duration: "repeating", duration_months: 2 },
} as const;
type OfferKey = keyof typeof OFFERS;

const CALL_OUTCOMES: Record<string, string> = {
  talked: "Talked",
  voicemail: "Left a voicemail",
  no_answer: "No answer",
  wrong_number: "Wrong number",
};

const isEmail = (v: unknown) => typeof v === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());

Deno.serve(async (req) => {
  const cors = handleCors(req);
  if (cors) return cors;
  if (req.method !== "POST") return jsonResponse({ success: false, error: "POST only" }, 405);

  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });

  const admin = await superAdmin(req, supabase);
  if (!admin) return jsonResponse({ success: false, error: "Super admin only" }, 401);

  // JSON, or a form when a call comes with its recording.
  let body: Record<string, unknown>;
  let recording: File | null = null;
  try {
    if ((req.headers.get("content-type") ?? "").includes("multipart/form-data")) {
      const form = await req.formData();
      body = {};
      for (const [k, v] of form.entries()) {
        if (typeof v === "string") body[k] = v;
        else if (k === "recording") recording = v;
      }
    } else {
      body = await req.json();
    }
  } catch {
    return jsonResponse({ success: false, error: "Bad request" }, 400);
  }
  const action = String(body.action ?? "");
  const by = admin.email ?? "a super admin";

  try {
    if (action === "add") return await addLead(supabase, body, by);
    if (action === "line_setup") return await lineSetup(supabase);
    if (action === "line_token") return await lineLogin(supabase, admin.id);
    if (action === "line_status") {
      const { data: row } = await supabase.from("lead_calls")
        .select("id, status, duration_sec, transcript, recording_url").eq("id", String(body.callId ?? "")).maybeSingle();
      if (!row) return jsonResponse({ success: false, error: "Call not found" }, 404);
      return jsonResponse({ success: true, call: { ...row, recording_url: undefined, recorded: !!row.recording_url } });
    }

    const leadId = String(body.leadId ?? "");
    const { data: lead } = await supabase
      .from("signup_leads_contact")
      .select("*")
      .eq("id", leadId)
      .maybeSingle();
    if (!lead) return jsonResponse({ success: false, error: "Lead not found" }, 404);

    const log = (e: Record<string, unknown>) =>
      supabase.from("lead_events").insert({ lead_id: lead.id, ...e, detail: { by, ...(e.detail as object ?? {}) } });
    const markContacted = async () => {
      if (!lead.contacted_at) {
        await supabase.from("signup_leads").update({ contacted_at: new Date().toISOString() }).eq("id", lead.id);
      }
    };

    switch (action) {
      case "email": {
        const subject = String(body.subject ?? "").trim();
        const text = String(body.body ?? "").trim();
        if (!lead.email) return jsonResponse({ success: false, error: "This lead has no email" }, 400);
        if (!subject || !text) return jsonResponse({ success: false, error: "Write a subject and a message" }, 400);
        const files = attachmentsOf(body.attachments);
        if (typeof files === "string") return jsonResponse({ success: false, error: files }, 400);
        const host = await callHost(supabase);
        const r = await sendResendEmail({
          ...(files.length ? { attachments: files } : {}),
          to: lead.email,
          subject,
          html: renderDrive247PlainEmail({ preheader: text.replace(/\s+/g, " ").slice(0, 120), intro: textToHtml(text) }),
          text,
          ...DRIVE247_SENDER,
          ...(host.email ? { replyTo: host.email } : {}),
          source: "lead-contact",
        }, supabase);
        await log({
          kind: "contact_email", channel: "email", recipient: lead.email,
          status: r.success ? "sent" : "failed", http_status: r.success ? 200 : null,
          summary: r.success ? `Email sent: ${subject}` : "Email failed",
          detail: { subject, text, reply_to: host.email, message_id: r.messageId ?? null, error: r.error ?? null,
            attachments: files.map((f) => f.filename) },
        });
        if (!r.success) return jsonResponse({ success: false, error: r.error ?? "The email did not send" }, 502);
        await markContacted();
        later(refreshSummary(supabase, lead, by, true));
        return jsonResponse({ success: true, result: "sent" });
      }

      case "sms": {
        const text = String(body.text ?? "").trim();
        if (!lead.phone) return jsonResponse({ success: false, error: "This lead has no phone number" }, 400);
        if (!text) return jsonResponse({ success: false, error: "Write the text" }, 400);
        const { data: st } = await supabase.from("lead_outreach_settings").select("lead_line_number").eq("id", true).maybeSingle();
        const r = await sendLeadLineSms(st?.lead_line_number ?? "", lead.phone, text, await leadLineKey(supabase));
        await log({
          kind: "contact_sms", channel: "sms", recipient: lead.phone,
          status: r.status, http_status: r.httpStatus,
          summary: r.status === "sent" ? "Text sent" : r.status === "skipped" ? "Text not sent" : "Text failed",
          detail: { text, from: st?.lead_line_number ?? null, reason: r.reason, message_id: r.messageId ?? null },
        });
        if (r.status !== "sent") return jsonResponse({ success: false, error: r.reason, status: r.status }, r.status === "skipped" ? 409 : 502);
        await markContacted();
        later(refreshSummary(supabase, lead, by, true));
        return jsonResponse({ success: true, result: "sent" });
      }

      case "call": {
        const outcome = String(body.outcome ?? "");
        if (!(outcome in CALL_OUTCOMES)) return jsonResponse({ success: false, error: "Pick how the call went" }, 400);
        const notes = String(body.notes ?? "").trim().slice(0, 4000);
        // A recording becomes the call's transcript (Whisper). Calls through our
        // own line will hand theirs over the same way once the line is live.
        let transcript: string | null = null;
        if (recording) {
          if (recording.size > 24 * 1024 * 1024) return jsonResponse({ success: false, error: "The recording is over 24 MB" }, 400);
          transcript = await transcribe(recording, lead.id);
          if (transcript === null) return jsonResponse({ success: false, error: "Could not read the recording. Try an mp3, m4a or wav file." }, 502);
        }
        // A call through the lead line: its transcript, if the recording is in
        // already; otherwise lead-voice adds it to this entry when it arrives.
        const lineCallId = String(body.callId ?? "");
        let lineCall: Record<string, any> | null = null;
        if (lineCallId) {
          const { data } = await supabase.from("lead_calls").select("id, lead_id, transcript, duration_sec, recording_url").eq("id", lineCallId).maybeSingle();
          lineCall = data && (await personIds(supabase, lead.id, lead.email)).includes(data.lead_id) ? data : null;
          if (!transcript && lineCall?.transcript) transcript = lineCall.transcript;
        }
        const { data: ev } = await supabase.from("lead_events").insert({
          lead_id: lead.id, kind: "contact_call", channel: "call", recipient: lead.phone, status: "ok",
          summary: `Call: ${CALL_OUTCOMES[outcome]}`,
          detail: { by, outcome, notes, transcript, recording_name: recording?.name ?? null,
            ...(lineCall ? { call_id: lineCall.id, duration_sec: lineCall.duration_sec ?? null, recorded: !!lineCall.recording_url, line: true } : {}) },
        }).select("id").single();
        if (lineCall && ev?.id) await supabase.from("lead_calls").update({ event_id: ev.id }).eq("id", lineCall.id);
        await markContacted();
        later(refreshSummary(supabase, lead, by, true));
        return jsonResponse({ success: true, result: "logged" });
      }

      case "line_call": {
        if (!lead.phone) return jsonResponse({ success: false, error: "This lead has no phone number" }, 400);
        const to = normalizeE164(lead.phone);
        if (!/^\+\d{10,15}$/.test(to)) return jsonResponse({ success: false, error: `"${lead.phone}" is not a number we can call` }, 400);
        const mode = body.mode === "mobile" ? "mobile" : "browser";
        const mobile = mode === "mobile" ? normalizeE164(String(body.mobile ?? "")) : null;
        if (mode === "mobile" && !/^\+\d{10,15}$/.test(mobile ?? "")) return jsonResponse({ success: false, error: "Type your mobile number" }, 400);
        const st = await lineSettings(supabase);
        if (!st.lead_line_texml_app_id || !st.lead_line_sip_subdomain) return jsonResponse({ success: false, error: "The lead line is not set up yet" }, 409);
        const line = normalizeE164(st.lead_line_number ?? "");
        const { data: row, error } = await supabase.from("lead_calls").insert({
          lead_id: lead.id, mode, by_email: by, to_number: to, from_number: line, mobile,
        }).select("id").single();
        if (error) throw new Error(error.message);
        if (mode === "mobile") {
          const key = await leadLineKey(supabase);
          try {
            const r = await placeTexmlCall(key, st.lead_line_texml_app_id, {
              to: mobile!, from: line, url: await lineUrl("bridge", { call: row.id }),
              statusCallback: await lineUrl("app_status", { call: row.id }), timeout: 30,
            });
            await supabase.from("lead_calls").update({ status: "dialing", call_sid: r.callSid }).eq("id", row.id);
          } catch (e) {
            await supabase.from("lead_calls").update({ status: "failed" }).eq("id", row.id);
            return jsonResponse({ success: false, error: `Could not ring your mobile: ${e instanceof Error ? e.message : e}` }, 502);
          }
        }
        await markContacted();
        return jsonResponse({ success: true, callId: row.id, dial: `sip:${to}@${st.lead_line_sip_subdomain}.sip.telnyx.com`, callerNumber: line });
      }

      case "offer": {
        const key = String(body.offer ?? "") as OfferKey;
        const offer = OFFERS[key];
        if (!offer) return jsonResponse({ success: false, error: "Pick an offer" }, 400);
        // Changing the offer: the old code stops working first, so a lead
        // never holds two (Ghulam, 22 Dec).
        const old = await retireOffer(supabase, lead.offer_code);
        if (old === "used") return jsonResponse({ success: false, error: `${lead.offer_code} has already been used, so it can't be changed` }, 409);
        const base = (firstName(lead.full_name).replace(/[^a-z]/gi, "").toUpperCase() || "LEAD").slice(0, 10);
        const base2 = base === "THERE" ? "LEAD" : base;
        const expires = new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString();
        let code = "";
        for (let i = 0; i < 6 && !code; i++) {
          const tryCode = `${base2}-${Math.floor(1000 + Math.random() * 9000)}`;
          const { error } = await supabase.from("platform_promo_codes").insert({
            code: tryCode,
            kind: "campaign",
            discount_type: "percent",
            discount_value: offer.discount_value,
            currency: "usd",
            duration: offer.duration,
            duration_months: offer.duration_months,
            max_redemptions: 1,
            expires_at: expires,
            note: `Lead offer for ${lead.email ?? lead.full_name ?? lead.id}, given by ${by}`,
          });
          if (!error) code = tryCode;
          else if (error.code !== "23505") throw new Error(error.message);
        }
        if (!code) return jsonResponse({ success: false, error: "Could not make a code, try again" }, 500);
        await supabase.from("signup_leads").update({ offer_code: code, offer_label: offer.label }).eq("id", lead.id);
        const link = `${siteUrl()}/r/${code}`;
        await log({
          kind: "offer_created", channel: "system", status: "ok",
          summary: old === "removed" ? `Offer changed to ${code}: ${offer.label} (${lead.offer_code} turned off)` : `Promo code ${code}: ${offer.label}`,
          detail: { code, offer: key, label: offer.label, link, expires_at: expires, uses: 1, replaced: old === "removed" ? lead.offer_code : null },
        });
        return jsonResponse({ success: true, code, label: offer.label, link, expires_at: expires });
      }

      case "remove_offer": {
        if (!lead.offer_code) return jsonResponse({ success: false, error: "This lead has no offer" }, 400);
        const old = await retireOffer(supabase, lead.offer_code);
        if (old === "used") return jsonResponse({ success: false, error: `${lead.offer_code} has already been used, so it can't be removed` }, 409);
        await supabase.from("signup_leads").update({ offer_code: null, offer_label: null }).eq("id", lead.id);
        await log({
          kind: "offer_removed", channel: "system", status: "ok",
          summary: `Offer removed: ${lead.offer_code} no longer works`,
          detail: { code: lead.offer_code, label: lead.offer_label },
        });
        return jsonResponse({ success: true });
      }

      case "move": {
        const contacted = body.contacted === true;
        await supabase.from("signup_leads").update({ contacted_at: contacted ? new Date().toISOString() : null })
          .in("id", await personIds(supabase, lead.id, lead.email));
        await log({ kind: contacted ? "moved_contacted" : "moved_back", channel: "system", status: "ok",
          summary: contacted ? "Moved to Contacted" : "Moved back to Leads" });
        return jsonResponse({ success: true });
      }

      case "summary": {
        const sum = await refreshSummary(supabase, lead, by, body.force === true);
        return jsonResponse({ success: true, summary: sum });
      }

      case "edit": {
        // Name, email and phone, typed by staff. Every row of the person changes,
        // so the list (which groups a person's rows) shows the new details.
        const fullName = String(body.fullName ?? "").trim().slice(0, 120);
        const email = String(body.email ?? "").trim().toLowerCase();
        const phone = String(body.phone ?? "").trim().slice(0, 40) || null;
        if (!fullName) return jsonResponse({ success: false, error: "Type their name" }, 400);
        if (!isEmail(email)) return jsonResponse({ success: false, error: "Type a valid email" }, 400);
        const ids = await personIds(supabase, lead.id, lead.email);
        const { error } = await supabase.from("signup_leads").update({ full_name: fullName, email, phone }).in("id", ids);
        if (error) throw new Error(error.message);
        await log({ kind: "lead_edited", channel: "system", status: "ok", summary: "Details changed",
          detail: { before: { name: lead.full_name, email: lead.email, phone: lead.phone }, after: { name: fullName, email, phone } } });
        return jsonResponse({ success: true });
      }

      case "delete": {
        // Gone for good: the person's rows and, with them, their log
        // (lead_events cascades; a booked call keeps its row with no lead).
        // An unused offer code is switched off so the link stops working.
        await retireOffer(supabase, lead.offer_code);
        const ids = await personIds(supabase, lead.id, lead.email);
        const { error } = await supabase.from("signup_leads").delete().in("id", ids);
        if (error) throw new Error(error.message);
        console.log(LOG, "deleted lead", ids.join(","), "by", by);
        return jsonResponse({ success: true, deleted: ids.length });
      }

      default:
        return jsonResponse({ success: false, error: "Unknown action" }, 400);
    }
  } catch (e) {
    console.error(LOG, action, e);
    return jsonResponse({ success: false, error: e instanceof Error ? e.message : "Something went wrong" }, 500);
  }
});

// deno-lint-ignore no-explicit-any
async function addLead(supabase: any, body: Record<string, unknown>, by: string) {
  const fullName = String(body.fullName ?? "").trim().slice(0, 120);
  const email = String(body.email ?? "").trim().toLowerCase();
  const phone = String(body.phone ?? "").trim().slice(0, 40) || null;
  const note = String(body.note ?? "").trim().slice(0, 2000);
  if (!fullName) return jsonResponse({ success: false, error: "Type their name" }, 400);
  if (!isEmail(email)) return jsonResponse({ success: false, error: "Type a valid email" }, 400);
  const { data, error } = await supabase
    .from("signup_leads")
    .insert({ token_hash: `manual:${crypto.randomUUID()}`, full_name: fullName, email, phone, added_by: by })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  await supabase.from("lead_events").insert({
    lead_id: data.id, kind: "lead_added", channel: "system", status: "ok",
    summary: "Added by hand", detail: { by, note: note || null },
  });
  return jsonResponse({ success: true, leadId: data.id });
}

// deno-lint-ignore no-explicit-any
async function callHost(supabase: any): Promise<{ name: string; email: string | null }> {
  const { data } = await supabase.from("onboarding_call_settings").select("host_name, host_email").eq("id", true).maybeSingle();
  return { name: String(data?.host_name ?? "Bryan"), email: data?.host_email ?? null };
}

// deno-lint-ignore no-explicit-any
async function superAdmin(req: Request, supabase: any): Promise<{ id: string; email: string | null } | null> {
  const bearer = req.headers.get("Authorization")?.replace("Bearer ", "") ?? "";
  if (!bearer) return null;
  const { data: { user } } = await supabase.auth.getUser(bearer);
  if (!user) return null;
  const { data: appUser } = await supabase
    .from("app_users")
    .select("id, is_super_admin, is_active, email")
    .eq("auth_user_id", user.id)
    .maybeSingle();
  if (appUser?.is_super_admin === true && appUser?.is_active !== false) return { id: appUser.id, email: appUser.email ?? user.email ?? null };
  return null;
}

/**
 * Turns a lead's promo code off. "used" when someone already redeemed it: their
 * discount is on a live subscription, so the code stays as it is.
 */
// deno-lint-ignore no-explicit-any
async function retireOffer(supabase: any, code: string | null | undefined): Promise<"none" | "removed" | "used"> {
  if (!code) return "none";
  const { data: row } = await supabase.from("platform_promo_codes").select("id, status").eq("code", code).eq("status", "active").maybeSingle();
  if (!row) return "removed";
  const { count } = await supabase.from("promo_code_redemptions").select("id", { count: "exact", head: true }).eq("promo_code_id", row.id);
  if ((count ?? 0) > 0) return "used";
  const { error } = await supabase.from("platform_promo_codes").update({ status: "inactive" }).eq("id", row.id);
  if (error) throw new Error(error.message);
  return "removed";
}

// ── Attachments, transcripts and the AI summary ─────────────────────────────

const MAX_ATTACH_B64 = 10_000_000; // about 7.5 MB of files

function attachmentsOf(raw: unknown): Array<{ filename: string; content: string; contentType?: string }> | string {
  if (raw == null) return [];
  if (!Array.isArray(raw)) return "Bad attachments";
  if (raw.length > 5) return "Attach up to 5 files";
  let total = 0;
  const out: Array<{ filename: string; content: string; contentType?: string }> = [];
  for (const a of raw) {
    const filename = String(a?.filename ?? "").trim().slice(0, 120);
    const content = String(a?.content ?? "");
    if (!filename || !content || !/^[A-Za-z0-9+/=]+$/.test(content)) return "Bad attachment";
    total += content.length;
    out.push({ filename, content, ...(a?.contentType ? { contentType: String(a.contentType).slice(0, 100) } : {}) });
  }
  if (total > MAX_ATTACH_B64) return "Attachments are over 7 MB together";
  return out;
}

// ── The lead line on Telnyx ──────────────────────────────────────────────────

// deno-lint-ignore no-explicit-any
async function lineSettings(supabase: any): Promise<Record<string, any>> {
  const { data } = await supabase.from("lead_outreach_settings")
    .select("lead_line_number, lead_line_ovp_id, lead_line_texml_app_id, lead_line_cred_conn_id, lead_line_sip_subdomain, lead_line_msg_profile_id")
    .eq("id", true).maybeSingle();
  return data ?? {};
}

/**
 * Builds (or repairs) the line on the Telnyx account: an outbound voice profile,
 * the TeXML application lead-voice answers for, the credential connection the
 * browsers log in on, and the number routed to the application. Safe to run again.
 */
// deno-lint-ignore no-explicit-any
async function lineSetup(supabase: any) {
  const key = await leadLineKey(supabase);
  if (!key) return jsonResponse({ success: false, error: "No Telnyx key for the lead line" }, 409);
  const st = await lineSettings(supabase);
  const number = normalizeE164(st.lead_line_number ?? "");
  const owned = number ? await findOwnedNumber(key, number) : null;
  if (!owned) return jsonResponse({ success: false, error: `${number || "The lead line number"} is not on this Telnyx account` }, 409);
  const ovp = await ensureOutboundVoiceProfile(key, st.lead_line_ovp_id ?? null, "Drive247 lead line");
  const sub = st.lead_line_sip_subdomain || `d247leads${crypto.randomUUID().replace(/-/g, "").slice(0, 8)}`;
  const app = await ensureTexmlApp(key, st.lead_line_texml_app_id ?? null, {
    name: "Drive247 lead line", voiceUrl: await lineUrl("voice"), statusCallback: await lineUrl("app_status"),
    outboundVoiceProfileId: ovp, sipSubdomain: sub,
  });
  const conn = await ensureCredentialConnection(key, st.lead_line_cred_conn_id ?? null, "Drive247 lead line browsers", ovp);
  await setNumberVoiceConnection(key, owned.id, app);
  // The line's own texting profile: UK texts go out as "Drive247" (Telnyx
  // refuses them from a US number), and replies come to lead-voice.
  const msg = await ensureMessagingProfile(key, st.lead_line_msg_profile_id ?? null, await lineUrl("sms"), "Drive247 lead line", "Drive247");
  await assignNumberToMessagingProfile(key, owned.id, msg);
  await supabase.from("lead_outreach_settings").update({
    lead_line_ovp_id: ovp, lead_line_texml_app_id: app, lead_line_cred_conn_id: conn, lead_line_sip_subdomain: sub,
    lead_line_msg_profile_id: msg,
  }).eq("id", true);
  console.log(LOG, "line set up", number, app);
  return jsonResponse({ success: true, number, app, messagingProfile: msg, sipDomain: `${sub}.sip.telnyx.com` });
}

/** A browser-phone login for this super admin (one Telnyx credential each, made on first use). */
// deno-lint-ignore no-explicit-any
async function lineLogin(supabase: any, appUserId: string) {
  const st = await lineSettings(supabase);
  if (!st.lead_line_cred_conn_id) return jsonResponse({ success: false, error: "The lead line is not set up yet" }, 409);
  const key = await leadLineKey(supabase);
  const { data: agent } = await supabase.from("lead_line_agents").select("credential_id").eq("app_user_id", appUserId).maybeSingle();
  let credentialId = agent?.credential_id as string | undefined;
  if (!credentialId) {
    const c = await createTelephonyCredential(key, st.lead_line_cred_conn_id, `lead-line-${appUserId.slice(0, 8)}`);
    credentialId = c.id;
    await supabase.from("lead_line_agents").upsert({ app_user_id: appUserId, credential_id: c.id, sip_username: c.sipUsername });
  }
  let token: string;
  try {
    token = await telephonyCredentialToken(key, credentialId);
  } catch (e) {
    // The credential was deleted on Telnyx: make a fresh one.
    const c = await createTelephonyCredential(key, st.lead_line_cred_conn_id, `lead-line-${appUserId.slice(0, 8)}`);
    await supabase.from("lead_line_agents").upsert({ app_user_id: appUserId, credential_id: c.id, sip_username: c.sipUsername });
    token = await telephonyCredentialToken(key, c.id);
    console.warn(LOG, "credential replaced", e instanceof Error ? e.message : e);
  }
  return jsonResponse({
    success: true, token, sipDomain: `${st.lead_line_sip_subdomain}.sip.telnyx.com`, callerNumber: normalizeE164(st.lead_line_number ?? ""),
  });
}
