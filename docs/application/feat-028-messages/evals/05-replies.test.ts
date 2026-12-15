// feat-028 · spec 05 · The reply address and what is kept of a reply. Pure code, no network.
import { describe, expect, it } from "vitest";
import { replyAddress, chatFromReply, newPartOfReply, htmlToText, replySetup } from "../../../../supabase/functions/_shared/email-reply";

const CHAT = "4e8c6ad6-d149-4f55-83bb-8ff5035a603f", KEY = "test-secret", DOMAIN = "reply.drive-247.com";

describe("05 email replies", () => {
  it("05.1 a reply domain gives a Reply-To and the 'you can reply' footer", async () => {
    const r = await replySetup(CHAT, "Northwind", (k) => ({ MESSAGES_REPLY_DOMAIN: DOMAIN, MESSAGES_REPLY_SECRET: KEY } as Record<string, string>)[k]);
    expect(r.replyTo).toMatch(new RegExp(`^msg\\+${CHAT}\\.[0-9a-f]{20}@${DOMAIN.replace(/\./g, "\\.")}$`));
    expect(r.footer).toBe("This message was sent from Northwind. You can reply to this email.");
  });
  it("05.1 no reply domain: no Reply-To and the 'do not reply' footer", async () => {
    const r = await replySetup(CHAT, "Northwind", () => undefined);
    expect(r.replyTo).toBeNull();
    expect(r.footer).toBe("This message was sent from Northwind. Please do not reply directly to this email.");
  });
  it("05.2 the address leads back to its chat, and only with the right signature", async () => {
    const a = (await replyAddress(CHAT, KEY, DOMAIN))!;
    expect(await chatFromReply([`Reply <${a}>`], KEY)).toBe(CHAT);
    expect(await chatFromReply([a], "another-secret")).toBeNull();
    expect(await chatFromReply([a.replace(/\.([0-9a-f])/, (_, c) => "." + (c === "a" ? "b" : "a"))], KEY)).toBeNull();
    expect(await chatFromReply([`msg+${CHAT}@${DOMAIN}`], KEY)).toBeNull();
    expect(await chatFromReply([a.replace(/[0-9a-f]@/, "@")], KEY)).toBeNull();
    expect(await chatFromReply(["someone@else.com"], KEY)).toBeNull();
  });
  it.each([
    ["Yes, 10am works.\n\nOn Mon, 15 Dec 2026 at 12:18, Northwind <noreply@drive-247.com> wrote:\n> Your car", "Yes, 10am works."],
    ["Fine\n> quoted line", "Fine"],
    ["Ok\n\n-----Original Message-----\nFrom: x", "Ok"],
    ["Thanks\n\nSent from my iPhone", "Thanks"],
    ["Great\n\nFrom: Northwind <noreply@drive-247.com>\nSent: Monday", "Great"],
  ])("05.3 only the new words are kept: %j", (text, expected) => {
    expect(newPartOfReply(text)).toBe(expected);
  });
  it("05.3 at most 4000 characters, and HTML becomes text", () => {
    expect(newPartOfReply("a".repeat(5000)).length).toBe(4000);
    expect(htmlToText("<div>Sure, <b>see</b> you &amp; thanks</div>").trim()).toBe("Sure, see you & thanks");
  });
});
