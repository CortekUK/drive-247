// =============================================================================
// google-ads-oauth — one-click "Connect Google Ads" for Growth (feat-035).
//
// The customer signs in with Google and picks their Ads account, exactly like
// the Facebook flow. We then pull their lead-form submissions on a schedule with
// the Google Ads API (growth-poll-google) and drop them on the board — the same
// board the paste-a-webhook path (growth-webhook-google) feeds, which stays as a
// fallback.
//
// This is the OAuth half: the consent URL, the code/refresh-token exchange, and
// thin GAQL helpers. The poller does the lead query.
//
// Google RETIRED developer tokens on 9 Sept 2026 — API access is granted per
// Google Cloud project now, so we send no developer-token header (one is only
// attached if GOOGLE_ADS_DEVELOPER_TOKEN happens to be set, and Google ignores
// it). listAccessibleCustomers needs no login-customer-id; a client account under
// a manager (MCC) needs that account's id, which we keep per row.
//
// Secrets (set by whoever owns the Google Cloud project; never in the repo, the
// front end or chat). With none set, nothing connects — not an error:
//   GOOGLE_ADS_OAUTH_CLIENT_ID      the Web OAuth client id
//   GOOGLE_ADS_OAUTH_CLIENT_SECRET  its secret
//   GOOGLE_ADS_DEVELOPER_TOKEN      optional, legacy; ignored by Google post-2026
// =============================================================================

export const GOOGLE_ADS_API_VERSION = 'v26';
const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const ADS_API = `https://googleads.googleapis.com/${GOOGLE_ADS_API_VERSION}`;
const SCOPE = 'https://www.googleapis.com/auth/adwords';

function env(name: string): string {
  return Deno.env.get(name)?.trim() ?? '';
}

/** True when the OAuth client is configured. Until then, Connect does nothing. */
export function googleAdsOAuthConfigured(): boolean {
  return Boolean(env('GOOGLE_ADS_OAUTH_CLIENT_ID') && env('GOOGLE_ADS_OAUTH_CLIENT_SECRET'));
}

/** The Google sign-in URL. offline + consent so we always get a refresh token. */
export function googleOAuthUrl(redirectUri: string, state: string): string {
  const q = new URLSearchParams({
    client_id: env('GOOGLE_ADS_OAUTH_CLIENT_ID'),
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: SCOPE,
    access_type: 'offline',
    include_granted_scopes: 'true',
    prompt: 'consent',
  });
  if (state) q.set('state', state);
  return `${AUTH_URL}?${q.toString()}`;
}

interface TokenResponse { access_token?: string; refresh_token?: string; error?: string; error_description?: string }

/** Trade the sign-in code for an access token + a long-lived refresh token. */
export async function exchangeCode(code: string, redirectUri: string): Promise<{ accessToken: string; refreshToken: string }> {
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code, redirect_uri: redirectUri, grant_type: 'authorization_code',
      client_id: env('GOOGLE_ADS_OAUTH_CLIENT_ID'), client_secret: env('GOOGLE_ADS_OAUTH_CLIENT_SECRET'),
    }),
  });
  const j = (await res.json().catch(() => ({}))) as TokenResponse;
  if (!res.ok || !j.access_token) throw new Error(j.error_description || j.error || `Google token exchange failed (${res.status})`);
  if (!j.refresh_token) throw new Error('Google did not return a refresh token. Remove the app at myaccount.google.com/permissions and connect again.');
  return { accessToken: j.access_token, refreshToken: j.refresh_token };
}

/** A fresh access token from a stored refresh token. */
export async function refreshAccessToken(refreshToken: string): Promise<string> {
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      refresh_token: refreshToken, grant_type: 'refresh_token',
      client_id: env('GOOGLE_ADS_OAUTH_CLIENT_ID'), client_secret: env('GOOGLE_ADS_OAUTH_CLIENT_SECRET'),
    }),
  });
  const j = (await res.json().catch(() => ({}))) as TokenResponse;
  if (!res.ok || !j.access_token) throw new Error(j.error_description || j.error || `Google token refresh failed (${res.status})`);
  return j.access_token;
}

function adsHeaders(accessToken: string, loginCustomerId?: string | null): HeadersInit {
  const h: Record<string, string> = { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' };
  const dev = env('GOOGLE_ADS_DEVELOPER_TOKEN');
  if (dev) h['developer-token'] = dev; // legacy; ignored by Google post-2026
  const login = (loginCustomerId || env('GOOGLE_ADS_LOGIN_CUSTOMER_ID')).replace(/\D/g, '');
  if (login) h['login-customer-id'] = login;
  return h;
}

/** The Ads accounts this login can reach, as bare 10-digit ids. */
export async function listAccessibleCustomers(accessToken: string): Promise<string[]> {
  const res = await fetch(`${ADS_API}/customers:listAccessibleCustomers`, { headers: adsHeaders(accessToken) });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(describeAdsError(j, res.status));
  return ((j.resourceNames ?? []) as string[]).map((r) => r.replace(/\D/g, '')).filter(Boolean);
}

/** Run a GAQL query against one customer; follows nextPageToken. Returns rows. */
export async function gaqlSearch(
  customerId: string, accessToken: string, query: string, loginCustomerId?: string | null,
): Promise<Record<string, any>[]> {
  const id = customerId.replace(/\D/g, '');
  const out: Record<string, any>[] = [];
  let pageToken: string | undefined;
  do {
    const res = await fetch(`${ADS_API}/customers/${id}/googleAds:search`, {
      method: 'POST',
      headers: adsHeaders(accessToken, loginCustomerId),
      body: JSON.stringify(pageToken ? { query, pageToken } : { query }),
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(describeAdsError(j, res.status));
    for (const r of (j.results ?? [])) out.push(r);
    pageToken = j.nextPageToken;
  } while (pageToken);
  return out;
}

/** A readable one-liner from a Google Ads API error body. */
export function describeAdsError(body: any, status: number): string {
  const e = body?.error;
  const detail = e?.details?.[0]?.errors?.[0]?.message || e?.message;
  const code = e?.status || e?.details?.[0]?.errors?.[0]?.errorCode;
  return `Google Ads API ${status}${code ? ` ${JSON.stringify(code)}` : ''}${detail ? `: ${detail}` : ''}`;
}
