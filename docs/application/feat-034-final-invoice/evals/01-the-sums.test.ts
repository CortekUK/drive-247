import { describe, expect, it } from "vitest";
import {
  buildFinalInvoice, fillInvoiceSlot, invoiceFingerprint, invoiceHtml, withInvoiceSlot, type FinalInvoiceInput,
} from "../../../../supabase/functions/_shared/final-invoice-rules";

// Spec 01. Every expected figure below was worked out by hand (see its table).
const money = (c: number) => `${c < 0 ? "-" : ""}$${(Math.abs(c) / 100).toFixed(2)}`;
const charge = (category: string, amount: number, owed = 0, extra = {}) => ({ type: "Charge", category, amount: String(amount), remaining_amount: String(owed), ...extra });
const paid = (id: string, date: string, amount: number, method = "card") => ({ payment_id: id, amount_applied: String(amount), payments: { payment_date: date, method } });
const ext = (n: number, from: string, to: string, total: number, display_status = "paid") => ({ id: `e${n}`, sequence_number: n, previous_end_date: from, new_end_date: to, total_amount: total, display_status });
const build = (o: Partial<FinalInvoiceInput>) =>
  buildFinalInvoice({ startDate: "2026-10-09", endDate: "2026-10-16", entries: [], extensions: [], applications: [], fines: [], money, ...o });
const figures = (i: ReturnType<typeof build>) => [i.subtotalCents, i.taxCents, i.totalCents, i.paidCents, i.refundedCents, i.balanceCents];

const booking = [charge("Rental", 345), charge("Tax", 24.15)];
const row1 = build({ entries: booking, applications: [paid("p1", "2026-10-09", 345), paid("p1", "2026-10-09", 24.15)] });
const row2 = build({
  endDate: "2026-10-30",
  entries: [...booking,
    charge("Extension Rental", 345, 0, { extension_id: "e1" }), charge("Extension Tax", 24.15, 0, { extension_id: "e1" }),
    charge("Extension Rental", 345, 345, { extension_id: "e2" }), charge("Extension Tax", 24.15, 24.15, { extension_id: "e2" }),
    charge("Fine", 1400, 1400, { reference: "FINE-f1" })],
  extensions: [ext(2, "2026-10-23", "2026-10-30", 369.15, "awaiting_payment"), ext(1, "2026-10-16", "2026-10-23", 369.15)],
  applications: [paid("p2", "2026-10-16", 369.15), paid("p1", "2026-10-09", 369.15)],
  fines: [{ id: "f1", type: "Toll", reference_no: "T-77", amount: 1400, status: "Open" }],
});
const row3 = build({
  entries: [...booking, charge("Extension Rental", 300, 200, { extension_id: "e1" }), charge("Extension Tax", 21, 21, { extension_id: "e1" })],
  extensions: [ext(1, "2026-10-16", "2026-10-23", 321, "cancelled")],
  applications: [paid("p1", "2026-10-09", 369.15), paid("p2", "2026-10-17", 100)],
});
const row4 = build({ entries: [charge("Rental", 200), charge("Adjustment", -50), charge("Excess Mileage", 100.75, 100.75)], applications: [paid("p1", "2026-10-09", 150, "cash")] });
const row5 = build({ entries: [...booking, { type: "Refund", category: "Rental", amount: "-45.00" }], applications: [paid("p1", "2026-10-09", 369.15)] });
const row6 = build({ entries: [...booking, charge("Excess Mileage", 80), { type: "Refund", category: "Security Deposit", amount: "-80.00" }], applications: [paid("p1", "2026-10-09", 449.15)] });
const row7 = build({ entries: booking, applications: [paid("p1", "2026-10-09", 300)] });
const row8 = build({ entries: booking, applications: [paid("p1", "2026-10-09", 369.15)], fines: [{ id: "f9", type: "Parking", amount: 60, status: "Open" }, { id: "f8", type: "Toll", amount: 25, status: "Waived" }] });

describe("01 the final invoice", () => {
  it.each([
    [1, row1, [34500, 2415, 36915, 36915, 0, 0]],
    [2, row2, [243500, 7245, 250745, 73830, 0, 176915]],
    [3, row3, [44500, 2415, 46915, 46915, 0, 0]],
    [4, row4, [25075, 0, 25075, 15000, 0, 10075]],
    [5, row5, [34500, 2415, 36915, 36915, 4500, 0]],
    [6, row6, [42500, 2415, 44915, 44915, 0, 0]],
    [7, row7, [34500, 2415, 36915, 36915, 0, 0]],
    [8, row8, [40500, 2415, 42915, 36915, 0, 6000]],
  ] as const)("01.1 #%i total less paid is the balance, to the cent", (_n, invoice, expected) => {
    expect(figures(invoice)).toEqual(expected);
    expect(invoice.totalCents - invoice.paidCents).toBe(invoice.balanceCents);
    expect(invoice.payments.reduce((a, p) => a + p.cents, 0)).toBe(invoice.paidCents);
  });

  it("01.2 the rental is for the days first booked, and each extension is its own line in order", () => {
    expect(row2.lines.map((l) => l.label)).toEqual([
      "Rental, Oct 9, 2026 to Oct 16, 2026", "Extension, Oct 16, 2026 to Oct 23, 2026", "Extension, Oct 23, 2026 to Oct 30, 2026", "Fine: Toll (T-77)",
    ]);
  });
  it("01.3 tax on the rental and on extensions is one line", () => expect(row2.taxCents).toBe(7245));
  it("01.4 the unpaid part of a cancelled extension is not owed; what was paid on it still shows", () => {
    expect(row3.lines[1]).toEqual({ label: "Extension, Oct 16, 2026 to Oct 23, 2026", cents: 10000 });
  });
  it("01.5 an open fine that was never billed is added; a waived one is not", () => {
    expect(row8.lines.filter((l) => l.label.startsWith("Fine"))).toEqual([{ label: "Fine: Parking", cents: 6000 }]);
  });
  it("01.6 payments are listed one by one, oldest first", () => {
    expect(row2.payments).toEqual([{ label: "Card, Oct 9, 2026", cents: 36915 }, { label: "Card, Oct 16, 2026", cents: 36915 }]);
    expect(row4.payments[0].label).toBe("Cash, Oct 9, 2026");
  });
  it("01.7 payments that do not explain the charges become one line, and staff are warned", () => {
    expect(row7.payments).toEqual([{ label: "Payments and credits", cents: 36915 }]);
    expect(row7.warnings.join()).toContain("$300.00");
  });
  it("01.8 staff are warned about extensions after the end date, and about money still owed", () => {
    const late = build({ endDate: "2026-10-23", entries: booking, extensions: [ext(1, "2026-10-16", "2026-10-23", 369.15), ext(2, "2026-10-23", "2026-10-30", 369.15)], applications: [paid("p1", "2026-10-09", 369.15)] });
    expect(late.warnings).toHaveLength(1);
    expect(late.warnings[0]).toContain("An extension is for days after the rental's end date, Oct 23, 2026 ($369.15 with tax)");
    expect(row2.warnings).toEqual(["$1769.15 is still unpaid. The email will show it as the balance due."]);
    expect(row1.warnings).toEqual([]);
  });
  it("01.9 any change to what is printed changes the fingerprint", () => {
    expect(invoiceFingerprint(row1)).toBe(invoiceFingerprint(build({ entries: booking, applications: [paid("p1", "2026-10-09", 369.15)] })));
    expect(invoiceFingerprint(row1)).not.toBe(invoiceFingerprint(row5));
  });
  it("01.10 the invoice goes where the template says, once, or at the end", () => {
    const fill = (t: string) => fillInvoiceSlot(withInvoiceSlot(t), "<table>$& I</table>");
    expect(fill("<p>a</p><p><strong>{{invoice}}</strong></p><p>b</p>")).toBe("<p>a</p><table>$& I</table><p>b</p>");
    expect(fill("<p>a</p>")).toBe("<p>a</p>\n<table>$& I</table>");
    expect(fill("{{invoice}}<p>{{invoice}}</p>")).toBe("<table>$& I</table>");
  });
  it("01.11 words typed by people are printed as words, never as HTML", () => {
    const i = build({ entries: [charge("Fine", 5, 5, { reference: "FINE-x" })], fines: [{ id: "x", type: "<img src=x>", amount: 5, status: "Open" }] });
    const html = invoiceHtml(i, { money, heading: "Final invoice <1>", accent: "red;x" });
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;img src=x&gt;");
    expect(html).not.toContain("red;x");
  });
});
