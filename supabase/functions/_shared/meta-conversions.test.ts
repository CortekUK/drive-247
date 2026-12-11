// Neema's 10 Dec brief: StartTrial custom_data, AddPaymentInfo ids, team/QA emails.
// deno test supabase/functions/_shared/meta-conversions.test.ts
import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  addPaymentInfoEventId,
  isTeamTestEmail,
  sendAddPaymentInfo,
  sendStartTrial,
  startTrialEventId,
  trialData,
} from "./meta-conversions.ts";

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

// The routes staging cannot show: production's address, a token, no test code.
// fetch is replaced, so nothing reaches Meta.
async function sendAsProduction(
  email: string,
  env: Record<string, string>,
  privacy: { adOptOut?: boolean; headers?: Record<string, string> } = {},
) {
  const sent: Record<string, unknown>[] = [];
  const realFetch = globalThis.fetch;
  const saved = new Map<string, string | undefined>();
  const all = { SUPABASE_URL: "https://hviqoaokxvlancmftwuo.supabase.co", META_CAPI_ACCESS_TOKEN: "fake", ...env };
  for (const k of ["SUPABASE_URL", "META_CAPI_ACCESS_TOKEN", "META_CAPI_TEST_EVENT_CODE", "META_CAPI_QA_TEST_EVENT_CODE"]) {
    saved.set(k, Deno.env.get(k));
    if (k in all) Deno.env.set(k, (all as Record<string, string>)[k]); else Deno.env.delete(k);
  }
  globalThis.fetch = ((_url: string, init: RequestInit) => {
    sent.push(JSON.parse(String(init.body)));
    return Promise.resolve(new Response(JSON.stringify({ events_received: 1, fbtrace_id: "t" }), { status: 200 }));
  }) as typeof fetch;
  try {
    const req = new Request("https://x.supabase.co/functions/v1/signup-provision", {
      headers: { "user-agent": "test", "x-forwarded-for": "1.2.3.4", ...(privacy.headers ?? {}) },
    });
    const signals = { sourceUrl: "https://drive-247.com/signup", ...(privacy.adOptOut ? { adOptOut: true } : {}) };
    const input = { userId: "u1", email, fullName: "A B", signals, req };
    await sendStartTrial(input, { cardOnFile: false, plan: "starter_2", promo: "newyear20" });
    await sendAddPaymentInfo(input, { subscriptionId: "sub_1Abc", plan: "starter_2" });
  } finally {
    globalThis.fetch = realFetch;
    for (const [k, v] of saved) v === undefined ? Deno.env.delete(k) : Deno.env.set(k, v);
  }
  return sent;
}

Deno.test("production: a customer goes LIVE with the brief's custom_data", async () => {
  const sent = await sendAsProduction("owner@locomotorcars.com", {});
  assertEquals(sent.length, 2);
  const [trial, card] = sent.map((p) => (p.data as Record<string, unknown>[])[0]);
  assertEquals(sent.some((p) => "test_event_code" in p), false);
  assertEquals([trial.event_name, trial.event_id], ["StartTrial", "u1_trial"]);
  assertEquals(trial.custom_data, { currency: "USD", value: 0, card_on_file: false, plan: "starter", promo: "NEWYEAR20" });
  assertEquals([card.event_name, card.event_id], ["AddPaymentInfo", "card_sub_1Abc"]);
});

Deno.test("production: a team/QA email sends nothing without a code, Test events with one", async () => {
  assertEquals((await sendAsProduction("haris+qa1@gmail.com", {})).length, 0);
  assertEquals((await sendAsProduction("ops@cortek.uk", {})).length, 0);
  const withCode = await sendAsProduction("haris+meta@gmail.com", { META_CAPI_QA_TEST_EVENT_CODE: "TEST123" });
  assertEquals(withCode.map((p) => p.test_event_code), ["TEST123", "TEST123"]);
});

Deno.test("production: an opted-out visitor is never sent (Do Not Sell, GPC, UK/EU without consent)", async () => {
  // The site's signal (the opt-out page, or a UK/EU visitor who has not accepted cookies).
  assertEquals((await sendAsProduction("owner@locomotorcars.com", {}, { adOptOut: true })).length, 0);
  // The browser's Global Privacy Control header on the request.
  assertEquals((await sendAsProduction("owner@locomotorcars.com", {}, { headers: { "sec-gpc": "1" } })).length, 0);
  // Not even to Test events.
  assertEquals((await sendAsProduction("owner@locomotorcars.com", { META_CAPI_TEST_EVENT_CODE: "TEST123" }, { adOptOut: true })).length, 0);
});
