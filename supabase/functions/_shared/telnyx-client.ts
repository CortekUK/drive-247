/**
 * feat-023: Telnyx API client for the v2 portal (bring-your-own: every call runs
 * on the company's OWN Telnyx account with its own API key, and Telnyx bills the
 * company directly; Drive247 never holds a number of its own).
 *
 * Twilio → Telnyx, as used here:
 *   Account SID + Auth Token        → one API key (Bearer)
 *   IncomingPhoneNumbers           → /v2/phone_numbers (+ /v2/number_orders to buy)
 *   number.SmsUrl                  → a Messaging Profile's webhook_url
 *   Messages.json + StatusCallback → POST /v2/messages; status via the profile webhook
 *   TwiML App + Voice SDK token    → TeXML application + credential connection +
 *                                    one telephony credential per staff member (JWT)
 *   TwiML                          → TeXML (same verbs; <Client> becomes <Sip>)
 *   Calls.json                     → POST /v2/texml/calls/{application id}
 */
import { needsAlphaSender } from './telnyx-pure.ts';

export const TELNYX_API = 'https://api.telnyx.com/v2';

export class TelnyxError extends Error {
  status: number;
  code: string | null;
  constructor(message: string, status: number, code: string | null) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

/** One request to Telnyx. Throws TelnyxError with Telnyx's own words. */
// deno-lint-ignore no-explicit-any
export async function telnyx<T = any>(
  apiKey: string,
  path: string,
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE' = 'GET',
  body?: unknown,
): Promise<T> {
  const res = await fetch(path.startsWith('http') ? path : `${TELNYX_API}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${apiKey}`,
      Accept: 'application/json',
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  if (res.status === 204) return {} as T;
  const text = await res.text();
  // deno-lint-ignore no-explicit-any
  let data: any = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch (_) {
    data = { raw: text };
  }
  if (!res.ok) {
    const first = Array.isArray(data?.errors) ? data.errors[0] : null;
    const msg = first?.detail || first?.title || data?.message || `Telnyx answered ${res.status}`;
    throw new TelnyxError(msg, res.status, first?.code ? String(first.code) : null);
  }
  return data as T;
}

/* ───────────────────────────── account ───────────────────────────── */

/** Checks the key works. Returns a label for the account when Telnyx gives one. */
export async function validateTelnyxKey(
  apiKey: string,
): Promise<{ valid: true; label: string } | { valid: false; error: string }> {
  if (!apiKey || apiKey.trim().length < 20) return { valid: false, error: 'Paste the whole API key from Telnyx.' };
  try {
    await telnyx(apiKey, '/phone_numbers?page[size]=1');
  } catch (e) {
    if (e instanceof TelnyxError && (e.status === 401 || e.status === 403)) {
      return { valid: false, error: 'Telnyx did not accept that API key.' };
    }
    return { valid: false, error: e instanceof Error ? e.message : 'Telnyx did not answer.' };
  }
  let label = 'Telnyx account';
  try {
    const bal = await telnyx(apiKey, '/balance');
    if (bal?.data?.currency) label = `Telnyx account (${bal.data.currency})`;
  } catch (_) { /* the key may not have billing rights; the label is cosmetic */ }
  return { valid: true, label };
}

/* ───────────────────────────── numbers ───────────────────────────── */

export interface OwnedTelnyxNumber {
  id: string;
  phoneNumber: string;
  friendlyName: string;
  sms: boolean;
  voice: boolean;
  messagingProfileId: string | null;
  connectionId: string | null;
}

/** Every number on the account, with whether it can text. */
export async function listOwnedNumbers(apiKey: string): Promise<OwnedTelnyxNumber[]> {
  const nums = await telnyx(apiKey, '/phone_numbers?page[size]=100&filter[status]=active');
  // Messaging settings tell us which numbers can text; best effort.
  const smsCapable = new Map<string, { sms: boolean; profile: string | null }>();
  try {
    const msg = await telnyx(apiKey, '/phone_numbers/messaging?page[size]=100');
    for (const m of msg?.data ?? []) {
      const sms = !!(m?.features?.sms ?? m?.features?.SMS ?? true);
      smsCapable.set(m.phone_number, { sms, profile: m.messaging_profile_id ?? null });
    }
  } catch (_) { /* fall back to "yes" below */ }
  // deno-lint-ignore no-explicit-any
  return (nums?.data ?? []).map((n: any) => {
    const m = smsCapable.get(n.phone_number);
    return {
      id: String(n.id),
      phoneNumber: n.phone_number,
      friendlyName: (Array.isArray(n.tags) && n.tags[0]) || n.connection_name || prettyE164(n.phone_number),
      sms: m ? m.sms : true,
      voice: true,
      messagingProfileId: m?.profile ?? n.messaging_profile_id ?? null,
      connectionId: n.connection_id ?? null,
    };
  });
}

export async function findOwnedNumber(apiKey: string, phoneNumber: string): Promise<OwnedTelnyxNumber | null> {
  const all = await listOwnedNumbers(apiKey);
  const want = normalizeE164(phoneNumber);
  return all.find((n) => normalizeE164(n.phoneNumber) === want) ?? null;
}

export interface ForSaleNumber {
  phoneNumber: string;
  friendlyName: string;
  locality: string | null;
  region: string | null;
  sms: boolean;
  voice: boolean;
  monthlyCost: string | null;
  currency: string | null;
}

export async function searchAvailableNumbers(
  apiKey: string,
  opts: { country: string; areaCode?: string; contains?: string; voice?: boolean; limit?: number },
): Promise<ForSaleNumber[]> {
  const q = new URLSearchParams();
  q.set('filter[country_code]', opts.country);
  q.set('filter[limit]', String(opts.limit ?? 6));
  q.append('filter[features][]', 'sms');
  if (opts.voice) q.append('filter[features][]', 'voice');
  if (opts.areaCode) q.set('filter[national_destination_code]', opts.areaCode);
  if (opts.contains) q.set('filter[phone_number][contains]', opts.contains);
  let data;
  try {
    data = await telnyx(apiKey, `/available_phone_numbers?${q}`);
  } catch (e) {
    // Telnyx answers "no match" with error 10031 instead of an empty list (seen live, 10 Dec 2026).
    if (e instanceof TelnyxError && e.code === '10031') return [];
    throw e;
  }
  // deno-lint-ignore no-explicit-any
  const rows: any[] = data?.data ?? [];
  // A Trial account sees numbers for sale with digits hidden ("+15125------"); they cannot be ordered.
  if (rows.length && rows.every((n) => /-/.test(String(n?.phone_number ?? '')))) {
    throw new TelnyxError(
      'Telnyx only shows numbers for sale once the account is upgraded. In Telnyx open Account settings → Account Levels → Upgrade, or connect a number you already have.',
      403,
      'trial_masked',
    );
  }
  // deno-lint-ignore no-explicit-any
  return rows.filter((n) => !/-/.test(String(n?.phone_number ?? ''))).map((n: any) => {
    // deno-lint-ignore no-explicit-any
    const regions: any[] = Array.isArray(n.region_information) ? n.region_information : [];
    const pick = (t: string) => regions.find((r) => r?.region_type === t)?.region_name ?? null;
    // deno-lint-ignore no-explicit-any
    const features: string[] = Array.isArray(n.features) ? n.features.map((f: any) => String(f?.name ?? f).toLowerCase()) : [];
    return {
      phoneNumber: n.phone_number,
      friendlyName: prettyE164(n.phone_number),
      locality: pick('rate_center') ?? pick('location'),
      region: pick('state'),
      sms: features.length ? features.includes('sms') : true,
      voice: features.length ? features.includes('voice') : true,
      monthlyCost: n.cost_information?.monthly_cost ?? null,
      currency: n.cost_information?.currency ?? null,
    };
  });
}

/**
 * Buys one number on the company's account and waits (up to ~20s) for Telnyx to
 * finish the order. Returns the new number's id.
 */
export async function buyNumber(
  apiKey: string,
  phoneNumber: string,
  opts: { messagingProfileId?: string | null; connectionId?: string | null } = {},
): Promise<{ id: string | null; phoneNumber: string; status: string }> {
  const order = await telnyx(apiKey, '/number_orders', 'POST', {
    phone_numbers: [{ phone_number: phoneNumber }],
    ...(opts.messagingProfileId ? { messaging_profile_id: opts.messagingProfileId } : {}),
    ...(opts.connectionId ? { connection_id: opts.connectionId } : {}),
    customer_reference: 'Drive247',
  });
  const orderId = order?.data?.id;
  let status: string = order?.data?.status ?? 'pending';
  for (let i = 0; i < 10 && status === 'pending' && orderId; i++) {
    await new Promise((r) => setTimeout(r, 2000));
    const o = await telnyx(apiKey, `/number_orders/${orderId}`);
    status = o?.data?.status ?? status;
  }
  if (status === 'failure') throw new TelnyxError(`Telnyx could not complete the purchase of ${phoneNumber}.`, 409, null);
  const owned = await findOwnedNumber(apiKey, phoneNumber).catch(() => null);
  return { id: owned?.id ?? null, phoneNumber, status };
}

/* ───────────────────────────── messaging ───────────────────────────── */

/** Creates the company's messaging profile, or points the existing one at Drive247. */
export async function ensureMessagingProfile(
  apiKey: string,
  existingId: string | null,
  webhookUrl: string,
  name: string,
  alphaSender?: string | null,
): Promise<string> {
  const body = {
    name,
    enabled: true,
    // UK texts go out under this name; Telnyx refuses them from a US number.
    ...(alphaSender ? { alpha_sender: alphaSender } : {}),
    webhook_url: webhookUrl,
    webhook_failover_url: '',
    webhook_api_version: '2',
    whitelisted_destinations: ['US', 'CA', 'GB'],
  };
  if (existingId) {
    try {
      await telnyx(apiKey, `/messaging_profiles/${existingId}`, 'PATCH', body);
      return existingId;
    } catch (e) {
      if (!(e instanceof TelnyxError && e.status === 404)) throw e;
    }
  }
  const created = await telnyx(apiKey, '/messaging_profiles', 'POST', body);
  return String(created?.data?.id);
}

/** Puts a number on a messaging profile (that is what routes its texts to us). */
export async function assignNumberToMessagingProfile(apiKey: string, numberId: string, profileId: string) {
  await telnyx(apiKey, `/phone_numbers/${numberId}/messaging`, 'PATCH', { messaging_profile_id: profileId });
}

/** Reads a profile's webhook URL (null when the profile is gone). */
export async function readMessagingProfileWebhook(apiKey: string, profileId: string): Promise<string | null> {
  try {
    const p = await telnyx(apiKey, `/messaging_profiles/${profileId}`);
    return p?.data?.webhook_url ?? null;
  } catch (_) {
    return null;
  }
}

export async function sendTelnyxSms(
  apiKey: string,
  from: string,
  to: string,
  text: string,
  opts: { messagingProfileId?: string | null; webhookUrl?: string | null; alphaSender?: string | null } = {},
): Promise<{ id: string }> {
  const data = await telnyx(apiKey, '/messages', 'POST', {
    from: opts.alphaSender && needsAlphaSender(to) ? opts.alphaSender : from,
    to,
    text,
    ...(opts.messagingProfileId ? { messaging_profile_id: opts.messagingProfileId } : {}),
    ...(opts.webhookUrl ? { webhook_url: opts.webhookUrl } : {}),
  });
  return { id: String(data?.data?.id ?? '') };
}

/* ───────────────────────────── voice ───────────────────────────── */

export async function ensureOutboundVoiceProfile(apiKey: string, existingId: string | null, name: string): Promise<string> {
  if (existingId) {
    try {
      await telnyx(apiKey, `/outbound_voice_profiles/${existingId}`);
      return existingId;
    } catch (e) {
      if (!(e instanceof TelnyxError && e.status === 404)) throw e;
    }
  }
  const created = await telnyx(apiKey, '/outbound_voice_profiles', 'POST', {
    name,
    traffic_type: 'conversational',
    service_plan: 'global',
    enabled: true,
    whitelisted_destinations: ['US', 'CA', 'GB'],
  });
  return String(created?.data?.id);
}

export interface TexmlAppSettings {
  name: string;
  voiceUrl: string;
  statusCallback: string;
  outboundVoiceProfileId: string;
  sipSubdomain: string;
}

/** Creates the company's TeXML application, or re-points the existing one. */
export async function ensureTexmlApp(apiKey: string, existingId: string | null, s: TexmlAppSettings): Promise<string> {
  const body = {
    friendly_name: s.name,
    active: true,
    voice_url: s.voiceUrl,
    voice_method: 'post',
    status_callback: s.statusCallback,
    status_callback_method: 'post',
    outbound: { outbound_voice_profile_id: s.outboundVoiceProfileId },
    inbound: { sip_subdomain: s.sipSubdomain, sip_subdomain_receive_settings: 'from_anyone' },
  };
  if (existingId) {
    try {
      await telnyx(apiKey, `/texml_applications/${existingId}`, 'PATCH', body);
      return existingId;
    } catch (e) {
      if (!(e instanceof TelnyxError && e.status === 404)) throw e;
    }
  }
  const created = await telnyx(apiKey, '/texml_applications', 'POST', body);
  return String(created?.data?.id);
}

/** The voice_url the number's TeXML application has now (null when unreadable). */
export async function readTexmlVoiceUrl(apiKey: string, appId: string): Promise<string | null> {
  try {
    const a = await telnyx(apiKey, `/texml_applications/${appId}`);
    return a?.data?.voice_url ?? null;
  } catch (_) {
    return null;
  }
}

/** The connection the browser phones register on. */
export async function ensureCredentialConnection(
  apiKey: string,
  existingId: string | null,
  name: string,
  outboundVoiceProfileId: string,
): Promise<string> {
  if (existingId) {
    try {
      await telnyx(apiKey, `/credential_connections/${existingId}`, 'PATCH', {
        active: true,
        sip_uri_calling_preference: 'internal',
        outbound: { outbound_voice_profile_id: outboundVoiceProfileId },
      });
      return existingId;
    } catch (e) {
      if (!(e instanceof TelnyxError && e.status === 404)) throw e;
    }
  }
  const rand = crypto.randomUUID().replace(/-/g, '');
  const created = await telnyx(apiKey, '/credential_connections', 'POST', {
    connection_name: name,
    active: true,
    user_name: `d247${rand.slice(0, 20)}`,
    password: rand + rand.slice(0, 8),
    // An incoming call reaches a browser phone by its SIP address. 'disabled' blocks
    // that, so nothing rings; 'internal' allows it from this Telnyx account only.
    sip_uri_calling_preference: 'internal',
    outbound: { outbound_voice_profile_id: outboundVoiceProfileId },
  });
  return String(created?.data?.id);
}

/** Lets incoming calls ring browser phones on a connection made before 13 Dec 2026, when this was off. */
export async function allowBrowserRinging(apiKey: string, connectionId: string) {
  await telnyx(apiKey, `/credential_connections/${connectionId}`, 'PATCH', { sip_uri_calling_preference: 'internal' });
}

/** Routes the number's calls to the TeXML application (null = stop routing). */
export async function setNumberVoiceConnection(apiKey: string, numberId: string, connectionId: string | null) {
  await telnyx(apiKey, `/phone_numbers/${numberId}`, 'PATCH', { connection_id: connectionId });
}

/** One browser-phone login for one staff member. */
export async function createTelephonyCredential(
  apiKey: string,
  connectionId: string,
  name: string,
): Promise<{ id: string; sipUsername: string }> {
  const created = await telnyx(apiKey, '/telephony_credentials', 'POST', {
    connection_id: connectionId,
    name,
    tag: 'drive247',
  });
  return { id: String(created?.data?.id), sipUsername: String(created?.data?.sip_username) };
}

/** A login token (JWT) for a telephony credential. Telnyx answers with the bare token. */
export async function telephonyCredentialToken(apiKey: string, credentialId: string): Promise<string> {
  const res = await fetch(`${TELNYX_API}/telephony_credentials/${credentialId}/token`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}` },
  });
  const text = (await res.text()).trim();
  if (!res.ok) {
    let msg = `Telnyx answered ${res.status}`;
    try {
      const j = JSON.parse(text);
      msg = j?.errors?.[0]?.detail || j?.errors?.[0]?.title || msg;
    } catch (_) { /* keep msg */ }
    throw new TelnyxError(msg, res.status, null);
  }
  if (text.startsWith('{')) {
    try {
      const j = JSON.parse(text);
      return String(j?.data?.token ?? j?.token ?? j?.data ?? '');
    } catch (_) { /* fall through */ }
  }
  return text.replace(/^"|"$/g, '');
}

export async function deleteQuietly(apiKey: string, path: string): Promise<void> {
  try {
    await telnyx(apiKey, path, 'DELETE');
  } catch (e) {
    console.warn(`[telnyx] could not delete ${path}:`, e instanceof Error ? e.message : e);
  }
}

/**
 * Starts a call from the company's TeXML application. Telnyx fetches `url` for
 * the TeXML to run once the call is answered.
 */
export async function placeTexmlCall(
  apiKey: string,
  appId: string,
  p: { to: string; from: string; url: string; statusCallback?: string; timeout?: number },
): Promise<{ callSid: string | null }> {
  const data = await telnyx(apiKey, `/texml/calls/${appId}`, 'POST', {
    To: p.to,
    From: p.from,
    Url: p.url,
    UrlMethod: 'POST',
    ...(p.statusCallback ? { StatusCallback: p.statusCallback, StatusCallbackMethod: 'POST' } : {}),
    ...(p.timeout ? { Timeout: p.timeout } : {}),
  });
  const d = data?.data ?? data;
  return { callSid: d?.call_sid ?? d?.sid ?? d?.call_control_id ?? null };
}

/* ───────────────────────────── utilities ───────────────────────────── */

export function normalizeE164(phone: string): string {
  let cleaned = String(phone ?? '').replace(/[^+\d]/g, '');
  if (cleaned && !cleaned.startsWith('+')) cleaned = cleaned.length === 10 ? `+1${cleaned}` : `+${cleaned}`;
  return cleaned;
}

export function prettyE164(n: string): string {
  const m = /^\+1(\d{3})(\d{3})(\d{4})$/.exec(n ?? '');
  return m ? `(${m[1]}) ${m[2]}-${m[3]}` : n;
}

export function escapeXml(str: string): string {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/** The URL of a Telnyx handler for this company, token included. */
export function telnyxFnUrl(supabaseUrl: string, fn: string, tenantId: string, token: string, extra: Record<string, string> = {}): string {
  const q = new URLSearchParams({ ...extra, tid: tenantId, t: token });
  return `${supabaseUrl}/functions/v1/${fn}?${q}`;
}

/** A unique, DNS-safe SIP subdomain for a company's TeXML application. */
export function newSipSubdomain(tenantId: string): string {
  const rand = crypto.randomUUID().replace(/-/g, '').slice(0, 6);
  return `d247${tenantId.replace(/-/g, '').slice(0, 8)}${rand}`.toLowerCase();
}

/**
 * Recording links from Telnyx are pre-signed and live for ~10 minutes; they
 * need no credentials. Accept only https links on Telnyx's or its storage
 * provider's hosts, so a webhook cannot make us fetch an arbitrary address.
 */
export function isAllowedRecordingUrl(raw: string | null | undefined): boolean {
  if (!raw) return false;
  try {
    const u = new URL(raw);
    if (u.protocol !== 'https:') return false;
    const h = u.hostname.toLowerCase();
    return h === 'telnyx.com' || h.endsWith('.telnyx.com') || h.endsWith('.amazonaws.com') || h.endsWith('.telnyxcloudstorage.com');
  } catch (_) {
    return false;
  }
}
