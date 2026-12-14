// feat-028 · spec 04 · The Messages screen.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { startingReplyChannel } from "../../../../apps/portal/src/lib/reply-channel";
import { sendFailureMessage } from "../../../../apps/portal/src/lib/function-error";

const ROOT = fileURLToPath(new URL("../../../../", import.meta.url));
const source = (p: string) => readFileSync(`${ROOT}apps/portal/src/${p}`, "utf8").replace(/\r\n/g, "\n");
const refused = (error: string) => ({ context: new Response(JSON.stringify({ error }), { status: 400 }) });

describe("04 the Messages screen", () => {
  it.each([
    ["voice", true, "sms"],
    ["voice", false, "in_app"],
    ["sms", true, "sms"],
    ["email", true, "email"],
    ["in_app", true, "in_app"],
    [null, true, "in_app"],
  ])("04.1 last message %s, phone on file %s: the reply starts on %s", (last, phone, expected) => {
    expect(startingReplyChannel(last as string | null, phone as boolean)).toBe(expected);
  });

  it("04.1 all three chat screens use that one rule", () => {
    for (const f of ["components/messages-v2/conversation-view.tsx", "components/rentals-v2/rental-detail/rail-messages.tsx", "components/chat/ChatWindow.tsx"])
      expect(source(f)).toContain("startingReplyChannel(");
  });

  it("04.2 a failed send says why, in plain words, and never blames Twilio", async () => {
    expect(await sendFailureMessage(refused("SMS send failed: The 'to' number is not valid."), "sms")).toBe("The text could not be sent. The 'to' number is not valid.");
    expect(await sendFailureMessage(refused("Twilio SMS not configured for this tenant."), "sms")).toBe("The text could not be sent. Texting is not set up yet.");
    expect(await sendFailureMessage(new Error("Edge Function returned a non-2xx status code"), "email")).toBe("The email could not be sent. Try again in a moment.");
    expect(source("contexts/RealtimeChatContext.tsx")).not.toMatch(/Twilio/);
  });

  it("04.3 no chat screen draws the Twilio logo or its red", () => {
    for (const f of ["components/chat/ChatMessageBubble.tsx", "components/chat/ChatWindow.tsx", "components/messages-v2/conversation-view.tsx", "components/messages-v2/conversation-rail.tsx"])
      expect(source(f)).not.toMatch(/F22F46|TwilioIcon/);
  });

  it("04.4 unknown numbers refresh by themselves every 15 seconds", () => {
    expect(source("hooks/use-chat-channels.ts")).toContain("refetchInterval: 15000");
  });

  it("04.5 someone who cannot send sees View only instead of the message box", () => {
    const s = source("components/messages-v2/conversation-view.tsx");
    expect(s).toContain('const mayMessage = canEdit("messages");');
    expect(s).toContain("View only. Your role can read these messages but not send them.");
    expect(s).toContain("if (!mayMessage || disabled[mode]");
  });

  it("04.6 a call is labelled from the direction the server stores", () => {
    expect(source("components/messages-v2/timeline-item.tsx")).toContain('meta.direction === "inbound" || meta.direction === "incoming"');
  });
});
