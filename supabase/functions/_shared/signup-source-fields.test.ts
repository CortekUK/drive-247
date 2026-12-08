import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { signupSourceFields, stripeAttributionMetadata } from "./signup-attribution.ts";

Deno.test("Bryan's PDF keys: source, campaign and landing path on the Stripe customer", () => {
  const fields = signupSourceFields({
    channel: "google",
    utm: { utm_campaign: "turo-alt-search" },
    landingPage: "https://www.drive-247.com/turo-alternative",
  });
  assertEquals(fields, { source: "google_ads", sourceCampaign: "turo-alt-search", sourceLanding: "/turo-alternative" });
  assertEquals(stripeAttributionMetadata(fields), {
    d247_source: "google_ads",
    d247_campaign: "turo-alt-search",
    d247_landing: "/turo-alternative",
  });
});

Deno.test("each channel maps to Ghulam's value; nothing known leaves the keys off", () => {
  assertEquals(signupSourceFields({ channel: "organic" }).source, "organic_search");
  assertEquals(signupSourceFields({ channel: "meta" }).source, "meta_ads");
  assertEquals(signupSourceFields({ channel: "tiktok" }).source, "tiktok_ads");
  assertEquals(signupSourceFields({ channel: "direct" }).source, "direct");
  assertEquals(stripeAttributionMetadata(signupSourceFields({})), {});
});
