// feat-023 · spec 03 · Calls through Telnyx (helpers run for real; the TeXML each step returns
// is read from the shipped source of telnyx-voice and manage-telnyx-voice).
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { formatDuration, numberFromSipUri, outboundDestination, sameLine, sipUser } from "../../../../supabase/functions/_shared/telnyx-pure";
import { isAllowedRecordingUrl } from "../../../../supabase/functions/_shared/telnyx-client";

const source = (p: string) => readFileSync(fileURLToPath(new URL(`../../../../${p}`, import.meta.url)), "utf8").replace(/\r\n/g, "\n");
const VOICE = source("supabase/functions/telnyx-voice/index.ts");
const MANAGE = source("supabase/functions/manage-telnyx-voice/index.ts");
const CLIENT = source("supabase/functions/_shared/telnyx-client.ts");
const between = (s: string, a: string, b: string) => s.slice(s.indexOf(a), s.indexOf(b, s.indexOf(a)));

describe("03 calls through Telnyx", () => {
  it("03.1 setup builds the profile, call app, browser connection and routes the number", () => {
    const s = between(MANAGE, "case 'setup': {", "case 'get-token': {");
    expect(s).toContain("Connect your Telnyx account and number first.");
    expect(s).toContain("Calling is already on. Turn it off first to set it up again.");
    expect(s).toContain("ensureOutboundVoiceProfile(");
    expect(s).toContain("voiceUrl: telnyxFnUrl(supabaseUrl, 'telnyx-voice', tenantId, token)");
    expect(s).toContain("statusCallback: telnyxFnUrl(supabaseUrl, 'telnyx-voice', tenantId, token, { step: 'status' })");
    expect(s).toContain("ensureCredentialConnection(");
    expect(s).toContain("setNumberVoiceConnection(apiKey, tenant.telnyx_phone_number_id, appId)");
    expect(s).toContain("twilio_voice_enabled: true");
  });

  it("03.2 get-token for every staff role that takes calls, one browser phone each", () => {
    expect(MANAGE).toContain("const CALL_ROLES = ['head_admin', 'admin', 'manager', 'ops'];");
    expect(MANAGE).toContain("const STAFF_ACTIONS = new Set(['get-token', 'get-status', 'ring-me', 'ringing-caller', 'log-outbound']);");
    const t = between(MANAGE, "case 'get-token': {", "case 'get-status': {");
    expect(t).toContain("await ensureCredential()");
    expect(t).toContain("expiresIn: 86400");
    expect(t).toContain("sipDomain:");
  });

  it("03.3 an incoming call rings browser phones and forwarding phones, never the business line", () => {
    const a = between(VOICE, "// ── A customer calling the business number", "function voicemailPrompt(");
    expect(a).toContain(".in('role', RING_ROLES)");
    expect(VOICE).toContain("const RING_ROLES = ['head_admin', 'admin', 'manager', 'ops'];");
    expect(a).toContain(".eq('is_super_admin', true).eq('is_active', true).in('id', credIds)");
    expect(a).toContain("`<Sip>sip:${escapeXml(c.sip_username)}@sip.telnyx.com</Sip>`");
    expect(a).toContain("!sameLine(tenant.forwarding_number, to || tenant.twilio_phone_number)");
    expect(a).toContain('timeout="30"');
    expect(a).toMatch(/direction: 'inbound',\s+status: 'ringing',/);
    expect(a).toContain("provider: 'telnyx',");
    expect(sameLine("+1 415 555 0142", "4155550142")).toBe(true);
  });

  it("03.4 business line: caller ID, whisper, ringback", () => {
    const a = between(VOICE, "// ── A customer calling the business number", "function voicemailPrompt(");
    expect(a).toContain("const businessLine = tenant.forwarding_caller_id_mode === 'business_line' && phones.length > 0;");
    expect(a).toContain("fn({ step: 'whisper', name: whisperName })");
    expect(a).toContain(`' answerOnBridge="true"'`);
    expect(VOICE).toContain("say(`Business call from ${name}. Connecting you now.`)");
    expect(MANAGE).toContain("case 'ringing-caller': {");
  });

  it("03.5 nobody answers: voicemail (120s) or the sorry message", () => {
    expect(VOICE).toContain('<Record maxLength="120" action="${escapeXml(saveUrl)}" playBeep="true" />');
    expect(VOICE).toContain("You've reached ${tenant.company_name || 'us'}. No one is available right now. Please leave a message after the beep.");
    const d = between(VOICE, "async function dialResult(", "/* ───────────────────────────── voicemail");
    expect(d).toContain("if (dialStatus === 'completed' || dialStatus === 'answered') return texml('');");
    expect(d).toContain("Sorry, no one is available to take your call right now.");
  });

  it("03.6 voicemail copied to storage and shown in the right inbox", () => {
    const v = between(VOICE, "async function voicemailSave(", "/* ───────────────────────────── call status");
    expect(v).toContain("supabase.storage.from('voicemails').upload(path, audio");
    expect(v).toContain(".from('voicemail_recordings').insert(");
    expect(v).toContain("call_log_id: callLog.id");
    expect(v).toMatch(/channel: 'voice',\s+metadata: meta,/);
    expect(v).toContain(".from('sms_unknown_messages').insert(");
    expect(isAllowedRecordingUrl("https://evil.example/x.mp3")).toBe(false);
  });

  it("03.7 calls out: only this company's browser phones, business number shown, logged", () => {
    const o = between(VOICE, "// ── A staff member calling out from the browser", "// ── A customer calling the business number");
    expect(o).toContain("await claimOutbound(supabase, tenantId, callSid, from, dest, tenant.twilio_phone_number, isPreview)");
    const c = between(VOICE, "async function claimOutbound(", "function voicemailPrompt(");
    expect(c).toContain(".eq('tenant_id', tenantId)\n    .eq('sip_username', user)");
    expect(c).toContain(".eq('to_number', dest)");
    expect(c).toContain("Date.now() - 120_000");
    expect(c).toContain(".eq('twilio_call_sid', pending[0].twilio_call_sid)");
    const biz = "+15125439684", cust = "+19152950901";
    expect(outboundDestination(biz, cust, biz)).toBe(cust);
    expect(outboundDestination(biz, `sip:${cust}@d247x.sip.telnyx.com`, biz)).toBe(cust);
    expect(outboundDestination(cust, biz, biz)).toBeNull();
    expect(outboundDestination("anonymous", biz, biz)).toBeNull();
    expect(o).toContain("This phone is not allowed to place calls.");
    expect(o).toContain('<Dial answerOnBridge="true" callerId="${escapeXml(tenant.twilio_phone_number)}"');
    expect(c).toMatch(/direction: 'outbound',\s+status: 'initiated',/);
    expect(numberFromSipUri("sip:+14155550142@d247x.sip.telnyx.com")).toBe("+14155550142");
    // 03.13: ringing until the customer picks up is the answerOnBridge above.
    expect(sipUser("sip:gencredXyZ@sip.telnyx.com")).toBe("gencredXyZ");
  });

  it("03.8 status updates the log and adds one voice-call message", () => {
    const s = between(VOICE, "async function status(", "/* ───────────────────────────── recordings");
    expect(s).toContain("if (callStatus === 'completed' && callLog.channel_id && callLog.status !== 'completed')");
    expect(s).toContain("content: `${label} voice call - ${formatDuration(durationSec)}`");
    expect(formatDuration(125)).toBe("2m 5s");
  });

  it("03.9 recording: consent, copy, transcript and summary", () => {
    expect(VOICE).toContain("say('This call may be recorded for quality and training purposes.')");
    expect(VOICE).toContain(' record="record-from-answer" recordingStatusCallback=');
    const r = VOICE.slice(VOICE.indexOf("async function recording("));
    expect(r).toContain("await transcribeAndSummarise(supabase, callLog, callSid, audio, durationSec);");
  });

  it("03.12 browser phones can be rung from the company's own Telnyx account", () => {
    expect(CLIENT).not.toContain("sip_uri_calling_preference: 'disabled'");
    expect(MANAGE).toContain("await allowBrowserRinging(apiKey, tenant.telnyx_credential_connection_id);");
  });

  it("03.10 ring-me, test-forward-call (confirm only) and preview with the token masked", () => {
    expect(MANAGE).toContain("to: `sip:${cred.sipUsername}@sip.telnyx.com`");
    expect(MANAGE).toContain("if (params.confirm !== true) return errorResponse('A real, billed call will be placed. Pass confirm: true to proceed.', 400);");
    expect(MANAGE).toContain(".replace(/([?&](?:amp;)?t=)[^&\"]+/g, '$1•••')");
    expect(MANAGE).toContain("liveVoiceUrl: liveVoiceUrl ? liveVoiceUrl.split('?')[0] : null,");
  });
});
