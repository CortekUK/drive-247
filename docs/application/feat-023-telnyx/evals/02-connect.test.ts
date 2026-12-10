// feat-023 · spec 02 · Connecting a Telnyx account and number (source of manage-telnyx-connection,
// plus the Telnyx client's key check against a fake Telnyx).
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import { validateTelnyxKey } from "../../../../supabase/functions/_shared/telnyx-client";

const source = (p: string) => readFileSync(fileURLToPath(new URL(`../../../../${p}`, import.meta.url)), "utf8").replace(/\r\n/g, "\n");
const FN = source("supabase/functions/manage-telnyx-connection/index.ts");
const SQL = source("supabase/migrations/20261210120000_telnyx_v2.sql");
const action = (name: string) => {
  const i = FN.indexOf(`case '${name}': {`);
  return FN.slice(i, FN.indexOf("\n      }\n", i));
};

afterEach(() => vi.unstubAllGlobals());

describe("02 connecting Telnyx", () => {
  it("02.1 admins only, own company, any portal", () => {
    expect(FN).toContain("if (!appUser.is_super_admin && !['head_admin', 'admin'].includes(appUser.role))");
    expect(FN).toContain("if (appUser.is_super_admin && typeof bodyTenantId === 'string') tenantId = bodyTenantId;");
    expect(FN).not.toContain("portal_experience");
  });

  it("02.10 connecting Telnyx switches a Twilio company over; before that Telnyx stays hands-off", () => {
    expect(FN).toContain("const onTwilio = commsProvider(tenant) === 'twilio';");
    const store = FN.slice(FN.indexOf("const store = async"), FN.indexOf("switch (action) {"));
    const sw = store.slice(store.indexOf("if (onTwilio) {"), store.indexOf("// Calling is on"));
    for (const k of ["storeTwilioAuthToken(admin, tenantId!, null)", "storeTwilioApiKeySecret(admin, tenantId!, null)", "twilio_account_sid: null", "twilio_phone_number_sid: null", "twilio_messaging_service_sid: null", "twilio_twiml_app_sid: null", "twilio_api_key_sid: null", "twilio_voice_enabled: false"]) {
      expect(sw).toContain(k);
    }
    expect(sw).not.toMatch(/fetch\(|twilioFetch/);
    expect(FN).toContain("provider: onTwilio ? 'twilio' : 'telnyx',");
    expect(FN).toContain("if (onTwilio || !tenant.twilio_phone_number || !tenant.integration_twilio_sms) {");
    const d = FN.slice(FN.indexOf("if (action === 'disconnect') {"), FN.indexOf("if (action === 'set-public-key') {"));
    expect(d).toMatch(/if \(onTwilio\) \{[\s\S]*?update\(telnyxOnly as never\)/);
  });

  it("02.11 manage-twilio-connection refuses a brand-new Twilio connection", () => {
    const tw = source("supabase/functions/manage-twilio-connection/index.ts");
    expect(tw).toContain("if (!(current as any)?.twilio_account_sid) {");
    expect(tw).toContain("'New connections use Telnyx. Connect Telnyx under Settings → Messaging.', 409");
  });

  it("02.2 verify checks the key and lists numbers without saving", async () => {
    vi.stubGlobal("fetch", async () => new Response(JSON.stringify({ errors: [{ title: "Authentication failed" }] }), { status: 401 }));
    expect(await validateTelnyxKey("KEY0123456789012345678901")).toEqual({ valid: false, error: "Telnyx did not accept that API key." });
    expect(await validateTelnyxKey("short")).toMatchObject({ valid: false });
    const v = action("verify");
    expect(v).toContain("listOwnedNumbers(apiKey)");
    expect(v).not.toMatch(/storeTelnyx|\.update\(/);
  });

  it("02.3 search: US/CA/GB, texting numbers, with price", () => {
    expect(FN).toContain("const SUPPORTED_COUNTRIES = ['US', 'CA', 'GB'];");
    const s = action("search");
    expect(s).toContain("voice: !!params.voice");
    expect(s).toContain("monthlyPrice:");
  });

  it("02.4 buy/connect store the key, point the profile at the webhook and save the number", () => {
    const store = FN.slice(FN.indexOf("const store = async"), FN.indexOf("switch (action) {"));
    expect(store).toContain("await storeTelnyxApiKey(admin, tenantId!, apiKey);");
    expect(store).toContain("await ensureWebhookToken(admin, tenantId!)");
    expect(store).toContain("telnyxFnUrl(supabaseUrl, 'telnyx-messaging-webhook', tenantId!, token)");
    expect(store).toContain("await assignNumberToMessagingProfile(apiKey, number.id, profileId);");
    expect(store).toContain("if (!onTwilio && tenant.twilio_voice_enabled && tenant.telnyx_texml_app_id)");
    for (const col of ["twilio_phone_number: number.phoneNumber", "integration_twilio_sms: true", "twilio_connection_verified_at:", "telnyx_account_label: check.label", "telnyx_phone_number_id: number.id", "telnyx_messaging_profile_id: profileId"]) {
      expect(store).toContain(col);
    }
    const c = action("connect");
    expect(c).toContain("can't send texts — pick a number with SMS.");
    expect(c).toContain("can't take calls — pick a number with voice.");
  });

  it("02.5 test returns success:false on a refusal", () => {
    expect(action("test")).toContain("return jsonResponse({ success: false, error:");
  });

  it("02.6 get-status never returns the key or token", () => {
    const g = FN.slice(FN.indexOf("if (action === 'get-status') {"), FN.indexOf("// ---------- everything else"));
    expect(g).toContain("smsWebhookMatches");
    expect(g).not.toMatch(/apiKey:|webhookToken:|token:/);
  });

  it("02.7 disconnect forgets everything on our side only", () => {
    const d = FN.slice(FN.indexOf("if (action === 'disconnect') {"), FN.indexOf("if (action === 'set-public-key') {"));
    expect(d).toContain("storeTelnyxApiKey(admin, tenantId, null)");
    expect(d).toContain("storeTelnyxWebhookToken(admin, tenantId, null)");
    expect(d).toContain("from('telnyx_voice_credentials').delete()");
    expect(d).toContain("integration_twilio_sms: false");
    expect(d).toContain("twilio_voice_enabled: false");
    expect(d).not.toMatch(/telnyx\(|deleteQuietly|DELETE/);
  });

  it("02.8 secrets only through service_role RPCs", () => {
    expect(SQL).toContain("REVOKE ALL ON FUNCTION public.telnyx_get_secrets(uuid) FROM PUBLIC, anon, authenticated;");
    expect(SQL).toContain("GRANT EXECUTE ON FUNCTION public.telnyx_get_secrets(uuid) TO service_role;");
    expect(SQL).toContain("REVOKE ALL ON FUNCTION public.telnyx_set_secret(uuid, text, text) FROM PUBLIC, anon, authenticated;");
    expect(SQL).toContain("REVOKE ALL ON public.telnyx_voice_credentials FROM anon, authenticated;");
    expect(SQL).toContain("ALTER TABLE public.telnyx_voice_credentials ENABLE ROW LEVEL SECURITY;");
  });
});
