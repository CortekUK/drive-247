/**
 * feat-023: is this request really from Telnyx, and for which company?
 *
 * Every webhook URL Drive247 hands Telnyx for a company carries
 *   ?tid=<tenant id>&t=<that company's webhook token>
 * The token is random, stored in Vault, and only ever given to Telnyx (in the
 * messaging profile, the TeXML application and the TeXML we return), so a
 * request without the right one is refused.
 *
 * On top of that, when the company saved its Telnyx public key, the Ed25519
 * signature Telnyx puts on its webhooks (`telnyx-signature-ed25519` over
 * `${telnyx-timestamp}|${raw body}`) is checked too, with a 5-minute window.
 * Messaging webhooks are always signed by Telnyx, so there a missing signature
 * is refused once a key is saved. TeXML voice requests are checked when they
 * carry a signature (the token alone protects them otherwise).
 */
import { getTelnyxSecrets } from './telnyx-secrets.ts';

// deno-lint-ignore no-explicit-any
type ServiceClient = any;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SIGNATURE_WINDOW_SECONDS = 300;

export type TelnyxAuth =
  | { ok: true; tenantId: string; webhookToken: string }
  | { ok: false; status: number; reason: string };

/** Constant-time string compare. */
export function safeEqual(a: string, b: string): boolean {
  const ea = new TextEncoder().encode(a);
  const eb = new TextEncoder().encode(b);
  let diff = ea.length ^ eb.length;
  const n = Math.max(ea.length, eb.length);
  for (let i = 0; i < n; i++) diff |= (ea[i] ?? 0) ^ (eb[i] ?? 0);
  return diff === 0;
}

function b64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const clean = b64.trim().replace(/-/g, '+').replace(/_/g, '/');
  const pad = clean.length % 4 ? '='.repeat(4 - (clean.length % 4)) : '';
  const bin = atob(clean + pad);
  const out = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** Ed25519 check of Telnyx's signature. False on anything malformed. */
export async function verifyTelnyxSignature(
  publicKeyB64: string,
  signatureB64: string,
  timestamp: string,
  rawBody: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): Promise<boolean> {
  try {
    const ts = Number(timestamp);
    if (!Number.isFinite(ts) || Math.abs(nowSeconds - ts) > SIGNATURE_WINDOW_SECONDS) return false;
    const key = await crypto.subtle.importKey('raw', b64ToBytes(publicKeyB64), { name: 'Ed25519' }, false, ['verify']);
    return await crypto.subtle.verify(
      { name: 'Ed25519' },
      key,
      b64ToBytes(signatureB64),
      new TextEncoder().encode(`${timestamp}|${rawBody}`),
    );
  } catch (_) {
    return false;
  }
}

/**
 * Checks the token in the URL (and the signature when the company saved a
 * public key). `signed: 'required'` for Telnyx API v2 webhooks (messaging),
 * `'if-present'` for TeXML voice requests.
 */
export async function authenticateTelnyxWebhook(
  supabase: ServiceClient,
  req: Request,
  rawBody: string,
  signed: 'required' | 'if-present',
): Promise<TelnyxAuth> {
  const url = new URL(req.url);
  const tenantId = url.searchParams.get('tid') ?? '';
  const token = url.searchParams.get('t') ?? '';
  if (!UUID.test(tenantId) || !token) return { ok: false, status: 403, reason: 'missing tid/t' };

  const { data: tenant } = await supabase
    .from('tenants')
    .select('id, telnyx_public_key')
    .eq('id', tenantId)
    .maybeSingle();
  if (!tenant) return { ok: false, status: 403, reason: 'unknown tenant' };

  const { webhookToken } = await getTelnyxSecrets(supabase, tenantId);
  if (!webhookToken || !safeEqual(webhookToken, token)) return { ok: false, status: 403, reason: 'bad token' };

  const publicKey: string | null = tenant.telnyx_public_key || null;
  if (publicKey) {
    const sig = req.headers.get('telnyx-signature-ed25519');
    const ts = req.headers.get('telnyx-timestamp');
    if (sig && ts) {
      if (!(await verifyTelnyxSignature(publicKey, sig, ts, rawBody))) {
        return { ok: false, status: 403, reason: 'bad signature' };
      }
    } else if (signed === 'required') {
      return { ok: false, status: 403, reason: 'missing signature' };
    }
  }

  return { ok: true, tenantId, webhookToken };
}

/** Form or JSON body → flat string map (TeXML posts form data; tolerate JSON). */
export function parseParams(rawBody: string, contentType: string | null): Record<string, string> {
  const out: Record<string, string> = {};
  if ((contentType ?? '').includes('application/json')) {
    try {
      const obj = JSON.parse(rawBody);
      for (const [k, v] of Object.entries(obj ?? {})) if (v !== null && v !== undefined) out[k] = String(v);
    } catch (_) { /* empty */ }
    return out;
  }
  new URLSearchParams(rawBody).forEach((v, k) => { out[k] = v; });
  return out;
}
