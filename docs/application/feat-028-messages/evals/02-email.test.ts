// feat-028 · spec 02 · Emails sent from Messages. No email is sent here; the QA report has the real one.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { fromHeader } from "../../../../supabase/functions/_shared/conversation-ownership";

const ROOT = fileURLToPath(new URL("../../../../", import.meta.url));
const source = (p: string) => readFileSync(`${ROOT}${p}`, "utf8").replace(/\r\n/g, "\n");
const SENDERS = ["send-email-message", "send-conversation-message-v2"].map((f) => source(`supabase/functions/${f}/index.ts`));

describe("02 email", () => {
  it.each([
    ["Northwind Rentals", '"Northwind Rentals" <a@b.co>'],
    ['Joe "Fast" Cars', '"Joe Fast Cars" <a@b.co>'],
    ["Cars <x@evil.co>", '"Cars x@evil.co" <a@b.co>'],
    ["Two\r\nLines", '"Two Lines" <a@b.co>'],
    ["Smith, Jones & Co", '"Smith, Jones & Co" <a@b.co>'],
  ])("02.1 the From line is safe for a company called %j", (name, expected) => {
    expect(fromHeader(name, "a@b.co")).toBe(expected);
  });

  it("02.2 both senders read only the company name, never the missing email_from column", () => {
    for (const s of SENDERS) {
      expect(s).toMatch(/\.select\(['"]company_name['"]\)/);
      expect(s).toMatch(/from: fromHeader\(fromName, fromEmail\)/);
    }
  });

  it("02.3 symbols typed by staff are shown as typed, never read as HTML", () => {
    for (const s of SENDERS) {
      expect(s).toContain("${escapeHtml(content).replace(/\\n/g,");
      const body = s.match(/const escapeHtml = \(s: string\) =>\s*([\s\S]*?);\n\n/)![1];
      const escape = new Function("s", `return ${body}`) as (s: string) => string;
      expect(escape('< $50 & <b>"x"</b>')).toBe("&lt; $50 &amp; &lt;b&gt;&quot;x&quot;&lt;/b&gt;");
    }
  });
});
