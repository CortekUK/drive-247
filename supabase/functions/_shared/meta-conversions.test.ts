// Neema's 10 Dec brief: StartTrial custom_data, AddPaymentInfo ids, team/QA emails.
// deno test supabase/functions/_shared/meta-conversions.test.ts
import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { addPaymentInfoEventId, isTeamTestEmail, startTrialEventId, trialData } from "./meta-conversions.ts";

Deno.test("StartTrial custom_data: card_on_file, plan, promo, utm", () => {
  assertEquals(
    trialData({ signals: { utm: { utm_source: "facebook", bad: "x" } } }, { cardOnFile: false, plan: "starter", promo: "newyear20" }),
    { currency: "USD", value: 0, card_on_file: false, plan: "starter", promo: "NEWYEAR20", utm_source: "facebook" },
  );
  assertEquals(trialData({ signals: null }, { cardOnFile: true, plan: null, promo: "" }), {
    currency: "USD",
    value: 0,
    card_on_file: true,
  });
});

Deno.test("event ids: one trial per account, one AddPaymentInfo per subscription", () => {
  assertEquals(startTrialEventId("u1"), "u1_trial");
  assertEquals(addPaymentInfoEventId("u1", "sub_1QxYz"), "card_sub_1QxYz");
  assertEquals(addPaymentInfoEventId("u1", null), "u1_addpaymentinfo");
  assertEquals(addPaymentInfoEventId("u1", "not-a-sub"), "u1_addpaymentinfo");
});

Deno.test("team and QA emails", () => {
  for (const e of ["haris+qa1@gmail.com", "x+metalive@gmail.com", "a+prod@gmail.com", "b+qatask@gmail.com", "ops@cortek.uk", "Neema@Drive-247.com", "t@example.com"]) {
    assertEquals(isTeamTestEmail(e), true, e);
  }
  for (const e of ["owner@locomotorcars.com", "someone@gmail.com", "john+cars@gmail.com", "qa@gmail.com", "", null]) {
    assertEquals(isTeamTestEmail(e), false, String(e));
  }
});
