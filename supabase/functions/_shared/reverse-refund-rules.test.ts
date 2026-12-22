// Reversing a payment clears the refund recorded against it. Run:
//   deno test --no-lock --no-config supabase/functions/_shared/reverse-refund-rules.test.ts
import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { isHandRecordedRefund, planRefundClearing } from "./reverse-refund-rules.ts";

const refund = (id: string, amount: number, reference = "Refund: never arrived", created_at = "2026-12-19T18:32:07Z") =>
  ({ id, amount, reference, created_at });

Deno.test("R-8bd483: the refund goes with the payment it was recorded against", () => {
  assertEquals(planRefundClearing(200, 0, [refund("a", -200)]), { remove: ["a"], reduce: [], cleared: 200, left: 0 });
});

Deno.test("no refund: nothing to clear", () => {
  assertEquals(planRefundClearing(200, 0, []), { remove: [], reduce: [], cleared: 0, left: 0 });
});

Deno.test("a refund still covered by another payment stays", () => {
  assertEquals(planRefundClearing(200, 200, [refund("a", -200)]).cleared, 0);
});

Deno.test("only the part no longer covered is cleared", () => {
  assertEquals(planRefundClearing(150, 50, [refund("a", -200)]), {
    remove: [], reduce: [{ id: "a", amount: -50 }], cleared: 150, left: 0,
  });
});

Deno.test("never clears more than the reversed payment had paid", () => {
  assertEquals(planRefundClearing(20, 0, [refund("a", -50)]), {
    remove: [], reduce: [{ id: "a", amount: -30 }], cleared: 20, left: 0,
  });
});

Deno.test("newest refund first", () => {
  const plan = planRefundClearing(50, 50, [
    refund("old", -50, "Refund: first", "2026-12-01T10:00:00Z"),
    refund("new", -50, "Refund: second", "2026-12-02T10:00:00Z"),
  ]);
  assertEquals(plan.remove, ["new"]);
});

Deno.test("a real card refund is never touched", () => {
  const card = refund("a", -200, "Refund: returned (Stripe: re_123)");
  assertEquals(planRefundClearing(200, 0, [card]), { remove: [], reduce: [], cleared: 0, left: 200 });
});

Deno.test("cents do not drift, and text amounts from the database work", () => {
  assertEquals(planRefundClearing("0.30", "0.10", [{ ...refund("a", 0), amount: "-0.40" }]).reduce, [{ id: "a", amount: -0.1 }]);
});

Deno.test("what counts as recorded by hand", () => {
  assertEquals(isHandRecordedRefund("Refund: payment was never recieved "), true);
  assertEquals(isHandRecordedRefund("Refund: a (Stripe: re_1); Refund: b"), false);
  assertEquals(isHandRecordedRefund("Deposit deducted for excess mileage"), false);
  assertEquals(isHandRecordedRefund("Rejection refund: Booking rejected"), false);
  assertEquals(isHandRecordedRefund(null), false);
});
