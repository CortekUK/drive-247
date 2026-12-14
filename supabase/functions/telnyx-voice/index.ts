// feat-023: every Telnyx call webhook for a v2 company, in one function.
//
// A company's TeXML application (created by manage-telnyx-voice `setup`) sends
// ALL of its calls here: real phones calling the business number AND staff
// calling out from the browser (the browser phone dials
// sip:+1XXXXXXXXXX@<company sip subdomain>.sip.telnyx.com, which reaches the
// same application). TeXML is Telnyx's Twilio-compatible call markup, so the
// answers below are the same <Dial>/<Record>/<Say> the Twilio handlers return.
//
//   ?step=            Twilio function it replaces     what it does
//   (none)            twilio-voice-inbound            customer calls in: ring every
//                     + twilio-voice-connect          staff browser + forwarding phones;
//                                                     or a staff call out: dial the customer
//   dial-result       twilio-voicemail-handler        nobody answered → voicemail / sorry
//   voicemail-save    twilio-voicemail-handler save   keep the voicemail, show it in the inbox
//   whisper           twilio-voice-whisper            "Business call from {name}" to a staff phone
//   status            twilio-voice-status             call log + "voice call - 2m 3s" message
//   recording         process-call-recording          keep the recording, transcript + summary
//   test-ring         twilio-voice-test-v2 (TwiML)    the "Ring me" test call's words
//
// Every URL carries ?tid=<tenant>&t=<the company's webhook token>; nothing runs
// without it (see _shared/telnyx-webhook-auth.ts). verify_jwt = false.
//
// Differences from Twilio, on purpose:
//   - Browser phones are dialled as <Sip>sip:{credential}@sip.telnyx.com</Sip>
//     (TeXML has no <Client>). Only staff who have opened the portal since
//     calling was turned on have a browser phone to ring.
//   - Super admins are rung only on a company whose calling they have used
//     (they then hold a browser phone for it). Twilio rang every super admin's
//     forwarding phone for every company's calls.
//   - Recording links from Telnyx expire ~10 minutes after the call, so the
//     file is copied to storage straight away, as Twilio's already was.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.57.4';
import { handleCors } from '../_shared/cors.ts';
import { authenticateTelnyxWebhook, parseParams } from '../_shared/telnyx-webhook-auth.ts';
import { escapeXml, isAllowedRecordingUrl, normalizeE164, telnyxFnUrl } from '../_shared/telnyx-client.ts';
import { getTelnyxSecrets } from '../_shared/telnyx-secrets.ts';
import { transcribeAndSummarise } from '../_shared/call-transcript.ts';
import { formatDuration, isTerminalStatus, outboundDestination, PENDING_CALL, sameLine, sipUser } from '../_shared/telnyx-pure.ts';

// deno-lint-ignore no-explicit-any
type Any = any;

const XML = '<?xml version="1.0" encoding="UTF-8"?>';
const texml = (body: string) => new Response(`${XML}<Response>${body}</Response>`, { status: 200, headers: { 'Content-Type': 'text/xml' } });
const say = (text: string) => `<Say>${escapeXml(text)}</Say>`;
const ok = () => new Response('OK', { status: 200 });
const NIL_UUID = '00000000-0000-0000-0000-000000000000';
const RING_ROLES = ['head_admin', 'admin', 'manager', 'ops'];

/** First present value among Twilio-style and snake_case parameter names. */
function pick(p: Record<string, string>, ...names: string[]): string {
  for (const n of names) if (p[n] !== undefined && p[n] !== '') return p[n];
  return '';
}

async function matchCustomer(supabase: Any, tenantId: string, phone: string): Promise<{ id: string | null; name: string | null }> {
  const n = normalizeE164(phone);
  const digits = n.replace('+', '');
  const { data: exact } = await supabase
    .from('customers')
    .select('id, name')
    .eq('tenant_id', tenantId)
    .or(`phone.eq.${n},phone.eq.${digits}`);
  if (exact?.length) return { id: exact[0].id, name: exact[0].name ?? null };
  const { data: all } = await supabase.from('customers').select('id, name, phone').eq('tenant_id', tenantId).not('phone', 'is', null);
  const hit = (all ?? []).find((c: Any) => {
    const d = String(c.phone ?? '').replace(/[^+\d]/g, '');
    return d === n || d === `+${digits}` || (digits.length >= 7 && d.endsWith(digits));
  });
  return hit ? { id: hit.id, name: hit.name ?? null } : { id: null, name: null };
}

async function channelFor(supabase: Any, tenantId: string, customerId: string | null): Promise<string | null> {
  if (!customerId) return null;
  const { data } = await supabase.from('chat_channels').select('id').eq('tenant_id', tenantId).eq('customer_id', customerId).maybeSingle();
  return data?.id ?? null;
}

Deno.serve(async (req) => {
  const cors = handleCors(req);
  if (cors) return cors;
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const supabase = createClient(supabaseUrl, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

  const raw = await req.text();
  const url = new URL(req.url);
  const step = url.searchParams.get('step') ?? '';

  // Preview: manage-telnyx-voice renders the answer for a pretend call, with the
  // service-role key (only another edge function has it). Nothing is logged.
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  const bearer = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const isPreview = url.searchParams.get('preview') === '1' && !!serviceKey && bearer === serviceKey;

  const auth = await authenticateTelnyxWebhook(supabase, req, raw, 'if-present');
  if (!auth.ok) {
    console.warn(`[telnyx-voice] refused (${step || 'answer'}): ${auth.reason}`);
    return new Response('Forbidden', { status: auth.status });
  }
  const tenantId = auth.tenantId;
  const token = auth.webhookToken;
  const p = parseParams(raw, req.headers.get('content-type'));
  const fn = (extra: Record<string, string> = {}) => telnyxFnUrl(supabaseUrl, 'telnyx-voice', tenantId, token, extra);

  try {
    switch (step) {
      case '':
      case 'answer':
        return await answer(supabase, tenantId, p, fn, isPreview, url.searchParams.get('previewName') ?? '');
      case 'dial-result':
        return await dialResult(supabase, tenantId, p, url, fn);
      case 'voicemail-save':
        return await voicemailSave(supabase, tenantId, p, url);
      case 'whisper': {
        const name = (url.searchParams.get('name') || 'an unknown caller').slice(0, 80);
        if (url.searchParams.get('test') === '1') {
          return texml(`${say(`Test call. Business call from ${name}. This is how a forwarded call reaches you. Goodbye.`)}<Hangup/>`);
        }
        return texml(say(`Business call from ${name}. Connecting you now.`));
      }
      case 'status':
        await status(supabase, tenantId, p);
        return ok();
      case 'recording':
        await recording(supabase, tenantId, p);
        return ok();
      case 'test-ring': {
        const text = (url.searchParams.get('say') || 'This is a test call from Drive247. Your calling is working.').slice(0, 300);
        return texml(`<Pause length="1"/>${say(text)}<Hangup/>`);
      }
      default:
        return texml(say('Goodbye.'));
    }
  } catch (e) {
    console.error(`[telnyx-voice] ${step || 'answer'} error:`, e instanceof Error ? e.message : e);
    if (step === 'status' || step === 'recording') return ok();
    return texml(say('An error occurred. Please try again later.'));
  }
});

/* ───────────────────────────── answering ───────────────────────────── */

async function answer(
  supabase: Any,
  tenantId: string,
  p: Record<string, string>,
  fn: (extra?: Record<string, string>) => string,
  isPreview: boolean,
  previewName: string,
): Promise<Response> {
  const callSid = pick(p, 'CallSid', 'call_sid', 'CallSidLegacy', 'CallControlId');
  const from = pick(p, 'From', 'from');
  const to = pick(p, 'To', 'to');

  const { data: tenant } = await supabase
    .from('tenants')
    .select(
      'id, company_name, twilio_phone_number, twilio_voice_enabled, call_forwarding_enabled, voicemail_enabled, voicemail_greeting_url, forwarding_number, call_recording_enabled, forwarding_caller_id_mode',
    )
    .eq('id', tenantId)
    .single();
  if (!tenant?.twilio_voice_enabled || !tenant.twilio_phone_number) {
    return texml(say('This number is not configured to receive calls.'));
  }

  const recordAttrs = tenant.call_recording_enabled
    ? ` record="record-from-answer" recordingStatusCallback="${escapeXml(fn({ step: 'recording' }))}" recordingStatusCallbackMethod="POST"`
    : '';
  const consentSay = tenant.call_recording_enabled ? say('This call may be recorded for quality and training purposes.') : '';

  // ── A staff member calling out from the browser ──────────────────────────
  const dest = outboundDestination(from, to, tenant.twilio_phone_number);
  if (!dest && /^sips?:/i.test(to)) return texml(say('No phone number specified.'));
  if (dest) {
    // The From of these calls is the business number, which anyone can fake, so it
    // proves nothing. The signed-in portal records each call first; no record, no call.
    const allowed = await claimOutbound(supabase, tenantId, callSid, from, dest, tenant.twilio_phone_number, isPreview);
    if (!allowed) {
      console.warn(`[telnyx-voice] outbound call with no staff record (${callSid}); refused`);
      return texml(say('This phone is not allowed to place calls.'));
    }
    // answerOnBridge: the staff member hears ringing, and the portal shows it, until
    // the customer picks up. Without it the portal says "connected" straight away.
    return texml(
      `${consentSay}<Dial answerOnBridge="true" callerId="${escapeXml(tenant.twilio_phone_number)}"${recordAttrs}><Number statusCallback="${escapeXml(fn({ step: 'status' }))}">${escapeXml(dest)}</Number></Dial>`,
    );
  }

  // ── A customer calling the business number ───────────────────────────────
  if (!from) return texml(say('Sorry, we could not process your call.'));
  const normalizedFrom = normalizeE164(from);
  const customer = await matchCustomer(supabase, tenantId, normalizedFrom);
  const customerName = isPreview && previewName ? previewName : customer.name;
  const channelId = await channelFor(supabase, tenantId, customer.id);

  // Browser phones: staff (and super admins) holding a browser phone for this company.
  const { data: creds } = await supabase
    .from('telnyx_voice_credentials')
    .select('app_user_id, sip_username')
    .eq('tenant_id', tenantId);
  const credIds = (creds ?? []).map((c: Any) => c.app_user_id);
  const { data: tenantUsers } = await supabase
    .from('app_users')
    .select('id, role, forwarding_number')
    .eq('tenant_id', tenantId)
    .in('role', RING_ROLES)
    .eq('is_active', true);
  const { data: supers } = credIds.length
    ? await supabase.from('app_users').select('id, role, forwarding_number').eq('is_super_admin', true).eq('is_active', true).in('id', credIds)
    : { data: [] };
  const people: Any[] = [...(tenantUsers ?? []), ...(supers ?? [])];
  const ringable = new Set(people.map((u) => u.id));
  const sipLegs = (creds ?? [])
    .filter((c: Any) => ringable.has(c.app_user_id))
    .map((c: Any) => `<Sip>sip:${escapeXml(c.sip_username)}@sip.telnyx.com</Sip>`);

  // Forwarding phones.
  const phones: string[] = [];
  if (tenant.call_forwarding_enabled) {
    if (tenant.forwarding_number && !sameLine(tenant.forwarding_number, to || tenant.twilio_phone_number)) phones.push(tenant.forwarding_number);
    for (const u of people) {
      if (u.forwarding_number && !sameLine(u.forwarding_number, to || tenant.twilio_phone_number) && !phones.includes(u.forwarding_number)) {
        phones.push(u.forwarding_number);
      }
    }
  }
  const businessLine = tenant.forwarding_caller_id_mode === 'business_line' && phones.length > 0;
  const whisperName = customerName || normalizedFrom || 'an unknown number';
  const statusUrl = escapeXml(fn({ step: 'status' }));
  const numberLegs = phones.map((n) => {
    const urlAttr = businessLine ? ` url="${escapeXml(fn({ step: 'whisper', name: whisperName }))}"` : '';
    return `<Number${urlAttr} statusCallback="${statusUrl}">${escapeXml(normalizeE164(n))}</Number>`;
  });

  const ctx = {
    step: 'dial-result',
    callSid,
    from: normalizedFrom,
    to: to || tenant.twilio_phone_number,
    customerId: customer.id ?? '',
    channelId: channelId ?? '',
  };

  if (sipLegs.length === 0 && numberLegs.length === 0) {
    if (tenant.voicemail_enabled) return texml(voicemailPrompt(tenant, fn({ ...ctx, step: 'voicemail-save' })));
    return texml(say('Sorry, no one is available to take your call right now. Please try again later.'));
  }

  if (!isPreview) {
    const { error } = await supabase.from('call_logs').insert({
      tenant_id: tenantId,
      customer_id: customer.id,
      channel_id: channelId,
      caller_type: 'customer',
      caller_id: customer.id,
      direction: 'inbound',
      status: 'ringing',
      twilio_call_sid: callSid,
      from_number: normalizedFrom,
      to_number: to || tenant.twilio_phone_number,
      started_at: new Date().toISOString(),
      provider: 'telnyx',
    });
    if (error) console.error('[telnyx-voice] inbound log failed:', error.message);
  }

  const callerIdAttr = businessLine ? ` callerId="${escapeXml(normalizeE164(tenant.twilio_phone_number))}"` : '';
  const answerAttr = businessLine ? ' answerOnBridge="true"' : '';
  const action = escapeXml(fn(ctx));
  const tail = tenant.voicemail_enabled ? '' : say('Sorry, no one is available to take your call right now. Please try again later.');
  console.log(`[telnyx-voice] ringing ${sipLegs.length} browsers + ${numberLegs.length} phones for ${tenant.company_name}`);
  return texml(
    `${consentSay}<Dial${answerAttr}${callerIdAttr} timeout="30" action="${action}"${recordAttrs}>${sipLegs.join('')}${numberLegs.join('')}</Dial>${tail}`,
  );
}

/**
 * True when a signed-in staff member of this company is placing this call.
 * Either the portal recorded it in the last 2 minutes (log-outbound), and that
 * record now takes the call's id so it works once; or the caller is one of the
 * company's own browser phones.
 */
async function claimOutbound(
  supabase: Any,
  tenantId: string,
  callSid: string,
  from: string,
  dest: string,
  business: string,
  isPreview: boolean,
): Promise<boolean> {
  // Telnyx asking again about a call already let through.
  const { data: seen } = await supabase
    .from('call_logs')
    .select('id')
    .eq('tenant_id', tenantId)
    .eq('twilio_call_sid', callSid)
    .eq('direction', 'outbound')
    .limit(1);
  if (callSid && seen?.length) return true;

  const { data: pending } = await supabase
    .from('call_logs')
    .select('id, twilio_call_sid')
    .eq('tenant_id', tenantId)
    .eq('direction', 'outbound')
    .eq('status', 'initiated')
    .eq('to_number', dest)
    .like('twilio_call_sid', `${PENDING_CALL}%`)
    .gte('started_at', new Date(Date.now() - 120_000).toISOString())
    .order('started_at', { ascending: false })
    .limit(1);
  if (callSid && pending?.length) {
    const { data: claimed } = await supabase
      .from('call_logs')
      .update({ twilio_call_sid: callSid })
      .eq('id', pending[0].id)
      .eq('twilio_call_sid', pending[0].twilio_call_sid)
      .select('id');
    if (claimed?.length) return true;
  }

  const user = sipUser(from);
  if (!user) return false;
  const { data: cred } = await supabase
    .from('telnyx_voice_credentials')
    .select('app_user_id')
    .eq('tenant_id', tenantId)
    .eq('sip_username', user)
    .maybeSingle();
  if (!cred) return false;
  if (!isPreview) {
    const customer = await matchCustomer(supabase, tenantId, dest);
    const { error } = await supabase.from('call_logs').insert({
      tenant_id: tenantId,
      customer_id: customer.id,
      channel_id: await channelFor(supabase, tenantId, customer.id),
      caller_type: 'tenant',
      caller_id: cred.app_user_id,
      direction: 'outbound',
      status: 'initiated',
      twilio_call_sid: callSid,
      from_number: business,
      to_number: dest,
      started_at: new Date().toISOString(),
      provider: 'telnyx',
    });
    if (error) console.error('[telnyx-voice] outbound log failed:', error.message);
  }
  return true;
}

function voicemailPrompt(tenant: Any, saveUrl: string): string {
  const greeting = tenant.voicemail_greeting_url
    ? `<Play>${escapeXml(tenant.voicemail_greeting_url)}</Play>`
    : say(`You've reached ${tenant.company_name || 'us'}. No one is available right now. Please leave a message after the beep.`);
  return `${greeting}<Record maxLength="120" action="${escapeXml(saveUrl)}" playBeep="true" />${say('We did not receive your message. Goodbye.')}`;
}

/* ───────────────────────────── nobody answered ───────────────────────────── */

async function dialResult(
  supabase: Any,
  tenantId: string,
  p: Record<string, string>,
  url: URL,
  fn: (extra?: Record<string, string>) => string,
): Promise<Response> {
  const dialStatus = pick(p, 'DialCallStatus', 'dial_call_status').toLowerCase();
  if (dialStatus === 'completed' || dialStatus === 'answered') return texml('');

  const { data: tenant } = await supabase
    .from('tenants')
    .select('company_name, voicemail_enabled, voicemail_greeting_url')
    .eq('id', tenantId)
    .single();
  if (!tenant?.voicemail_enabled) {
    return texml(say('Sorry, no one is available to take your call right now. Please try again later.'));
  }
  const ctx: Record<string, string> = { step: 'voicemail-save' };
  for (const k of ['callSid', 'from', 'to', 'customerId', 'channelId']) ctx[k] = url.searchParams.get(k) ?? '';
  return texml(voicemailPrompt(tenant, fn(ctx)));
}

/* ───────────────────────────── voicemail ───────────────────────────── */

async function downloadRecording(supabase: Any, tenantId: string, recordingUrl: string): Promise<Blob | null> {
  if (!isAllowedRecordingUrl(recordingUrl)) {
    console.error(`[telnyx-voice] refusing recording URL on an unexpected host`);
    return null;
  }
  let res = await fetch(recordingUrl);
  // Telnyx-hosted links (not pre-signed storage) may want the company's key.
  if (!res.ok && (res.status === 401 || res.status === 403) && new URL(recordingUrl).hostname.endsWith('telnyx.com')) {
    const { apiKey } = await getTelnyxSecrets(supabase, tenantId);
    if (apiKey) res = await fetch(recordingUrl, { headers: { Authorization: `Bearer ${apiKey}` } });
  }
  if (!res.ok) {
    console.error(`[telnyx-voice] recording download failed: ${res.status}`);
    return null;
  }
  return await res.blob();
}

async function voicemailSave(supabase: Any, tenantId: string, p: Record<string, string>, url: URL): Promise<Response> {
  const recordingUrl = pick(p, 'RecordingUrl', 'recording_url', 'PublicRecordingUrl');
  const recordingSid = pick(p, 'RecordingSid', 'recording_sid', 'RecordingId') || `vm-${Date.now()}`;
  const durationSec = parseInt(pick(p, 'RecordingDuration', 'recording_duration') || '0', 10) || 0;
  const callSid = url.searchParams.get('callSid') || pick(p, 'CallSid', 'call_sid');
  const from = url.searchParams.get('from') || normalizeE164(pick(p, 'From', 'from'));
  const to = url.searchParams.get('to') || pick(p, 'To', 'to');
  const customerId = url.searchParams.get('customerId') || null;
  const channelId = url.searchParams.get('channelId') || null;
  const thanks = texml(say('Thank you for your message. Goodbye.'));

  if (!recordingUrl) return texml(say('We did not receive your message. Goodbye.'));

  // Telnyx links expire in minutes: keep our own copy.
  let finalUrl = recordingUrl;
  const audio = await downloadRecording(supabase, tenantId, recordingUrl);
  if (!audio) return thanks;
  const path = `${tenantId}/vm-${recordingSid}.mp3`;
  const { error: upErr } = await supabase.storage.from('voicemails').upload(path, audio, { contentType: 'audio/mpeg', upsert: true });
  if (!upErr) {
    const { data } = supabase.storage.from('voicemails').getPublicUrl(path);
    if (data?.publicUrl) finalUrl = data.publicUrl;
  } else {
    console.warn('[telnyx-voice] voicemail upload failed:', upErr.message);
  }

  const { data: callLog } = callSid
    ? await supabase.from('call_logs').select('id').eq('twilio_call_sid', callSid).eq('tenant_id', tenantId).maybeSingle()
    : { data: null };
  const { error: vmErr } = await supabase.from('voicemail_recordings').insert({
    tenant_id: tenantId,
    customer_id: customerId,
    channel_id: channelId,
    twilio_call_sid: callSid || null,
    twilio_recording_sid: recordingSid,
    recording_url: finalUrl,
    duration_seconds: durationSec,
    from_number: from || null,
    to_number: to || null,
    ...(callLog ? { call_log_id: callLog.id } : {}),
  });
  if (vmErr) console.error('[telnyx-voice] voicemail save failed:', vmErr.message);

  const meta = {
    type: 'voicemail',
    recording_url: finalUrl,
    recording_sid: recordingSid,
    duration_seconds: durationSec,
    call_sid: callSid,
    from_number: from,
  };
  const now = new Date().toISOString();
  const content = `Voicemail received (${formatDuration(durationSec)})`;

  if (channelId) {
    const { error } = await supabase.from('chat_channel_messages').insert({
      channel_id: channelId,
      sender_type: 'customer',
      sender_id: customerId || NIL_UUID,
      content,
      channel: 'voice',
      metadata: meta,
    });
    if (!error) {
      await supabase.from('chat_channels').update({ last_message_at: now, last_channel: 'voice', updated_at: now }).eq('id', channelId);
    }
    return thanks;
  }

  const vmFrom = from || 'unknown';
  const { data: thread } = await supabase
    .from('sms_unknown_threads')
    .select('id, message_count')
    .eq('tenant_id', tenantId)
    .eq('phone_number', vmFrom)
    .maybeSingle();
  let threadId: string | null = thread?.id ?? null;
  if (threadId) {
    await supabase
      .from('sms_unknown_threads')
      .update({ last_message_at: now, message_count: (thread?.message_count || 0) + 1 })
      .eq('id', threadId);
  } else {
    const { data: created } = await supabase
      .from('sms_unknown_threads')
      .insert({ tenant_id: tenantId, phone_number: vmFrom, last_message_at: now, message_count: 1 })
      .select('id')
      .single();
    threadId = created?.id ?? null;
  }
  if (threadId) {
    await supabase.from('sms_unknown_messages').insert({
      thread_id: threadId,
      direction: 'inbound',
      channel: 'voice',
      content,
      external_id: recordingSid,
      external_status: 'delivered',
      metadata: { ...meta, from_number: vmFrom },
    });
  }
  return thanks;
}

/* ───────────────────────────── call status ───────────────────────────── */

async function status(supabase: Any, tenantId: string, p: Record<string, string>): Promise<void> {
  const callSid = pick(p, 'CallSid', 'call_sid', 'CallSidLegacy');
  const callStatus = pick(p, 'CallStatus', 'call_status').toLowerCase();
  const durationRaw = pick(p, 'CallDuration', 'call_duration', 'Duration');
  if (!callSid || !callStatus) return;
  console.log(`[telnyx-voice] status ${callSid}: ${callStatus} ${durationRaw || ''}`);

  const { data: callLog } = await supabase
    .from('call_logs')
    .select('id, customer_id, channel_id, caller_id, direction, from_number, to_number, status')
    .eq('twilio_call_sid', callSid)
    .eq('tenant_id', tenantId)
    .maybeSingle();

  // A forwarded/browser leg has its own id and no log of its own; ignore it, as
  // the parent call's status carries the outcome.
  if (!callLog) return;

  const update: Record<string, unknown> = { status: callStatus };
  if (durationRaw) update.duration_seconds = parseInt(durationRaw, 10) || 0;
  if (isTerminalStatus(callStatus)) update.ended_at = new Date().toISOString();
  await supabase.from('call_logs').update(update).eq('id', callLog.id);

  // One "voice call" message per finished call (Telnyx may report twice).
  if (callStatus === 'completed' && callLog.channel_id && callLog.status !== 'completed') {
    const durationSec = durationRaw ? parseInt(durationRaw, 10) || 0 : 0;
    const label = callLog.direction === 'inbound' ? 'Inbound' : 'Outbound';
    const { error } = await supabase.from('chat_channel_messages').insert({
      channel_id: callLog.channel_id,
      sender_type: callLog.direction === 'inbound' ? 'customer' : 'tenant',
      sender_id: callLog.direction === 'inbound' ? callLog.customer_id || NIL_UUID : callLog.caller_id || NIL_UUID,
      content: `${label} voice call - ${formatDuration(durationSec)}`,
      channel: 'voice',
      metadata: {
        type: 'voice_call',
        call_sid: callSid,
        direction: callLog.direction,
        duration_seconds: durationSec,
        status: callStatus,
        from_number: callLog.from_number,
        to_number: callLog.to_number,
      },
    });
    if (!error) {
      const now = new Date().toISOString();
      await supabase.from('chat_channels').update({ last_message_at: now, last_channel: 'voice', updated_at: now }).eq('id', callLog.channel_id);
    }
  }
}

/* ───────────────────────────── recordings ───────────────────────────── */

async function recording(supabase: Any, tenantId: string, p: Record<string, string>): Promise<void> {
  const state = pick(p, 'RecordingStatus', 'recording_status').toLowerCase();
  if (state && state !== 'completed') return;
  const callSid = pick(p, 'CallSid', 'call_sid');
  const recordingUrl = pick(p, 'RecordingUrl', 'recording_url', 'PublicRecordingUrl');
  const recordingSid = pick(p, 'RecordingSid', 'recording_sid', 'RecordingId');
  const durationSec = parseInt(pick(p, 'RecordingDuration', 'recording_duration') || '0', 10) || 0;
  if (!callSid || !recordingUrl) {
    console.warn('[telnyx-voice] recording callback without CallSid/RecordingUrl; keys:', Object.keys(p).join(','));
    return;
  }

  const { data: callLog } = await supabase
    .from('call_logs')
    .select('id, tenant_id, channel_id, direction')
    .eq('twilio_call_sid', callSid)
    .eq('tenant_id', tenantId)
    .maybeSingle();
  if (!callLog) {
    console.warn(`[telnyx-voice] no call log for recording of ${callSid}`);
    return;
  }

  const audio = await downloadRecording(supabase, tenantId, recordingUrl);
  if (!audio) return;
  let publicUrl = recordingUrl;
  const path = `${tenantId}/${callSid.replace(/[^\w-]/g, '')}.mp3`;
  const { error: upErr } = await supabase.storage.from('voicemails').upload(path, audio, { contentType: 'audio/mpeg', upsert: true });
  if (!upErr) {
    const { data } = supabase.storage.from('voicemails').getPublicUrl(path);
    if (data?.publicUrl) publicUrl = data.publicUrl;
  }
  await supabase.from('call_logs').update({ recording_url: publicUrl, recording_sid: recordingSid || null }).eq('id', callLog.id);

  await transcribeAndSummarise(supabase, callLog, callSid, audio, durationSec);
}
