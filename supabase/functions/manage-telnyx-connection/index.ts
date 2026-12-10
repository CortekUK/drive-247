// feat-023: a company's Telnyx account and number.
//
// Replaces manage-twilio-connection and twilio-numbers-v2 for every company
// (Ghulam, 10 Dec 2026). A company still on its old Twilio connection keeps
// Twilio until `buy` or `connect` here switches it over: that forgets the Twilio
// connection and turns calling off until it is set up on Telnyx. The company brings its own Telnyx account:
// it pastes one API key, Drive247 checks it with Telnyx, and Telnyx bills the
// company for numbers, texts and calls.
//
// Actions (body: { action, tenantId?, ...params })
//   verify      check the key (typed, or the stored one) + list the account's numbers. Saves nothing.
//   search      numbers for sale: { country, areaCode?, contains?, voice? }
//   buy         buy { phoneNumber } on the company's account, then connect it
//   connect     use a number the company already has: { phoneNumber, need? }
//   test        send a real text from the business number: { to, message? }
//   get-status  what is stored + what Telnyx says right now (the panel's health check)
//   set-public-key  save (or clear) the account's public key for signature checks
//   disconnect  forget the key; the company's Telnyx account and number are untouched
//
// "Connect" means: the company's messaging profile (created here, once) points
// at telnyx-messaging-webhook with this company's secret token, the number is
// put on that profile, and when calling is on the number's calls are routed to
// the company's TeXML application too. Then the number is stored in the
// provider-neutral columns (twilio_phone_number / integration_twilio_sms), so
// every sender, the booking site's SMS consent and the inbox keep working.
//
// ⚠️ ISOLATION: the tenant is the caller's own app_users.tenant_id; only a super
// admin may name one. Only head_admin / admin (or a super admin) may call it.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.57.4';
import { handleCors, jsonResponse, errorResponse } from '../_shared/cors.ts';
import {
  assignNumberToMessagingProfile,
  buyNumber,
  ensureMessagingProfile,
  findOwnedNumber,
  listOwnedNumbers,
  normalizeE164,
  readMessagingProfileWebhook,
  searchAvailableNumbers,
  sendTelnyxSms,
  setNumberVoiceConnection,
  telnyxFnUrl,
  validateTelnyxKey,
} from '../_shared/telnyx-client.ts';
import { ensureWebhookToken, getTelnyxSecrets, storeTelnyxApiKey, storeTelnyxWebhookToken } from '../_shared/telnyx-secrets.ts';
import { storeTwilioApiKeySecret, storeTwilioAuthToken } from '../_shared/twilio-secrets.ts';
import { alphaSender, commsProvider } from '../_shared/telnyx-pure.ts';

const SUPPORTED_COUNTRIES = ['US', 'CA', 'GB'];
const TEXT_COUNTRIES_ONLY =
  'Texts can go to US, Canada and UK mobile numbers only (starting +1 or +44). Try a mobile from one of those countries.';

Deno.serve(async (req) => {
  const cors = handleCors(req);
  if (cors) return cors;

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) return errorResponse('Missing authorization', 401);

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const admin = createClient(supabaseUrl, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

    const { data: { user }, error: authError } = await admin.auth.getUser(authHeader.replace('Bearer ', ''));
    if (authError || !user) return errorResponse('Unauthorized', 401);

    const { data: appUser } = await admin
      .from('app_users')
      .select('tenant_id, role, is_super_admin')
      .eq('auth_user_id', user.id)
      .maybeSingle();
    if (!appUser) return errorResponse('User not found', 403);

    const { action, tenantId: bodyTenantId, ...params } = await req.json();

    let tenantId: string | null = appUser.tenant_id;
    if (!tenantId) {
      if (appUser.is_super_admin && typeof bodyTenantId === 'string') tenantId = bodyTenantId;
      else return errorResponse(appUser.is_super_admin ? 'Super admins must specify a tenantId' : 'User not associated with a tenant', 403);
    }
    if (!appUser.is_super_admin && !['head_admin', 'admin'].includes(appUser.role)) {
      return errorResponse('Only an admin or head admin can manage the Telnyx connection.', 403);
    }

    const { data: tenant, error: tErr } = await admin
      .from('tenants')
      .select(
        'id, company_name, twilio_account_sid, twilio_phone_number, integration_twilio_sms, twilio_connection_verified_at, twilio_voice_enabled, telnyx_account_label, telnyx_phone_number_id, telnyx_messaging_profile_id, telnyx_texml_app_id, telnyx_public_key',
      )
      .eq('id', tenantId)
      .single();
    if (tErr || !tenant) return errorResponse('Company not found', 404);
    // Every company may connect Telnyx (Ghulam, 10 Dec 2026). One still on its old
    // Twilio connection keeps Twilio until this connect switches it over.
    const onTwilio = commsProvider(tenant) === 'twilio';

    const stored = await getTelnyxSecrets(admin, tenantId);

    // ---------- actions that need no key ----------
    if (action === 'disconnect') {
      await storeTelnyxApiKey(admin, tenantId, null);
      await storeTelnyxWebhookToken(admin, tenantId, null);
      await admin.from('telnyx_voice_credentials').delete().eq('tenant_id', tenantId);
      const telnyxOnly = {
        telnyx_account_label: null,
        telnyx_phone_number_id: null,
        telnyx_messaging_profile_id: null,
        telnyx_texml_app_id: null,
        telnyx_credential_connection_id: null,
        telnyx_outbound_voice_profile_id: null,
        telnyx_sip_subdomain: null,
        telnyx_public_key: null,
      };
      if (onTwilio) {
        // Still on Twilio: the shared number and switches belong to Twilio, leave them.
        const { error } = await admin.from('tenants').update(telnyxOnly as never).eq('id', tenantId);
        if (error) throw error;
        return jsonResponse({ success: true });
      }
      const { error } = await admin
        .from('tenants')
        .update({
          twilio_phone_number: null,
          integration_twilio_sms: false,
          twilio_connection_verified_at: null,
          twilio_voice_enabled: false,
          telnyx_account_label: null,
          telnyx_phone_number_id: null,
          telnyx_messaging_profile_id: null,
          telnyx_texml_app_id: null,
          telnyx_credential_connection_id: null,
          telnyx_outbound_voice_profile_id: null,
          telnyx_sip_subdomain: null,
          telnyx_public_key: null,
        } as never)
        .eq('id', tenantId);
      if (error) throw error;
      return jsonResponse({ success: true });
    }

    if (action === 'set-public-key') {
      const key = typeof params.publicKey === 'string' ? params.publicKey.trim() : '';
      if (key) {
        try {
          const bin = atob(key.replace(/-/g, '+').replace(/_/g, '/'));
          if (bin.length !== 32) throw new Error('length');
        } catch (_) {
          return errorResponse('That is not a Telnyx public key. Copy it from Telnyx → Keys & Credentials → Public Key.');
        }
      }
      const { error } = await admin.from('tenants').update({ telnyx_public_key: key || null } as never).eq('id', tenantId);
      if (error) throw error;
      return jsonResponse({ success: true, signatureCheck: !!key });
    }

    if (action === 'get-status') {
      const base = {
        success: true,
        provider: onTwilio ? 'twilio' : 'telnyx',
        isConnected: !onTwilio && !!stored.apiKey,
        isConfigured: !onTwilio && !!tenant.integration_twilio_sms,
        accountLabel: tenant.telnyx_account_label ?? null,
        phoneNumber: onTwilio ? null : tenant.twilio_phone_number ?? null,
        connectedAt: tenant.twilio_connection_verified_at ?? null,
        signatureCheck: !!tenant.telnyx_public_key,
        capabilities: null as null | { sms: boolean; voice: boolean; mms: boolean },
        smsWebhookMatches: null as null | boolean,
      };
      if (onTwilio || !stored.apiKey || !tenant.twilio_phone_number) return jsonResponse(base);
      try {
        const n = await findOwnedNumber(stored.apiKey, tenant.twilio_phone_number);
        if (n) base.capabilities = { sms: n.sms, voice: n.voice, mms: false };
        if (tenant.telnyx_messaging_profile_id && stored.webhookToken) {
          const live = await readMessagingProfileWebhook(stored.apiKey, tenant.telnyx_messaging_profile_id);
          const expected = telnyxFnUrl(supabaseUrl, 'telnyx-messaging-webhook', tenantId, stored.webhookToken);
          base.smsWebhookMatches = live === null ? null : live === expected && n?.messagingProfileId === tenant.telnyx_messaging_profile_id;
        }
      } catch (e) {
        console.warn('[manage-telnyx-connection] get-status could not reach Telnyx:', e instanceof Error ? e.message : e);
      }
      return jsonResponse(base);
    }

    // ---------- everything else needs a working key ----------
    const typed = typeof params.apiKey === 'string' ? params.apiKey.trim() : '';
    const apiKey = typed || stored.apiKey;
    if (!apiKey) return errorResponse('Paste your Telnyx API key first.');

    const check = await validateTelnyxKey(apiKey);
    if (!check.valid) return errorResponse(check.error);

    /** Point the number at Drive247 and store it. Returns an error message or null. */
    const store = async (number: { id: string | null; phoneNumber: string }): Promise<string | null> => {
      if (!number.id) return `Telnyx has not finished setting up ${number.phoneNumber} yet. Try "Use a number I have" in a minute.`;
      // The key goes to Vault before anything else, so a later step can re-use it.
      await storeTelnyxApiKey(admin, tenantId!, apiKey);
      const token = await ensureWebhookToken(admin, tenantId!);
      const webhookUrl = telnyxFnUrl(supabaseUrl, 'telnyx-messaging-webhook', tenantId!, token);
      const profileId = await ensureMessagingProfile(
        apiKey,
        tenant.telnyx_messaging_profile_id ?? null,
        webhookUrl,
        `Drive247 – ${tenant.company_name ?? 'texts'}`.slice(0, 60),
        alphaSender(tenant.company_name),
      );
      await assignNumberToMessagingProfile(apiKey, number.id, profileId);

      // Switching over from Twilio: forget the Twilio connection (the company's
      // Twilio account itself is untouched). Calling is turned off, because it ran
      // on Twilio; the company turns it on again on the Telnyx Calling screen.
      if (onTwilio) {
        await storeTwilioAuthToken(admin, tenantId!, null);
        await storeTwilioApiKeySecret(admin, tenantId!, null);
        const { error: twErr } = await admin
          .from('tenants')
          .update({
            twilio_account_sid: null,
            twilio_phone_number_sid: null,
            twilio_messaging_service_sid: null,
            twilio_twiml_app_sid: null,
            twilio_api_key_sid: null,
            twilio_voice_enabled: false,
            twilio_voice_webhook_configured: false,
          } as never)
          .eq('id', tenantId);
        if (twErr) return twErr.message;
      }

      // Calling is on: carry it over to the new number.
      if (!onTwilio && tenant.twilio_voice_enabled && tenant.telnyx_texml_app_id) {
        try {
          await setNumberVoiceConnection(apiKey, number.id, tenant.telnyx_texml_app_id);
        } catch (e) {
          console.warn('[manage-telnyx-connection] could not carry calling over:', e instanceof Error ? e.message : e);
        }
      }

      const { error } = await admin
        .from('tenants')
        .update({
          twilio_phone_number: number.phoneNumber,
          twilio_phone_number_sid: null,
          integration_twilio_sms: true,
          twilio_connection_verified_at: new Date().toISOString(),
          telnyx_account_label: check.label,
          telnyx_phone_number_id: number.id,
          telnyx_messaging_profile_id: profileId,
        } as never)
        .eq('id', tenantId);
      return error ? error.message : null;
    };

    switch (action) {
      case 'verify': {
        const owned = await listOwnedNumbers(apiKey);
        return jsonResponse({
          success: true,
          friendlyName: check.label,
          numbers: owned.map((n) => ({
            phoneNumber: n.phoneNumber,
            friendlyName: n.friendlyName,
            sms: n.sms,
            voice: n.voice,
            pointedAtDrive247: !!tenant.telnyx_messaging_profile_id && n.messagingProfileId === tenant.telnyx_messaging_profile_id,
          })),
        });
      }

      case 'search': {
        const country = String(params.country || 'US').toUpperCase();
        if (!SUPPORTED_COUNTRIES.includes(country)) return errorResponse(`Numbers can be bought here for ${SUPPORTED_COUNTRIES.join(', ')}.`);
        const areaCode = String(params.areaCode || '').replace(/\D/g, '');
        const contains = String(params.contains || '').replace(/[^\d]/g, '');
        const numbers = await searchAvailableNumbers(apiKey, {
          country,
          areaCode: areaCode && country !== 'GB' ? areaCode : undefined,
          contains: contains || undefined,
          voice: !!params.voice,
        });
        const first = numbers.find((n) => n.monthlyCost);
        return jsonResponse({
          success: true,
          numbers: numbers.map(({ monthlyCost: _m, currency: _c, ...n }) => n),
          monthlyPrice: first ? `${Number(first.monthlyCost).toFixed(2)} ${first.currency ?? 'USD'}` : null,
        });
      }

      case 'buy': {
        const phoneNumber = String(params.phoneNumber || '').trim();
        if (!/^\+[1-9]\d{7,14}$/.test(phoneNumber)) return errorResponse('Pick a number to buy.');
        const bought = await buyNumber(apiKey, phoneNumber, {
          messagingProfileId: tenant.telnyx_messaging_profile_id ?? null,
        });
        const err = await store({ id: bought.id, phoneNumber: bought.phoneNumber });
        if (err) {
          return errorResponse(
            `Telnyx sold you ${bought.phoneNumber}, but I couldn't finish connecting it (${err}). Connect it with "Use a number I have".`,
            500,
          );
        }
        return jsonResponse({ success: true, friendlyName: check.label, phoneNumber: bought.phoneNumber, capabilities: { sms: true, voice: true, mms: false } });
      }

      case 'connect': {
        const phoneNumber = String(params.phoneNumber || '').trim();
        if (!phoneNumber) return errorResponse('Pick a number to connect.');
        const n = await findOwnedNumber(apiKey, phoneNumber);
        if (!n) return errorResponse(`${phoneNumber} isn't on this Telnyx account.`);
        if (!n.sms) return errorResponse(`${n.phoneNumber} can't send texts — pick a number with SMS.`);
        if (params.need === 'voice' && !n.voice) return errorResponse(`${n.phoneNumber} can't take calls — pick a number with voice.`);
        const err = await store({ id: n.id, phoneNumber: n.phoneNumber });
        if (err) return errorResponse(`I couldn't save the connection: ${err}`, 500);
        return jsonResponse({ success: true, friendlyName: check.label, phoneNumber: n.phoneNumber, capabilities: { sms: n.sms, voice: n.voice, mms: false } });
      }

      case 'test': {
        const to = normalizeE164(String(params.to || ''));
        if (!/^\+[1-9]\d{7,14}$/.test(to)) return errorResponse('Enter the mobile number to text, with its country code.');
        // The messaging profile only allows US, Canada and UK (see ensureMessagingProfile).
        // Anywhere else Telnyx answers with a confusing "alphanumeric sender ID" error.
        if (!/^\+(1|44)\d/.test(to)) return errorResponse(TEXT_COUNTRIES_ONLY);
        if (onTwilio || !tenant.twilio_phone_number || !tenant.integration_twilio_sms) {
          return errorResponse('Telnyx is not connected. Pick a number first.');
        }
        const body = String(params.message || '').trim() || 'This is a test text from your Drive247 portal. Your Telnyx connection is working!';
        try {
          const sent = await sendTelnyxSms(apiKey, tenant.twilio_phone_number, to, body, {
            messagingProfileId: tenant.telnyx_messaging_profile_id ?? null,
            alphaSender: alphaSender(tenant.company_name),
          });
          return jsonResponse({ success: true, messageId: sent.id });
        } catch (e) {
          const msg = e instanceof Error ? e.message : 'Telnyx did not accept the message.';
          return jsonResponse({ success: false, error: /alphanumeric sender/i.test(msg) ? TEXT_COUNTRIES_ONLY : msg });
        }
      }

      default:
        return errorResponse(`Unknown action: ${action}. Supported: verify, search, buy, connect, test, get-status, set-public-key, disconnect`);
    }
  } catch (e) {
    console.error('[manage-telnyx-connection] error:', e instanceof Error ? e.message : e);
    return errorResponse(e instanceof Error ? e.message : 'Unexpected error', 500);
  }
});
