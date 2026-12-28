import { describe, expect, it } from "vitest";
import { chargeIsUnpaid, isOpenCardForm, mayLetGo, type UnpaidBooking, type UnpaidPayment } from "../../../../supabase/functions/_shared/unpaid-booking-rules";

const MIN = 60_000;
const made = Date.parse("2026-12-28T10:00:00Z");
const card = (over: Partial<UnpaidPayment> = {}): UnpaidPayment => ({
  status: "Pending", paidAt: null, bookingSource: "website", provider: "stripe", createdMs: made, cardForm: true, hostedPage: false, ...over,
});
const booking = (over: Partial<UnpaidBooking> = {}): UnpaidBooking => ({
  status: "Pending", paymentStatus: "pending", approvalStatus: "pending", createdMs: made, onSquare: false,
  plan: { status: "draft", payWay: "card", madeByStaff: false }, payments: [card()], ...over,
});
const at = (minutes: number) => made + minutes * MIN;

describe("01 an unpaid website booking lets go of its car", () => {
  it.each([[0, false], [29, false], [30, true], [31, true], [24 * 60, true], [24 * 60 + 1, false]])(
    "01.1 01.7 %i minutes after it was made: %s", (minutes, expected) => expect(mayLetGo(booking(), at(minutes))).toBe(expected));

  it("01.2 the 30 minutes start again at a new try", () => {
    const again = booking({ payments: [card({ status: "Reversed" }), card({ createdMs: at(20) })] });
    expect(mayLetGo(again, at(40))).toBe(false);
    expect(mayLetGo(again, at(50))).toBe(true);
  });

  it("01.3 a booking whose card form never opened is let go too", () => {
    expect(mayLetGo(booking({ payments: [] }), at(30))).toBe(true);
  });

  it.each([["succeeded", false], ["processing", false], ["requires_capture", false], ["something_new", false],
    ["requires_action", true], ["requires_payment_method", true], ["requires_confirmation", true], ["canceled", true]])(
    "01.4 a charge Stripe calls %s may be closed: %s", (status, expected) => expect(chargeIsUnpaid(status)).toBe(expected));

  it.each<[string, Partial<UnpaidBooking>]>([
    ["paid", { paymentStatus: "fulfilled" }],
    ["active", { status: "Active" }],
    ["approved by staff", { approvalStatus: "approved" }],
    ["made by staff", { plan: { status: "draft", payWay: "card", madeByStaff: true } }],
    ["paid by an emailed link", { plan: { status: "draft", payWay: "link", madeByStaff: false } }],
    ["paid in person", { plan: { status: "draft", payWay: "person", madeByStaff: false } }],
    ["its plan has started", { plan: { status: "active", payWay: "card", madeByStaff: false } }],
    ["a company on Square", { onSquare: true }],
  ])("01.5 left alone: %s", (_what, over) => expect(mayLetGo(booking(over), at(60))).toBe(false));

  it.each<[string, Partial<UnpaidPayment>]>([
    ["money that arrived", { status: "Applied", paidAt: "2026-12-28T10:05:00Z" }],
    ["credit", { status: "Credit" }],
    ["a payment staff started", { bookingSource: "admin" }],
    ["a Stripe page", { hostedPage: true }],
    ["cash waiting", { cardForm: false }],
    ["a refund", { status: "Reversed", paidAt: "2026-12-28T10:05:00Z" }],
  ])("01.6 left alone when it also has %s", (_what, over) => {
    expect(mayLetGo(booking({ payments: [card(), card(over)] }), at(60))).toBe(false);
    expect(isOpenCardForm(card(over))).toBe(false);
  });
});
