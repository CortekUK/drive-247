/**
 * feat-023: the only door to a company's Telnyx secrets (v2 portal).
 *
 * The API key and the per-company webhook token live in Supabase Vault
 * (migration 20261210120000_telnyx_v2.sql). `tenants` keeps only their vault
 * ids. The RPCs are SECURITY DEFINER and executable by service_role alone, so
 * this module only works with a service-role client. Same rules as
 * twilio-secrets.ts: never log a value from here, never return one to a client.
 */

// deno-lint-ignore no-explicit-any
type ServiceClient = any;

export interface TelnyxSecrets {
  apiKey: string;
  webhookToken: string;
}

export async function getTelnyxSecrets(supabase: ServiceClient, tenantId: string): Promise<TelnyxSecrets> {
  const { data, error } = await supabase.rpc('telnyx_get_secrets', { p_tenant_id: tenantId });
  if (error) throw new Error(`Could not read Telnyx credentials: ${error.message}`);
  const row = Array.isArray(data) ? data[0] : data;
  return { apiKey: row?.api_key ?? '', webhookToken: row?.webhook_token ?? '' };
}

async function setSecret(supabase: ServiceClient, tenantId: string, kind: 'api_key' | 'webhook_token', value: string | null) {
  const { error } = await supabase.rpc('telnyx_set_secret', { p_tenant_id: tenantId, p_kind: kind, p_value: value ?? null });
  if (error) throw new Error(`Could not store Telnyx credentials: ${error.message}`);
}

/** Pass null to delete. */
export function storeTelnyxApiKey(supabase: ServiceClient, tenantId: string, key: string | null) {
  return setSecret(supabase, tenantId, 'api_key', key);
}

/** Pass null to delete. */
export function storeTelnyxWebhookToken(supabase: ServiceClient, tenantId: string, token: string | null) {
  return setSecret(supabase, tenantId, 'webhook_token', token);
}

/** A fresh 32-byte URL-safe random token. */
export function newWebhookToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/**
 * The company's webhook token, created and stored on first use. Every webhook
 * URL Drive247 gives Telnyx for this company carries it, so a request that
 * reaches a Telnyx handler without it is not from Telnyx.
 */
export async function ensureWebhookToken(supabase: ServiceClient, tenantId: string): Promise<string> {
  const { webhookToken } = await getTelnyxSecrets(supabase, tenantId);
  if (webhookToken) return webhookToken;
  const token = newWebhookToken();
  await storeTelnyxWebhookToken(supabase, tenantId, token);
  return token;
}
