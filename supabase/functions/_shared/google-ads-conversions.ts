// =============================================================================
// google-ads-conversions — "Became paying" sent to Google Ads from the server
// (Google Ads and SEO list, item 4, Dec 8 2026).
//
// The website sends "Trial started" (primary) and "Signup started" (secondary)
// through the Google tag (apps/web/src/lib/google-ads.ts). A trial is not a
// customer, so when Stripe moves the trial to paid (the first non-zero paid
// invoice, subscription-webhook) this sends an offline conversion with the
// amount paid, tied to the ad click kept at signup (signup_attribution: gclid,
// gbraid, wbraid) and the hashed email. Google can then optimize for paying
// customers, not just trials.
//
// It uses Google's Data Manager API (events:ingest). The older Google Ads API
// UploadClickConversions is closed to new set-ups since June 15, 2026
// (developers.google.com/google-ads/api/docs/conversions/upload-clicks).
//   https://developers.google.com/data-manager/api/devguides/events/google-ads/offline/send-events
//
// Set up in Google Ads: a conversion action "Became paying", source "Import →
// clicks" (type UPLOAD_CLICKS), counted once, used as a secondary action until
// there is enough data. Its id is GOOGLE_ADS_PAID_CONVERSION_ACTION_ID.
//
// It signs in as a Google Cloud service account (Ghulam, 8 Dec: a personal
// login's refresh token dies when that person leaves or changes password, and
// after 7 days while the OAuth app is in "Testing"). The service account's
// email is added as a user on the Google Ads account.
//   https://developers.google.com/data-manager/api/devguides/quickstart/set-up-access
//
// Secrets, PRODUCTION ONLY (Ghulam sets them; never in the repo, the front end
// or chat). Staging has none, so staging never sends to the live Ads account:
//   GOOGLE_ADS_SERVICE_ACCOUNT_JSON      the service account's JSON key, the whole file
//   GOOGLE_ADS_CUSTOMER_ID               the Ads account, 10 digits (dashes are fine)
//   GOOGLE_ADS_PAID_CONVERSION_ACTION_ID the "Became paying" action's id
//   GOOGLE_ADS_LOGIN_CUSTOMER_ID         optional: only if the service account was added
//                                        on a manager (MCC) account, that account's id
//
// Any required one missing: nothing is sent, one info line, no error. Never
// throws, gives up after eight seconds, and never blocks the webhook.
// =============================================================================

const LOG = "[google-ads-conversions]";
const ENDPOINT = "https://datamanager.googleapis.com/v1/events:ingest";
const SCOPE = "https://www.googleapis.com/auth/datamanager";
const TOKEN_URL = "https://oauth2.googleapis.com/token";

export interface PaidConversionInput {
  /** The paid invoice: its id is the transaction id, so a retry is counted once. */
  invoiceId: string;
  /** What was paid, in cents. */
  amountCents: number;
  currency: string;
  /** When it was paid (unix seconds). */
  paidAt: number;
  gclid?: string | null;
  gbraid?: string | null;
  wbraid?: string | null;
  email?: string | null;
}

function env(name: string): string {
  return Deno.env.get(name)?.trim() ?? "";
}

function digits(value: string): string {
  return value.replace(/\D/g, "");
}

interface ServiceAccountKey {
  client_email: string;
  private_key: string;
}

/** The service account key from its secret, or null when it is missing or unusable. */
function serviceAccountKey(): ServiceAccountKey | null {
  const raw = env("GOOGLE_ADS_SERVICE_ACCOUNT_JSON");
  if (!raw) return null;
  try {
    const key = JSON.parse(raw);
    if (typeof key?.client_email === "string" && typeof key?.private_key === "string") return key;
  } catch { /* fall through */ }
  console.error(`${LOG} GOOGLE_ADS_SERVICE_ACCOUNT_JSON is set but is not a service account JSON key`);
  return null;
}

/** True when every required secret is set. */
export function googleAdsUploadConfigured(): boolean {
  return Boolean(
    env("GOOGLE_ADS_SERVICE_ACCOUNT_JSON") && digits(env("GOOGLE_ADS_CUSTOMER_ID")) &&
      digits(env("GOOGLE_ADS_PAID_CONVERSION_ACTION_ID")),
  );
}

function base64url(data: Uint8Array | string): string {
  const bytes = typeof data === "string" ? new TextEncoder().encode(data) : data;
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/**
 * The signed JWT a service account trades for an access token (RS256, one hour).
 * Exported for the test, which checks the signature with the matching public key.
 */
export async function signServiceAccountJwt(key: ServiceAccountKey, nowSeconds: number): Promise<string> {
  const pem = key.private_key.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const cryptoKey = await crypto.subtle.importKey(
    "pkcs8",
    der,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const header = base64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = base64url(
    JSON.stringify({ iss: key.client_email, scope: SCOPE, aud: TOKEN_URL, iat: nowSeconds, exp: nowSeconds + 3600 }),
  );
  const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", cryptoKey, new TextEncoder().encode(`${header}.${claims}`));
  return `${header}.${claims}.${base64url(new Uint8Array(signature))}`;
}

/**
 * Google's email normalization: lowercase and trimmed; for gmail.com and
 * googlemail.com, dots before the @ and anything after a + are removed. Pure.
 */
export function normalizeEmailForGoogle(raw: string): string {
  const email = raw.trim().toLowerCase();
  const at = email.lastIndexOf("@");
  if (at < 1) return email;
  let local = email.slice(0, at);
  const domain = email.slice(at + 1);
  if (domain === "gmail.com" || domain === "googlemail.com") {
    local = local.split("+")[0].replace(/\./g, "");
  }
  return `${local}@${domain}`;
}

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** The events:ingest body for one conversion. Pure apart from hashing, so it can be tested. */
export async function buildPaidConversionRequest(
  input: PaidConversionInput,
  ids: { customerId: string; loginCustomerId?: string; conversionActionId: string },
  validateOnly = false,
) {
  const adIdentifiers: Record<string, string> = {};
  if (input.gclid) adIdentifiers.gclid = input.gclid;
  if (input.gbraid) adIdentifiers.gbraid = input.gbraid;
  if (input.wbraid) adIdentifiers.wbraid = input.wbraid;

  const event: Record<string, unknown> = {
    eventTimestamp: new Date(input.paidAt * 1000).toISOString(),
    transactionId: input.invoiceId,
    conversionValue: Math.round(input.amountCents) / 100,
    currency: (input.currency || "usd").toUpperCase(),
    eventSource: "WEB",
  };
  if (Object.keys(adIdentifiers).length) event.adIdentifiers = adIdentifiers;
  if (input.email?.trim()) {
    event.userData = { userIdentifiers: [{ emailAddress: await sha256Hex(normalizeEmailForGoogle(input.email)) }] };
  }

  const destination: Record<string, unknown> = {
    operatingAccount: { accountType: "GOOGLE_ADS", accountId: ids.customerId },
    productDestinationId: ids.conversionActionId,
  };
  if (ids.loginCustomerId) destination.loginAccount = { accountType: "GOOGLE_ADS", accountId: ids.loginCustomerId };

  return {
    destinations: [destination],
    encoding: "HEX",
    events: [event],
    ...(validateOnly ? { validateOnly: true } : {}),
  };
}

async function accessToken(signal: AbortSignal): Promise<string | null> {
  const key = serviceAccountKey();
  if (!key) return null;
  const assertion = await signServiceAccountJwt(key, Math.floor(Date.now() / 1000));
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }),
    signal,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || typeof json.access_token !== "string") {
    console.error(`${LOG} could not get an access token (${res.status}): ${String(json.error ?? "")} ${String(json.error_description ?? "")}`);
    return null;
  }
  return json.access_token;
}

/**
 * Send "Became paying". Returns true when Google accepted it. With
 * `validateOnly`, Google checks the request and stores nothing (for setup
 * tests). A conversion with neither a click id nor an email is skipped.
 */
export async function uploadPaidConversion(input: PaidConversionInput, validateOnly = false): Promise<boolean> {
  if (!googleAdsUploadConfigured()) {
    // Expected on staging and until Ghulam sets the secrets on production: not an error.
    console.log(`${LOG} Google Ads secrets not set; "became paying" for ${input.invoiceId} skipped`);
    return false;
  }
  if (!input.gclid && !input.gbraid && !input.wbraid && !input.email) {
    console.log(`${LOG} ${input.invoiceId}: no click id or email, nothing to match; not sent`);
    return false;
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const token = await accessToken(controller.signal);
    if (!token) return false;
    const body = await buildPaidConversionRequest(
      input,
      {
        customerId: digits(env("GOOGLE_ADS_CUSTOMER_ID")),
        loginCustomerId: digits(env("GOOGLE_ADS_LOGIN_CUSTOMER_ID")) || undefined,
        conversionActionId: digits(env("GOOGLE_ADS_PAID_CONVERSION_ACTION_ID")),
      },
      validateOnly,
    );
    const res = await fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const text = (await res.text()).slice(0, 800);
    if (!res.ok) {
      console.error(`${LOG} "became paying" for ${input.invoiceId} refused (${res.status}): ${text}`);
      return false;
    }
    const via = [input.gclid && "gclid", input.gbraid && "gbraid", input.wbraid && "wbraid", input.email && "hashed email"]
      .filter(Boolean)
      .join(" + ");
    console.log(
      `${LOG} "became paying" ${validateOnly ? "validated" : "sent"} for ${input.invoiceId} (${via}, ${input.amountCents / 100} ${input.currency}): ${text}`,
    );
    return true;
  } catch (e) {
    console.error(`${LOG} "became paying" for ${input.invoiceId} failed (non-fatal):`, e);
    return false;
  } finally {
    clearTimeout(timer);
  }
}
