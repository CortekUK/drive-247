// feat-023: calling settings for a company on Telnyx (every company once it connects Telnyx).
//
// Same actions and the same reply shapes as manage-twilio-voice (which stays,
// untouched, for v1), so the portal's calling screens and browser phone work
// with either:
//   setup | get-token | get-status | disable | update-forwarding |
//   set-forwarding-number | preview-forward-call | test-forward-call
// plus two Telnyx-only actions:
//   ring-me         ring the caller's own browser phone (was twilio-voice-test-v2)
//   ringing-caller  the real caller of the newest ringing call (browser phones
//                   see the business number when "show business line" is on)
//   log-outbound    record a call the staff member is about to place. telnyx-voice
//                   dials out only for a call recorded here (see claimOutbound)
//
// What `setup` builds on the company's own Telnyx account (Telnyx bills them):
//   outbound voice profile  → lets calls go out to US/CA/GB numbers
//   TeXML application       → answers the business number; voice_url = telnyx-voice
//   credential connection   → the browser phones register on it; one telephony
//                             credential per staff member, made on first use
//   the number              → its calls routed to the TeXML application
//
// ⚠️ ISOLATION: the caller's own tenant; a super admin names one. Settings
// changes need head_admin/admin; get-token, ring-me and ringing-caller are for
// any staff member who can take calls (head_admin/admin/manager/ops).
// ⚠️ Refused (409) for a company still on its old Twilio connection.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.57.4';
import { handleCors, jsonResponse, errorResponse } from '../_shared/cors.ts';
import {
  allowBrowserRinging,
  createTelephonyCredential,
  deleteQuietly,
  ensureCredentialConnection,
  ensureOutboundVoiceProfile,
  ensureTexmlApp,
  findOwnedNumber,
  newSipSubdomain,
  normalizeE164,
  placeTexmlCall,
  readTexmlVoiceUrl,
  setNumberVoiceConnection,
  telephonyCredentialToken,
  telnyxFnUrl,
  TelnyxError,
} from '../_shared/telnyx-client.ts';
import { ensureWebhookToken, getTelnyxSecrets } from '../_shared/telnyx-secrets.ts';
import { commsProvider, PENDING_CALL } from '../_shared/telnyx-pure.ts';

const CALL_ROLES = ['head_admin', 'admin', 'manager', 'ops'];
const STAFF_ACTIONS = new Set(['get-token', 'get-status', 'ring-me', 'ringing-caller', 'log-outbound']);

/** 'texml' (default): browser calls go through the TeXML app, so they are logged and can be recorded. */
const OUTBOUND_ROUTE = (Deno.env.get('TELNYX_OUTBOUND_ROUTE') ?? 'texml') === 'direct' ? 'direct' : 'texml';

function sameLine(a: string | null | undefined, b: string | null | undefined): boolean {
  const x = String(a ?? '').replace(/[^\d]/g, '');
  const y = String(b ?? '').replace(/[^\d]/g, '');
  if (!x || !y) return false;
  return x === y || x.endsWith(y) || y.endsWith(x);
}

Deno.serve(async (req) => {
  const cors = handleCors(req);
  if (cors) return cors;

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) return errorResponse('Missing authorization', 401);

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, serviceKey);

    const { data: { user }, error: authError } = await supabase.auth.getUser(authHeader.replace('Bearer ', ''));
    if (authError || !user) return errorResponse('Unauthorized', 401);

    const { data: appUser } = await supabase
      .from('app_users')
      .select('id, tenant_id, role, is_super_admin, name, is_active')
      .eq('auth_user_id', user.id)
      .maybeSingle();
    if (!appUser || appUser.is_active === false) return errorResponse('User not found', 403);

    const { action, tenantId: bodyTenantId, ...params } = await req.json();

    let tenantId: string | null = appUser.tenant_id;
    if (!tenantId) {
      if (appUser.is_super_admin && typeof bodyTenantId === 'string') tenantId = bodyTenantId;
      else return errorResponse(appUser.is_super_admin ? 'Super admins must specify a tenantId' : 'User not associated with a tenant', 403);
    }

    const isManager = appUser.is_super_admin || ['head_admin', 'admin'].includes(appUser.role);
    const canTakeCalls = appUser.is_super_admin || CALL_ROLES.includes(appUser.role);
    if (STAFF_ACTIONS.has(action) ? !canTakeCalls : !isManager) {
      return errorResponse(`Role "${appUser.role}" cannot do this. Requires ${STAFF_ACTIONS.has(action) ? 'a staff role that takes calls' : 'head_admin or admin'}.`, 403);
    }

    const { data: tenant, error: tErr } = await supabase
      .from('tenants')
      .select(
        'id, company_name, twilio_account_sid, telnyx_account_label, twilio_phone_number, integration_twilio_sms, twilio_voice_enabled, twilio_voice_webhook_configured, call_forwarding_enabled, voicemail_enabled, voicemail_greeting_url, forwarding_number, call_recording_enabled, forwarding_caller_id_mode, telnyx_phone_number_id, telnyx_texml_app_id, telnyx_credential_connection_id, telnyx_outbound_voice_profile_id, telnyx_sip_subdomain',
      )
      .eq('id', tenantId)
      .single();
    if (tErr || !tenant) return errorResponse('Failed to fetch tenant config', 500);
    // A company still on its old Twilio connection calls through Twilio until it connects Telnyx.
    if (commsProvider(tenant) === 'twilio') return errorResponse('This company still uses Twilio. Connect Telnyx Messages first, then turn calling on here.', 409);

    const secrets = await getTelnyxSecrets(supabase, tenantId);
    const apiKey = secrets.apiKey;

    /** The caller's browser phone for this company, made on first use. */
    const ensureCredential = async (): Promise<{ id: string; sipUsername: string }> => {
      const { data: existing } = await supabase
        .from('telnyx_voice_credentials')
        .select('credential_id, sip_username, connection_id')
        .eq('tenant_id', tenantId)
        .eq('app_user_id', appUser.id)
        .maybeSingle();
      if (existing && existing.connection_id === tenant.telnyx_credential_connection_id) {
        return { id: existing.credential_id, sipUsername: existing.sip_username };
      }
      if (existing) await deleteQuietly(apiKey, `/telephony_credentials/${existing.credential_id}`);
      const made = await createTelephonyCredential(apiKey, tenant.telnyx_credential_connection_id!, `drive247-${appUser.id.slice(0, 8)}`);
      const { error } = await supabase.from('telnyx_voice_credentials').upsert({
        tenant_id: tenantId,
        app_user_id: appUser.id,
        credential_id: made.id,
        sip_username: made.sipUsername,
        connection_id: tenant.telnyx_credential_connection_id,
      });
      if (error) throw new Error(`Could not save the browser phone: ${error.message}`);
      // Telnyx needs a moment before a brand-new credential can mint a token.
      await new Promise((r) => setTimeout(r, 5000));
      return made;
    };

    switch (action) {
      case 'setup': {
        if (!apiKey || !tenant.integration_twilio_sms || !tenant.twilio_phone_number) {
          return errorResponse('Connect your Telnyx account and number first.', 400);
        }
        if (!tenant.telnyx_phone_number_id) return errorResponse('Telnyx number not found. Pick the number again.', 400);
        if (tenant.twilio_voice_enabled && tenant.telnyx_texml_app_id) {
          return errorResponse('Calling is already on. Turn it off first to set it up again.', 400);
        }

        const token = await ensureWebhookToken(supabase, tenantId);
        const label = `Drive247 – ${tenant.company_name ?? 'calls'}`.slice(0, 60);
        const sipSubdomain = tenant.telnyx_sip_subdomain || newSipSubdomain(tenantId);
        const ovp = await ensureOutboundVoiceProfile(apiKey, tenant.telnyx_outbound_voice_profile_id ?? null, label);
        const appId = await ensureTexmlApp(apiKey, tenant.telnyx_texml_app_id ?? null, {
          name: label,
          voiceUrl: telnyxFnUrl(supabaseUrl, 'telnyx-voice', tenantId, token),
          statusCallback: telnyxFnUrl(supabaseUrl, 'telnyx-voice', tenantId, token, { step: 'status' }),
          outboundVoiceProfileId: ovp,
          sipSubdomain,
        });
        const connId = await ensureCredentialConnection(apiKey, tenant.telnyx_credential_connection_id ?? null, `${label} – browser`, ovp);
        await setNumberVoiceConnection(apiKey, tenant.telnyx_phone_number_id, appId);

        const { error } = await supabase
          .from('tenants')
          .update({
            telnyx_outbound_voice_profile_id: ovp,
            telnyx_texml_app_id: appId,
            telnyx_credential_connection_id: connId,
            telnyx_sip_subdomain: sipSubdomain,
            twilio_voice_enabled: true,
            twilio_voice_webhook_configured: true,
          } as never)
          .eq('id', tenantId);
        if (error) return errorResponse(`Failed to save voice config: ${error.message}`, 500);
        return jsonResponse({ success: true, twimlAppSid: appId, apiKeySid: connId, voiceEnabled: true, provider: 'telnyx' });
      }

      case 'get-token': {
        if (!tenant.twilio_voice_enabled || !tenant.telnyx_credential_connection_id || !apiKey) {
          return errorResponse('Voice is not enabled for this tenant. Run setup first.', 400);
        }
        try {
          await allowBrowserRinging(apiKey, tenant.telnyx_credential_connection_id);
        } catch (e) {
          // Calls out still work without it, so never refuse the login for this.
          console.error('[manage-telnyx-voice] could not allow browser ringing:', e instanceof Error ? e.message : e);
        }
        let cred = await ensureCredential();
        let jwt: string;
        try {
          jwt = await telephonyCredentialToken(apiKey, cred.id);
        } catch (e) {
          // The credential was deleted on Telnyx's side: make a new one, once.
          if (e instanceof TelnyxError && e.status === 404) {
            await supabase.from('telnyx_voice_credentials').delete().eq('tenant_id', tenantId).eq('app_user_id', appUser.id);
            cred = await ensureCredential();
            jwt = await telephonyCredentialToken(apiKey, cred.id);
          } else {
            throw e;
          }
        }
        return jsonResponse({
          token: jwt,
          identity: cred.sipUsername,
          expiresIn: 86400,
          provider: 'telnyx',
          outboundRoute: OUTBOUND_ROUTE,
          sipDomain: tenant.telnyx_sip_subdomain ? `${tenant.telnyx_sip_subdomain}.sip.telnyx.com` : null,
          callerNumber: tenant.twilio_phone_number,
        });
      }

      case 'get-status': {
        const { data: users } = await supabase
          .from('app_users')
          .select('id, name, role, forwarding_number')
          .eq('tenant_id', tenantId)
          .in('role', CALL_ROLES)
          .eq('is_active', true);

        const expectedVoiceUrl = secrets.webhookToken ? telnyxFnUrl(supabaseUrl, 'telnyx-voice', tenantId, secrets.webhookToken) : null;
        let liveVoiceUrl: string | null = null;
        let voiceWebhookMatches: boolean | null = null;
        if (apiKey && tenant.telnyx_texml_app_id && tenant.twilio_phone_number) {
          try {
            liveVoiceUrl = await readTexmlVoiceUrl(apiKey, tenant.telnyx_texml_app_id);
            const n = await findOwnedNumber(apiKey, tenant.twilio_phone_number);
            if (liveVoiceUrl !== null && n) {
              voiceWebhookMatches = liveVoiceUrl === expectedVoiceUrl && n.connectionId === tenant.telnyx_texml_app_id;
            }
          } catch (e) {
            console.warn('[manage-telnyx-voice] could not read live voice routing:', e instanceof Error ? e.message : e);
          }
        }
        return jsonResponse({
          provider: 'telnyx',
          outboundRoute: OUTBOUND_ROUTE,
          voiceEnabled: tenant.twilio_voice_enabled || false,
          twimlAppSid: tenant.telnyx_texml_app_id || null,
          apiKeyConfigured: !!tenant.telnyx_credential_connection_id,
          webhookConfigured: voiceWebhookMatches ?? (tenant.twilio_voice_webhook_configured || false),
          voiceWebhookMatches,
          // The live URL carries the company's secret token: never send it to a browser.
          liveVoiceUrl: liveVoiceUrl ? liveVoiceUrl.split('?')[0] : null,
          expectedVoiceUrl: `${supabaseUrl}/functions/v1/telnyx-voice`,
          phoneNumber: tenant.twilio_phone_number || null,
          callForwardingEnabled: tenant.call_forwarding_enabled || false,
          voicemailEnabled: tenant.voicemail_enabled || false,
          voicemailGreetingUrl: tenant.voicemail_greeting_url || null,
          forwardingNumber: tenant.forwarding_number || null,
          callRecordingEnabled: tenant.call_recording_enabled || false,
          forwardingCallerIdMode: tenant.forwarding_caller_id_mode || 'caller',
          forwardingUsers: (users || []).map((u: { id: string; name: string | null; role: string; forwarding_number: string | null }) => ({
            id: u.id,
            name: u.name,
            role: u.role,
            forwardingNumber: u.forwarding_number || null,
          })),
        });
      }

      case 'disable': {
        if (apiKey) {
          if (tenant.telnyx_phone_number_id) {
            try {
              await setNumberVoiceConnection(apiKey, tenant.telnyx_phone_number_id, null);
            } catch (e) {
              console.warn('[manage-telnyx-voice] could not clear number routing:', e instanceof Error ? e.message : e);
            }
          }
          const { data: creds } = await supabase.from('telnyx_voice_credentials').select('credential_id').eq('tenant_id', tenantId);
          for (const c of creds ?? []) await deleteQuietly(apiKey, `/telephony_credentials/${c.credential_id}`);
          if (tenant.telnyx_texml_app_id) await deleteQuietly(apiKey, `/texml_applications/${tenant.telnyx_texml_app_id}`);
          if (tenant.telnyx_credential_connection_id) await deleteQuietly(apiKey, `/credential_connections/${tenant.telnyx_credential_connection_id}`);
          if (tenant.telnyx_outbound_voice_profile_id) await deleteQuietly(apiKey, `/outbound_voice_profiles/${tenant.telnyx_outbound_voice_profile_id}`);
        }
        await supabase.from('telnyx_voice_credentials').delete().eq('tenant_id', tenantId);
        const { error } = await supabase
          .from('tenants')
          .update({
            telnyx_texml_app_id: null,
            telnyx_credential_connection_id: null,
            telnyx_outbound_voice_profile_id: null,
            twilio_voice_enabled: false,
            twilio_voice_webhook_configured: false,
          } as never)
          .eq('id', tenantId);
        if (error) return errorResponse(`Failed to clear voice config: ${error.message}`, 500);
        return jsonResponse({ success: true, voiceEnabled: false });
      }

      case 'update-forwarding': {
        const update: Record<string, unknown> = {};
        if (typeof params.callForwardingEnabled === 'boolean') update.call_forwarding_enabled = params.callForwardingEnabled;
        if (typeof params.voicemailEnabled === 'boolean') update.voicemail_enabled = params.voicemailEnabled;
        if (typeof params.callRecordingEnabled === 'boolean') update.call_recording_enabled = params.callRecordingEnabled;
        if (params.forwardingCallerIdMode === 'caller' || params.forwardingCallerIdMode === 'business_line') {
          update.forwarding_caller_id_mode = params.forwardingCallerIdMode;
        }
        if (params.voicemailGreetingUrl !== undefined) {
          const prefix = `${supabaseUrl}/storage/v1/object/public/voice-greetings/${tenantId}/`;
          const greeting = typeof params.voicemailGreetingUrl === 'string' ? params.voicemailGreetingUrl.trim() : '';
          if (greeting && (!greeting.startsWith(prefix) || /["'<>&\s]/.test(greeting.slice(prefix.length)))) {
            return errorResponse('Voicemail greeting must be a file uploaded from this page.', 400);
          }
          update.voicemail_greeting_url = greeting || null;
        }
        if (params.forwardingNumber !== undefined) {
          if (params.forwardingNumber && sameLine(params.forwardingNumber, tenant.twilio_phone_number)) {
            return errorResponse('Forwarding number cannot be the same as your business number — this would create a call loop.', 400);
          }
          update.forwarding_number = params.forwardingNumber || null;
        }
        if (Object.keys(update).length === 0) return errorResponse('No fields to update', 400);
        const { error } = await supabase.from('tenants').update(update as never).eq('id', tenantId);
        if (error) return errorResponse(`Failed to update forwarding settings: ${error.message}`, 500);
        return jsonResponse({ success: true, ...update });
      }

      case 'set-forwarding-number': {
        const { userId, forwardingNumber } = params;
        if (!userId) return errorResponse('userId is required', 400);
        if (forwardingNumber && sameLine(forwardingNumber, tenant.twilio_phone_number)) {
          return errorResponse('Forwarding number cannot be the same as your business number — this would create a call loop.', 400);
        }
        const { data: target } = await supabase.from('app_users').select('id, tenant_id').eq('id', userId).maybeSingle();
        if (!target) return errorResponse('User not found', 404);
        if (target.tenant_id !== tenantId) return errorResponse('Cannot set forwarding number for users in other tenants', 403);
        const { error } = await supabase.from('app_users').update({ forwarding_number: forwardingNumber || null }).eq('id', userId);
        if (error) return errorResponse(`Failed to set forwarding number: ${error.message}`, 500);
        return jsonResponse({ success: true, userId, forwardingNumber: forwardingNumber || null });
      }

      case 'preview-forward-call': {
        if (!tenant.twilio_phone_number) return errorResponse('No business number is connected.', 400);
        if (!secrets.webhookToken) return errorResponse('Connect Telnyx first.', 400);
        const fromNumber = String(params.fromNumber || '+15550000000');
        const callerName = String(params.callerName || 'Test Customer');
        const form = new URLSearchParams({ CallSid: 'PREVIEW', From: fromNumber, To: tenant.twilio_phone_number });
        const res = await fetch(
          telnyxFnUrl(supabaseUrl, 'telnyx-voice', tenantId, secrets.webhookToken, { preview: '1', previewName: callerName }),
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded', Authorization: `Bearer ${serviceKey}` },
            body: form.toString(),
          },
        );
        if (!res.ok) return errorResponse(`Preview render failed (telnyx-voice returned ${res.status})`, 502);
        // The rendered TeXML carries the webhook token in its URLs: mask it.
        const twiml = (await res.text()).replace(/([?&](?:amp;)?t=)[^&"]+/g, '$1•••');
        return jsonResponse({
          success: true,
          twiml,
          twilioPhoneNumber: tenant.twilio_phone_number,
          callForwardingEnabled: tenant.call_forwarding_enabled || false,
          forwardingCallerIdMode: tenant.forwarding_caller_id_mode || 'caller',
          forwardingNumber: tenant.forwarding_number || null,
          whisperActive: twiml.includes('step=whisper'),
        });
      }

      case 'test-forward-call': {
        if (params.confirm !== true) return errorResponse('A real, billed call will be placed. Pass confirm: true to proceed.', 400);
        if (!apiKey || !tenant.twilio_voice_enabled || !tenant.telnyx_texml_app_id) {
          return errorResponse('Voice is not enabled for this tenant. Run setup first.', 400);
        }
        if (!tenant.twilio_phone_number) return errorResponse('No business number is connected.', 400);
        const toNumber = normalizeE164(String(params.forwardingNumber || tenant.forwarding_number || ''));
        if (!toNumber) return errorResponse('No forwarding number to call. Set one first or pass forwardingNumber.', 400);
        if (sameLine(toNumber, tenant.twilio_phone_number)) return errorResponse('Test number cannot be the same as your business number.', 400);
        const token = await ensureWebhookToken(supabase, tenantId);
        const callerName = String(params.callerName || 'Test Customer');
        const placed = await placeTexmlCall(apiKey, tenant.telnyx_texml_app_id, {
          to: toNumber,
          from: tenant.twilio_phone_number,
          url: telnyxFnUrl(supabaseUrl, 'telnyx-voice', tenantId, token, { step: 'whisper', name: callerName, test: '1' }),
        });
        return jsonResponse({ success: true, callSid: placed.callSid, to: toNumber, from: tenant.twilio_phone_number, callerName });
      }

      case 'ring-me': {
        if (!apiKey || !tenant.twilio_voice_enabled || !tenant.telnyx_texml_app_id || !tenant.telnyx_credential_connection_id) {
          return errorResponse("Calling isn't on yet.");
        }
        if (!tenant.twilio_phone_number) return errorResponse('No business number is connected.');
        const cred = await ensureCredential();
        const token = await ensureWebhookToken(supabase, tenantId);
        const sayText = typeof params.say === 'string' && params.say.trim() ? params.say.trim().slice(0, 300) : '';
        const placed = await placeTexmlCall(apiKey, tenant.telnyx_texml_app_id, {
          to: `sip:${cred.sipUsername}@sip.telnyx.com`,
          from: tenant.twilio_phone_number,
          url: telnyxFnUrl(supabaseUrl, 'telnyx-voice', tenantId, token, { step: 'test-ring', ...(sayText ? { say: sayText } : {}) }),
          timeout: 25,
        });
        return jsonResponse({ success: true, callSid: placed.callSid });
      }

      case 'ringing-caller': {
        const since = new Date(Date.now() - 90_000).toISOString();
        const { data: call } = await supabase
          .from('call_logs')
          .select('from_number, customer_id')
          .eq('tenant_id', tenantId)
          .eq('direction', 'inbound')
          .eq('status', 'ringing')
          .gte('started_at', since)
          .order('started_at', { ascending: false })
          .limit(1)
          .maybeSingle();
        return jsonResponse({ from: call?.from_number ?? null, customerId: call?.customer_id ?? null });
      }

      case 'log-outbound': {
        const to = normalizeE164(String(params.to || ''));
        // pending: the call goes through the TeXML app, which puts its real id on this row.
        const callId = params.pending === true ? `${PENDING_CALL}${crypto.randomUUID()}` : String(params.callId || '').slice(0, 120);
        if (!to || !callId) return errorResponse('to and callId are required');
        if (!tenant.twilio_voice_enabled || !tenant.twilio_phone_number) return errorResponse('Calling is not on.', 400);
        const digits = to.replace('+', '');
        const { data: cust } = await supabase
          .from('customers')
          .select('id')
          .eq('tenant_id', tenantId)
          .or(`phone.eq.${to},phone.eq.${digits}`)
          .limit(1)
          .maybeSingle();
        const { data: chan } = cust
          ? await supabase.from('chat_channels').select('id').eq('tenant_id', tenantId).eq('customer_id', cust.id).maybeSingle()
          : { data: null };
        const { error } = await supabase.from('call_logs').insert({
          tenant_id: tenantId,
          customer_id: cust?.id ?? null,
          channel_id: chan?.id ?? null,
          caller_type: 'tenant',
          caller_id: appUser.id,
          direction: 'outbound',
          status: 'initiated',
          twilio_call_sid: callId,
          from_number: tenant.twilio_phone_number,
          to_number: to,
          started_at: new Date().toISOString(),
          provider: 'telnyx',
        });
        if (error) return errorResponse(error.message, 500);
        return jsonResponse({ success: true });
      }

      default:
        return errorResponse(
          `Unknown action: ${action}. Valid actions: setup, get-token, get-status, disable, update-forwarding, set-forwarding-number, preview-forward-call, test-forward-call, ring-me, ringing-caller, log-outbound`,
          400,
        );
    }
  } catch (e) {
    console.error('[manage-telnyx-voice] error:', e instanceof Error ? e.message : e);
    return errorResponse(e instanceof Error ? e.message : 'Internal server error', 500);
  }
});
