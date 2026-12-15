// feat-023 · spec 01 · Texts go through Telnyx on the new portal.
// Rules run for real (with a fake Telnyx and a fake database); the wiring inside
// Deno-only files is read from the shipped source.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import { commsProvider as edgeProvider, mapTelnyxStatus } from "../../../../supabase/functions/_shared/telnyx-pure";
import { commsProvider as portalProvider } from "../../../../apps/portal/src/lib/comms-provider-rule";
import { sendTelnyxSms } from "../../../../supabase/functions/_shared/telnyx-client";
import { authenticateTelnyxWebhook } from "../../../../supabase/functions/_shared/telnyx-webhook-auth";

const source = (p: string) => readFileSync(fileURLToPath(new URL(`../../../../${p}`, import.meta.url)), "utf8").replace(/\r\n/g, "\n");
const CLIENT = source("supabase/functions/_shared/twilio-sms-client.ts");
const HOOK = source("supabase/functions/telnyx-messaging-webhook/index.ts");

const TID = "11111111-2222-4333-8444-555555555555";

/** The two calls authenticateTelnyxWebhook makes: tenants lookup + telnyx_get_secrets. */
function fakeDb(opts: { token: string; publicKey?: string | null; tenant?: boolean }) {
  return {
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: opts.tenant === false ? null : { id: TID, telnyx_public_key: opts.publicKey ?? null } }) }) }),
    }),
    rpc: async () => ({ data: [{ api_key: "KEYx", webhook_token: opts.token }], error: null }),
  };
}
const req = (q: string, headers: Record<string, string> = {}) => new Request(`https://x.supabase.co/functions/v1/telnyx-messaging-webhook${q}`, { method: "POST", headers });

afterEach(() => vi.unstubAllGlobals());

describe("01 texts through Telnyx", () => {
  const providerRows: [number, string | null, string | null, "telnyx" | "twilio"][] = [
    [1, "Telnyx account (USD)", null, "telnyx"],
    [2, null, "AC123", "twilio"],
    [3, "Telnyx account (USD)", "AC123", "telnyx"],
    [4, null, null, "telnyx"],
  ];
  it.each(providerRows)("01.0 #%i label %s, twilio sid %s → %s (edge and portal agree)", (_n, label, sid, want) => {
    const row = { telnyx_account_label: label, twilio_account_sid: sid };
    expect(edgeProvider(row)).toBe(want);
    expect(portalProvider(row)).toBe(want);
  });

  it("01.1 a company on Telnyx gets Telnyx credentials; one still on Twilio keeps Twilio", () => {
    expect(CLIENT).toContain("if (commsProvider(data as any) === 'telnyx') {");
    expect(CLIENT).toContain("telnyx_account_label");
    const v2 = CLIENT.slice(CLIENT.indexOf("commsProvider(data as any) === 'telnyx'"), CLIENT.indexOf("// The token lives in Vault"));
    expect(v2).toContain("provider: 'telnyx'");
    expect(v2).toContain("sid: ''");
    expect(v2).toContain("authToken: ''");
    expect(v2).toMatch(/isConfigured: !!\(data as any\)\?\.integration_twilio_sms && !!apiKey && !!phoneNumber/);
    // v1 return is the old one, untouched.
    expect(CLIENT).toMatch(/isConfigured: !!\(data as any\)\?\.integration_twilio_sms,\r?\n  \};/);
  });

  it("01.2 a Telnyx send posts /v2/messages from the business number and returns Telnyx's id", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ data: { id: "40317f1a-msg" } }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const out = await sendTelnyxSms("KEYabc", "+14155550142", "+14155550199", "Hi", { messagingProfileId: "mp-1" });
    expect(out.id).toBe("40317f1a-msg");
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.telnyx.com/v2/messages");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer KEYabc");
    expect(JSON.parse(String(init.body))).toEqual({ from: "+14155550142", to: "+14155550199", text: "Hi", messaging_profile_id: "mp-1" });
  });

  it("01.2 a Telnyx refusal comes back in Telnyx's words, and sendTenantSMS returns it instead of throwing", async () => {
    vi.stubGlobal("fetch", async () => new Response(JSON.stringify({ errors: [{ code: "40310", title: "Invalid 'to' address" }] }), { status: 422 }));
    await expect(sendTelnyxSms("KEYabc", "+1", "+2", "x")).rejects.toThrow("Invalid 'to' address");
    const branch = CLIENT.slice(CLIENT.indexOf("if (credentials.provider === 'telnyx') {"), CLIENT.indexOf("if (!credentials.isConfigured || !credentials.sid"));
    expect(branch).toContain("return { success: true, messageId: sent.id };");
    expect(branch).toContain("return { success: false, error: err.message };");
  });

  it("01.3 no token, a wrong token or an unknown company is refused", async () => {
    const db = fakeDb({ token: "right-token" });
    expect((await authenticateTelnyxWebhook(db, req(""), "{}", "required")).ok).toBe(false);
    expect((await authenticateTelnyxWebhook(db, req(`?tid=${TID}&t=wrong-token`), "{}", "required")).ok).toBe(false);
    expect((await authenticateTelnyxWebhook(db, req(`?tid=not-a-uuid&t=right-token`), "{}", "required")).ok).toBe(false);
    expect((await authenticateTelnyxWebhook(fakeDb({ token: "right-token", tenant: false }), req(`?tid=${TID}&t=right-token`), "{}", "required")).ok).toBe(false);
    const good = await authenticateTelnyxWebhook(db, req(`?tid=${TID}&t=right-token`), "{}", "required");
    expect(good).toMatchObject({ ok: true, tenantId: TID });
  });

  it("01.3 with a saved public key, a missing or wrong signature is refused and a right one passes", async () => {
    const pair = (await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"])) as CryptoKeyPair;
    const pub = Buffer.from(await crypto.subtle.exportKey("raw", pair.publicKey)).toString("base64");
    const db = fakeDb({ token: "tok", publicKey: pub });
    const body = '{"data":{"event_type":"message.received"}}';
    const ts = String(Math.floor(Date.now() / 1000));
    const sig = Buffer.from(await crypto.subtle.sign({ name: "Ed25519" }, pair.privateKey, new TextEncoder().encode(`${ts}|${body}`))).toString("base64");
    const q = `?tid=${TID}&t=tok`;
    expect((await authenticateTelnyxWebhook(db, req(q), body, "required")).ok).toBe(false);
    expect((await authenticateTelnyxWebhook(db, req(q, { "telnyx-signature-ed25519": sig, "telnyx-timestamp": ts }), body + "x", "required")).ok).toBe(false);
    expect((await authenticateTelnyxWebhook(db, req(q, { "telnyx-signature-ed25519": sig, "telnyx-timestamp": ts }), body, "required")).ok).toBe(true);
    // TeXML voice requests may come unsigned; the token alone then decides.
    expect((await authenticateTelnyxWebhook(db, req(q), body, "if-present")).ok).toBe(true);
  });

  it("01.4 a reply lands in the customer's thread or the unknown inbox, once, only for the company's own number", () => {
    expect(HOOK).toContain("if (eventType === 'message.received')");
    expect(HOOK).toMatch(/channel: 'sms',\s+external_id: messageId,\s+external_status: 'delivered',/);
    expect(HOOK).toContain(".from('sms_unknown_threads')");
    expect(HOOK).toContain("const { data: seen } = await supabase.from('chat_channel_messages').select('id').eq('external_id', messageId)");
    expect(HOOK).toContain("normalizeE164(tenant.twilio_phone_number) !== to");
    expect(HOOK).toContain("last_channel: 'sms'");
  });

  it("01.5 sent/finalized set the status and add a log row marked telnyx", () => {
    expect(HOOK).toContain("eventType === 'message.sent' || eventType === 'message.finalized'");
    expect(HOOK).toContain("await applySmsStatus(");
    expect(source("supabase/functions/_shared/sms-delivery.ts")).toContain("db.from(table).update({ external_status: status }).eq('external_id', externalId).or(replaces)");
    expect(HOOK).toContain("provider: 'telnyx',");
    expect(HOOK).toContain("error_code: err?.code ? String(err.code) : null,");
  });

  const rows: [string, string, string][] = [
    ["message.finalized", "delivered", "delivered"],
    ["message.finalized", "delivery_failed", "failed"],
    ["message.finalized", "sending_failed", "failed"],
    ["message.finalized", "delivery_unconfirmed", "sent"],
    ["message.sent", "sent", "sent"],
    ["message.sent", "queued", "queued"],
  ];
  it.each(rows.map((r, i) => [i + 1, ...r] as const))("01.6 #%i %s / %s → %s", (_n, ev, st, want) => {
    expect(mapTelnyxStatus(ev, st)).toBe(want);
  });
});
