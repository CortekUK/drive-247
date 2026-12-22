// =============================================================================
// lead-voice — the Drive247 lead line's calls (Ghulam, 22 Dec 2026).
//
// Telnyx calls this for the lead line's TeXML application (set up by
// lead-contact action "line_setup"). Every URL carries ?t=<lineToken()>;
// anything without it is refused.
//
//   step=voice       a call reaches the line:
//                      · Bryan's browser dialling sip:+1XXXXXXXXXX@<sub>.sip.telnyx.com
//                        → dial the lead from the line number, recorded. Only a call
//                        the lead page recorded first (lead_calls, pending, < 2 min)
//                        goes out; anything else is refused.
//                      · a lead (or anyone) calling the line number → ring the
//                        signed-in browsers for 25 s, recorded; a short message if
//                        nobody answers.
//   step=bridge      "ring my mobile first": Bryan answered his mobile → dial the lead
//   step=leg         the lead's leg: ringing / answered / completed, and how long
//   step=done        the inbound <Dial> finished (answered or missed)
//   step=app_status  the whole call ended (catches a mobile Bryan never answered)
//   step=sms         a text to the line (the line's messaging profile webhook):
//                    a reply from a lead goes on that lead's log
//   step=rec         the recording is ready → Whisper transcript → the lead's log
//                    and AI summary
//
// Auth: verify_jwt = false; the URL token.
// =============================================================================

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";
import { escapeXml, isAllowedRecordingUrl, normalizeE164 } from "../_shared/telnyx-client.ts";
import { parseParams } from "../_shared/telnyx-webhook-auth.ts";
import { firstName } from "../_shared/lead-outreach.ts";
import { leadLineKey, lineToken, lineUrl, refreshSummary, transcribe } from "../_shared/lead-line.ts";

// deno-lint-ignore no-explicit-any
type Any = any;
declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void } | undefined;
const later = (p: Promise<unknown>) => {
  const safe = p.catch((e) => console.error(LOG, "background", e));
  if (typeof EdgeRuntime !== "undefined") EdgeRuntime.waitUntil(safe);
};

const LOG = "[lead-voice]";
const XML = '<?xml version="1.0" encoding="UTF-8"?>';
const texml = (body: string) => new Response(`${XML}<Response>${body}</Response>`, { status: 200, headers: { "Content-Type": "text/xml" } });
const say = (text: string) => `<Say voice="alice">${escapeXml(text)}</Say>`;
const ok = () => new Response("OK", { status: 200 });

function pick(p: Record<string, string>, ...names: string[]): string {
  for (const n of names) if (p[n] !== undefined && p[n] !== "") return p[n];
  return "";
}

const sipNumber = (uri: string) => {
  const m = /^sips?:(\+?\d{7,15})@/i.exec(uri.trim());
  return m ? normalizeE164(m[1]) : null;
};

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const url = new URL(req.url);
  if ((url.searchParams.get("t") ?? "") !== (await lineToken())) return new Response("Forbidden", { status: 403 });

  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const raw = await req.text();
  const step = url.searchParams.get("step") ?? "voice";
  if (step === "sms") {
    later(textIn(supabase, raw));
    return ok();
  }
  const p = parseParams(raw, req.headers.get("content-type"));
  const callId = url.searchParams.get("call") ?? "";

  try {
    switch (step) {
      case "voice": return await voice(supabase, p);
      case "bridge": return await bridge(supabase, callId);
      case "leg": await leg(supabase, callId, p); return ok();
      case "done": return await inboundDone(supabase, callId, p);
      case "app_status": await appStatus(supabase, callId, p); return ok();
      case "rec": later(recording(supabase, callId, p)); return ok();
      default: return texml(say("Goodbye."));
    }
  } catch (e) {
    console.error(LOG, step, e instanceof Error ? e.message : e);
    if (["leg", "app_status", "rec"].includes(step)) return ok();
    return texml(say("Sorry, something went wrong. Please try again later."));
  }
});

async function lineNumber(supabase: Any): Promise<string> {
  const { data } = await supabase.from("lead_outreach_settings").select("lead_line_number").eq("id", true).maybeSingle();
  return normalizeE164(data?.lead_line_number ?? "");
}

async function recordAttrs(callId: string) {
  return ` record="record-from-answer" recordingStatusCallback="${escapeXml(await lineUrl("rec", { call: callId }))}" recordingStatusCallbackMethod="POST"`;
}

async function numberLeg(callId: string, to: string) {
  const cb = escapeXml(await lineUrl("leg", { call: callId }));
  return `<Number statusCallback="${cb}" statusCallbackEvent="initiated ringing answered completed" statusCallbackMethod="POST">${escapeXml(to)}</Number>`;
}

async function voice(supabase: Any, p: Record<string, string>): Promise<Response> {
  const from = pick(p, "From", "from");
  const to = pick(p, "To", "to");
  const sid = pick(p, "CallSid", "call_sid", "CallSidLegacy");
  const line = await lineNumber(supabase);

  // ── Bryan's browser calling a lead ─────────────────────────────────────────
  // Telnyx gives the dialled number either as the SIP address the browser used
  // or as a plain number. Anything other than the line's own number is a call
  // going out; a call coming in is always to the line number.
  const plain = /^sips?:/i.test(to.trim()) ? "" : normalizeE164(to);
  const dest = sipNumber(to) ?? (plain && /^\+\d{10,15}$/.test(plain) && plain !== line ? plain : null);
  console.log(LOG, "voice", dest ? "outbound" : "inbound", sid);
  if (dest) {
    const since = new Date(Date.now() - 2 * 60_000).toISOString();
    const { data: row } = await supabase.from("lead_calls").select("id")
      .eq("status", "pending").eq("mode", "browser").eq("to_number", dest).gte("created_at", since)
      .order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (!row) {
      console.warn(LOG, "browser call with no record; refused", dest);
      return texml(`${say("This call was not started from Drive247.")}<Hangup/>`);
    }
    await supabase.from("lead_calls").update({ status: "dialing", call_sid: sid || null, updated_at: new Date().toISOString() }).eq("id", row.id);
    return texml(`<Dial answerOnBridge="true" callerId="${escapeXml(line)}" timeout="40"${await recordAttrs(row.id)}>${await numberLeg(row.id, dest)}</Dial>`);
  }

  // ── Someone calling the line ───────────────────────────────────────────────
  const caller = normalizeE164(from);
  const lead = await leadByPhone(supabase, caller);
  const { data: row } = await supabase.from("lead_calls").insert({
    lead_id: lead?.id ?? null, direction: "inbound", mode: "inbound", to_number: line || to, from_number: caller || from,
    status: "ringing", call_sid: sid || null,
  }).select("id").single();
  const { data: agents } = await supabase.from("lead_line_agents").select("sip_username");
  const legs = (agents ?? []).map((a: Any) => `<Sip>sip:${escapeXml(a.sip_username)}@sip.telnyx.com</Sip>`).join("");
  if (!legs) return await inboundDone(supabase, row?.id ?? "", { DialCallStatus: "no-answer" });
  const done = escapeXml(await lineUrl("done", { call: row?.id ?? "" }));
  return texml(`<Dial answerOnBridge="true" timeout="25" action="${done}" method="POST"${await recordAttrs(row?.id ?? "")}>${legs}</Dial>`);
}

async function bridge(supabase: Any, callId: string): Promise<Response> {
  const { data: row } = await supabase.from("lead_calls").select("id, to_number, lead_id, status").eq("id", callId).maybeSingle();
  if (!row) return texml(`${say("This call has expired.")}<Hangup/>`);
  const { data: lead } = await supabase.from("signup_leads").select("full_name").eq("id", row.lead_id).maybeSingle();
  const name = lead?.full_name ? firstName(String(lead.full_name)) : "the lead";
  await supabase.from("lead_calls").update({ status: "dialing", updated_at: new Date().toISOString() }).eq("id", row.id);
  const line = await lineNumber(supabase);
  return texml(`${say(`Connecting you to ${name}.`)}<Dial answerOnBridge="true" callerId="${escapeXml(line)}" timeout="40"${await recordAttrs(row.id)}>${await numberLeg(row.id, row.to_number)}</Dial>`);
}

const LEG_STATUS: Record<string, string> = {
  initiated: "dialing", queued: "dialing", ringing: "ringing", "in-progress": "answered", answered: "answered",
  completed: "completed", busy: "busy", "no-answer": "no_answer", failed: "failed", canceled: "no_answer",
};

async function leg(supabase: Any, callId: string, p: Record<string, string>) {
  if (!callId) return;
  const raw = pick(p, "CallStatus", "call_status").toLowerCase();
  const status = LEG_STATUS[raw];
  if (!status) return;
  const { data: row } = await supabase.from("lead_calls").select("status").eq("id", callId).maybeSingle();
  if (!row) return;
  // A completed call that was never answered did not happen.
  let next = status;
  if (status === "completed" && !["answered", "completed"].includes(row.status)) next = "no_answer";
  if (["completed", "no_answer", "busy", "failed"].includes(row.status) && next !== "completed") return;
  const dur = parseInt(pick(p, "CallDuration", "call_duration", "DialCallDuration") || "", 10);
  await supabase.from("lead_calls").update({
    status: next, ...(Number.isFinite(dur) && dur > 0 ? { duration_sec: dur } : {}), updated_at: new Date().toISOString(),
  }).eq("id", callId);
}

async function inboundDone(supabase: Any, callId: string, p: Record<string, string>): Promise<Response> {
  const result = pick(p, "DialCallStatus", "dial_call_status").toLowerCase();
  const answered = result === "completed" || result === "answered";
  if (callId) {
    const dur = parseInt(pick(p, "DialCallDuration", "dial_call_duration") || "", 10);
    const { data: row } = await supabase.from("lead_calls")
      .update({ status: answered ? "completed" : "missed", ...(Number.isFinite(dur) && dur > 0 ? { duration_sec: dur } : {}), updated_at: new Date().toISOString() })
      .eq("id", callId).select("id, lead_id, from_number, event_id, transcript").maybeSingle();
    if (row?.lead_id && !row.event_id) {
      const { data: ev } = await supabase.from("lead_events").insert({
        lead_id: row.lead_id, kind: "contact_call", channel: "call", recipient: row.from_number, status: answered ? "ok" : "failed",
        summary: answered ? "Call from the lead" : "Missed call from the lead",
        detail: { by: "lead line", direction: "inbound", outcome: answered ? "talked" : "missed", call_id: row.id, duration_sec: Number.isFinite(dur) ? dur : null, transcript: row.transcript ?? null },
      }).select("id").single();
      if (ev?.id) await supabase.from("lead_calls").update({ event_id: ev.id }).eq("id", row.id);
    }
  }
  if (answered) return texml("<Hangup/>");
  return texml(`${say("Thanks for calling Drive247. Sorry we missed you. We will call you back soon.")}<Hangup/>`);
}

async function appStatus(supabase: Any, callId: string, p: Record<string, string>) {
  // Only the "ring my mobile first" call carries its id here.
  if (!callId) return;
  const raw = pick(p, "CallStatus", "call_status").toLowerCase();
  const { data: row } = await supabase.from("lead_calls").select("status").eq("id", callId).maybeSingle();
  if (!row) return;
  if (["no-answer", "busy", "failed", "canceled"].includes(raw) && ["pending", "dialing"].includes(row.status)) {
    await supabase.from("lead_calls").update({ status: raw === "busy" ? "busy" : raw === "failed" ? "failed" : "no_answer", updated_at: new Date().toISOString() }).eq("id", callId);
  } else if (raw === "completed" && ["pending", "dialing", "ringing"].includes(row.status)) {
    await supabase.from("lead_calls").update({ status: "no_answer", updated_at: new Date().toISOString() }).eq("id", callId);
  }
}

async function recording(supabase: Any, callId: string, p: Record<string, string>) {
  if (!callId) return;
  const recUrl = pick(p, "RecordingUrl", "recording_url", "PublicRecordingUrl");
  const dur = parseInt(pick(p, "RecordingDuration", "recording_duration") || "", 10);
  const { data: row } = await supabase.from("lead_calls").select("id, lead_id, event_id, transcript").eq("id", callId).maybeSingle();
  if (!row || !recUrl || row.transcript) return;
  if (!isAllowedRecordingUrl(recUrl)) {
    console.error(LOG, "recording on an unexpected host; ignored");
    return;
  }
  let res = await fetch(recUrl);
  if (!res.ok && (res.status === 401 || res.status === 403)) {
    const key = await leadLineKey(supabase);
    if (key) res = await fetch(recUrl, { headers: { Authorization: `Bearer ${key}` } });
  }
  if (!res.ok) {
    console.error(LOG, "recording download", res.status);
    return;
  }
  const audio = await res.blob();
  // Whisper refuses a clip under a few tenths of a second.
  const tooShort = (Number.isFinite(dur) && dur < 2) || audio.size < 4000;
  const transcript = tooShort ? "[Too short to transcribe]" : await transcribe(audio, row.lead_id ?? "", "lead-voice", recUrl.toLowerCase().includes(".wav") ? "call.wav" : "call.mp3");
  await supabase.from("lead_calls").update({
    recording_url: recUrl, transcript, ...(Number.isFinite(dur) && dur > 0 ? { duration_sec: dur } : {}), updated_at: new Date().toISOString(),
  }).eq("id", row.id);
  if (row.event_id && transcript) {
    const { data: ev } = await supabase.from("lead_events").select("detail").eq("id", row.event_id).maybeSingle();
    await supabase.from("lead_events").update({ detail: { ...(ev?.detail ?? {}), transcript, recorded: true } }).eq("id", row.event_id);
  }
  if (row.lead_id && transcript) {
    const { data: lead } = await supabase.from("signup_leads_contact").select("*").eq("id", row.lead_id).maybeSingle();
    if (lead) await refreshSummary(supabase, lead, "lead line", true);
  }
}

async function leadByPhone(supabase: Any, phone: string): Promise<{ id: string } | null> {
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 7) return null;
  const last10 = digits.slice(-10);
  const { data } = await supabase.from("signup_leads_contact").select("id, phone, created_at").ilike("phone", `%${last10.slice(-4)}%`)
    .order("created_at", { ascending: false }).limit(50);
  const hit = (data ?? []).find((r: Any) => String(r.phone ?? "").replace(/\D/g, "").endsWith(last10));
  return hit ? { id: hit.id } : null;
}

/** A text reaching the line. A reply from a lead goes on the lead's log. */
async function textIn(supabase: Any, raw: string) {
  let body: Any = null;
  try {
    body = JSON.parse(raw);
  } catch {
    return;
  }
  const ev = body?.data;
  if (ev?.event_type !== "message.received") return;
  const from = normalizeE164(String(ev?.payload?.from?.phone_number ?? ""));
  const text = String(ev?.payload?.text ?? "").slice(0, 2000);
  const lead = await leadByPhone(supabase, from);
  console.log(LOG, "text in", lead ? "from a lead" : "from an unknown number");
  if (!lead) return;
  await supabase.from("lead_events").insert({
    lead_id: lead.id, kind: "reply_sms", channel: "sms", recipient: from, status: "ok",
    summary: "Text from the lead", detail: { by: "lead line", text, message_id: ev?.payload?.id ?? null },
  });
}
