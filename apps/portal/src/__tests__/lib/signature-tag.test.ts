import { describe, expect, it } from "vitest";
import { ensureSignatureTag, placeSignatureTag } from "@/lib/agreements-v2/render";

// The built-in template's Signatures section, as Best Ways Cars' active template carries it (10 Dec 2026).
const BUILT_IN =
  "<hr><h2>Signatures</h2><p><strong>Customer Signature:</strong> _______________________________</p>" +
  "<p><strong>Date:</strong> _______________________________</p><p>&nbsp;</p><p><strong>For Best Ways Cars</strong></p>" +
  "<p><strong>Authorized Signature:</strong> _______________________________</p>" +
  "<p><strong>Date:</strong> _______________________________</p>";

describe("placeSignatureTag", () => {
  it("puts the signature and its date on the built-in template's blank lines", () => {
    const out = placeSignatureTag(BUILT_IN);
    expect(out.appended).toBe("");
    expect(out.html).toContain("<p><strong>Customer Signature:</strong> {{@sig1}}</p>");
    expect(out.html).toContain("<p><strong>Date:</strong> {{@date1}}</p><p>&nbsp;</p>");
    // The company's lines are left alone: only the customer signs.
    expect(out.html).toContain("<p><strong>Authorized Signature:</strong> _______________________________</p>");
    expect(out.html.match(/\{\{@sig1\}\}/g)).toHaveLength(1);
    expect(out.html.match(/\{\{@date1\}\}/g)).toHaveLength(1);
    expect(out.html.endsWith("<p><strong>Date:</strong> _______________________________</p>")).toBe(true);
  });

  it("leaves a template that already has the tag unchanged", () => {
    const html = "<p>Signature: {{@sig1}}</p><p>Date: ____</p>";
    expect(placeSignatureTag(html)).toEqual({ html, appended: "" });
    expect(ensureSignatureTag(html)).toBe(html);
  });

  it("appends the signature block when there is no blank signature line", () => {
    const out = placeSignatureTag("<p>Terms.</p>");
    expect(out.html).toBe("<p>Terms.</p>");
    expect(out.appended).toBe("<hr><h3>Signature</h3><p>Customer Signature: {{@sig1}}</p>");
    expect(ensureSignatureTag("<p>Terms.</p>")).toBe("<p>Terms.</p>" + out.appended);
  });

  it("does not move a date that sits past another signature", () => {
    const html = "<p>Customer Signature: ______</p><p>Witness Signature: ______</p><p>Date: ______</p>";
    const out = placeSignatureTag(html);
    expect(out.html).toBe("<p>Customer Signature: {{@sig1}}</p><p>Witness Signature: ______</p><p>Date: ______</p>");
  });

  it("keeps an existing date tag and works on plain text", () => {
    expect(placeSignatureTag("Customer Signature: ____\nDate: {{@date1}}").html).toBe("Customer Signature: {{@sig1}}\nDate: {{@date1}}");
    expect(placeSignatureTag("Customer Signature: ____\nDate: ____").html).toBe("Customer Signature: {{@sig1}}\nDate: {{@date1}}");
  });

  it("is idempotent", () => {
    const once = ensureSignatureTag(BUILT_IN);
    expect(ensureSignatureTag(once)).toBe(once);
  });
});
