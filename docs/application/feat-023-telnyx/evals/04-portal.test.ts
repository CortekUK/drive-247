// feat-023 · spec 04 · The new portal shows Telnyx, the old one keeps Twilio.
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const ROOT = fileURLToPath(new URL("../../../../", import.meta.url));
const source = (p: string) => readFileSync(`${ROOT}${p}`, "utf8").replace(/\r\n/g, "\n");
const P = "apps/portal/src/app/(dashboard)/integrations/_panels/";
const PANELS = ["twilio-setup.tsx", "twilio-messages.tsx", "twilio-messages-data.ts", "twilio-calling.tsx", "twilio-test-ring.tsx", "twilio-test-text.tsx", "registry.ts", "_intros.ts"];

describe("04 the portal", () => {
  it("04.1 the voice hooks follow the company's provider, same shape", () => {
    const voice = source("apps/portal/src/hooks/use-twilio-voice.ts");
    expect(voice).toContain("return provider === 'twilio' ? 'manage-twilio-voice' : 'manage-telnyx-voice';");
    const call = source("apps/portal/src/hooks/use-voice-call.ts");
    expect(call).toContain("const telnyx = useTelnyxVoiceCall(provider === 'telnyx');");
    expect(call).toContain("const twilio = useTwilioVoiceCall(provider === 'twilio');");
    expect(call).toContain("if (active && voiceStatus?.isEnabled && !deviceRef.current");
    expect(source("apps/portal/src/hooks/use-telnyx-voice-call.ts")).toContain("if (active && voiceStatus?.isEnabled && !clientRef.current");
    const tel = source("apps/portal/src/hooks/use-telnyx-voice-call.ts");
    for (const k of ["makeCall,", "endCall,", "toggleMute,", "toggleHold,", "acceptCall,", "rejectCall,", "initializeDevice,", "isDeviceReady:"]) expect(tel).toContain(k);
    expect(source("apps/portal/package.json")).toContain('"@telnyx/webrtc"');
  });

  it("04.2 the cards are Telnyx everywhere they are named; v2 panels say no Twilio", () => {
    expect(source(`${P}registry.ts`)).toContain('"Telnyx Messages": { Panel: TelnyxMessagesPanel');
    expect(source(`${P}registry.ts`)).toContain('"Telnyx Calling": { Panel: TelnyxCallingPanel');
    const board = source("apps/portal/src/app/(dashboard)/integrations/integrations-board.tsx");
    expect(board).toContain('{ name: "Telnyx Messages", category: "Messaging", description: "SMS notifications, reminders & 2-way chat.", domain: "telnyx.com" }');
    expect(board).toContain('{ name: "Telnyx Calling", category: "Calling", description: "Call forwarding, voicemail & recordings.", domain: "telnyx.com" }');
    expect(source("apps/portal/src/lib/integration-billing/catalog.ts")).toContain("{ key: 'twilio_messages', name: 'Telnyx Messages' }");
    expect(source("apps/portal/src/lib/lean-areas.ts")).toContain("return 'Telnyx Messages';");
    expect(source("apps/portal/src/components/settings-v2/lockbox-templates-v2.tsx")).toContain("/integrations?open=Telnyx%20Messages");
    expect(source("apps/admin/lib/integration-pricing.ts")).toContain("{ key: 'twilio_calling', name: 'Telnyx Calling'");
    // What a person sees, and what is called. Code comments may still tell the Twilio history.
    const code = (t: string) => t.replace(/\{\/\*[\s\S]*?\*\/\}/g, "").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
    for (const f of PANELS) expect(code(source(P + f)), f).not.toMatch(/Twilio|twilio\.com|manage-twilio-|twilio-numbers-v2|twilio-voice-test-v2/);
  });

  it("04.3 step 1 asks for one API key; the browser never reads it", () => {
    const setup = source(`${P}twilio-setup.tsx`);
    expect(setup).toContain("Keys &amp; Credentials</span> → API Keys");
    expect(setup).toContain('label={keyWrong ? "Starts with KEY" : "API key"}');
    expect(setup).not.toMatch(/Account SID|Auth Token/);
    const data = source(`${P}twilio-messages-data.ts`);
    expect(data).toContain('"integration_twilio_sms, telnyx_account_label, twilio_phone_number, telnyx_phone_number_id, telnyx_messaging_profile_id, twilio_connection_verified_at, telnyx_public_key"');
    expect(data).not.toMatch(/telnyx_api_key|api_key_vault/);
  });

  it("04.4 delivery problems use Telnyx codes", () => {
    const data = source(`${P}twilio-messages-data.ts`);
    const table = data.slice(data.indexOf("const ERROR_CODES"), data.indexOf("export function explainErrorCode"));
    for (const c of ["40010", "40329", "40002", "40003"]) expect(table).toMatch(new RegExp(`"${c}": \\{\\s+registration: true`));
    expect(table).toMatch(/"40300": \{\s+registration: false/);
    expect(table).not.toMatch(/"30034"|"21610"/);
  });

  it("04.5 Trax says Telnyx for a company on Telnyx, Twilio for one still on Twilio", () => {
    const t = source("supabase/functions/trax-support/support/integration-status.ts");
    expect(t).toContain("...(commsProvider(tenant) === 'telnyx' ? [telnyxSms(tenant), telnyxVoice(tenant)] : [twilioSms(tenant), twilioVoice(tenant)]),");
  });

  it("04.6 v1 settings: Telnyx screens on Telnyx, Twilio + Move to Telnyx while on Twilio; Twilio webhooks unchanged", () => {
    const comm = source("apps/portal/src/components/settings/communication-settings.tsx");
    expect(comm).toContain("if (provider === 'telnyx') return <TelnyxCommunicationSettings onBack={onBack} />;");
    expect(comm).toMatch(/<MoveToTelnyxCard \/>\s+<TwilioSmsSettings \/>/);
    const tel = source("apps/portal/src/components/settings/telnyx-communication-settings.tsx");
    expect(tel).toContain("<TelnyxMessagesPanel tenant={panelTenant}");
    expect(tel).toContain("<TelnyxCallingPanel tenant={panelTenant}");
    // Everything this branch changed since it left staging (committed or not).
    const base = execSync("git merge-base HEAD origin/staging", { cwd: ROOT, encoding: "utf8" }).trim();
    const changed = execSync(`git diff --name-only ${base} -- supabase/functions`, { cwd: ROOT, encoding: "utf8" }).split("\n").filter(Boolean);
    const twilio = changed.filter((f) => /supabase\/functions\/(twilio-[^/]+|manage-twilio-[^/]+|process-call-recording)\//.test(f));
    expect(twilio).toEqual(["supabase/functions/manage-twilio-connection/index.ts"]);
  });
});
