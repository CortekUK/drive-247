import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { googleTrialAllowed, googleTrialConversion, parseCityState, phoneE164, splitName } from "./google-trial.ts";

Deno.test("Neema's values: 1.0 USD, the subscription id, plain user details", () => {
  assertEquals(
    googleTrialConversion({
      subscriptionId: "sub_123",
      email: "  Jane.Doe@Gmail.com ",
      fullName: "Jane van Doe",
      phone: "(312) 555-0123",
      cityState: "Austin, Texas",
    }),
    {
      transactionId: "sub_123",
      value: 1.0,
      currency: "USD",
      userData: {
        email: "jane.doe@gmail.com",
        phone_number: "+13125550123",
        address: { first_name: "Jane", last_name: "van Doe", city: "Austin", region: "TX", country: "US" },
      },
    },
  );
});

Deno.test("an unknown field is left out, never sent blank", () => {
  assertEquals(googleTrialConversion({ subscriptionId: "sub_1", email: "a@b.co" }).userData, { email: "a@b.co" });
  assertEquals(googleTrialConversion({ subscriptionId: "sub_1", email: "a@b.co", cityState: "London" }).userData, { email: "a@b.co" });
});

Deno.test("city and state as people type it", () => {
  assertEquals(parseCityState("Miami, FL"), { city: "Miami", region: "FL" });
  assertEquals(parseCityState("Miami FL"), { city: "Miami", region: "FL" });
  assertEquals(parseCityState("Raleigh North Carolina"), { city: "Raleigh", region: "NC" });
  assertEquals(parseCityState("Los Angeles, Calif"), {});
  assertEquals(parseCityState("Houston, TX, USA"), { city: "Houston", region: "TX" });
  assertEquals(parseCityState("St. Louis, Mo."), { city: "St. Louis", region: "MO" });
  assertEquals(parseCityState("Manchester, UK"), {});
  assertEquals(parseCityState(""), {});
});

Deno.test("phones in E.164", () => {
  assertEquals(phoneE164("+1 (312) 555-0123"), "+13125550123");
  assertEquals(phoneE164("312-555-0123"), "+13125550123");
  assertEquals(phoneE164("1 312 555 0123"), "+13125550123");
  assertEquals(phoneE164("+44 7700 900123"), "+447700900123");
  assertEquals(phoneE164("555 0123"), undefined);
  assertEquals(splitName("Cher"), { first_name: "Cher" });
});

Deno.test("who it is sent for", () => {
  const base = { counted: true, teamTestEmail: false, optedOut: false, tagDebug: false };
  assertEquals(googleTrialAllowed(base), "real");
  assertEquals(googleTrialAllowed({ ...base, teamTestEmail: true }), null);
  assertEquals(googleTrialAllowed({ ...base, counted: false }), null);
  assertEquals(googleTrialAllowed({ ...base, optedOut: true }), null);
  assertEquals(googleTrialAllowed({ ...base, counted: false, tagDebug: true }), "debug");
  assertEquals(googleTrialAllowed({ ...base, teamTestEmail: true, tagDebug: true }), "debug");
  assertEquals(googleTrialAllowed({ ...base, optedOut: true, tagDebug: true }), null);
});
