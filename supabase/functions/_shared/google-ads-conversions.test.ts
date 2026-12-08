import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { buildPaidConversionRequest, normalizeEmailForGoogle } from "./google-ads-conversions.ts";

Deno.test("normalizes emails the way Google asks", () => {
  assertEquals(normalizeEmailForGoogle("  Jane.Doe+ads@Gmail.com "), "janedoe@gmail.com");
  assertEquals(normalizeEmailForGoogle("jane.doe+x@example.com"), "jane.doe+x@example.com");
});

Deno.test("builds one Data Manager event with the click id, value and hashed email", async () => {
  const body = await buildPaidConversionRequest(
    { invoiceId: "in_1", amountCents: 9900, currency: "usd", paidAt: 1796745600, gclid: "abc123456789", email: "a@b.com" },
    { customerId: "1234567890", conversionActionId: "987" },
  );
  assertEquals(body.destinations[0], {
    operatingAccount: { accountType: "GOOGLE_ADS", accountId: "1234567890" },
    productDestinationId: "987",
  });
  const event = body.events[0] as Record<string, any>;
  assertEquals(event.transactionId, "in_1");
  assertEquals(event.conversionValue, 99);
  assertEquals(event.currency, "USD");
  assertEquals(event.eventSource, "WEB");
  assertEquals(event.adIdentifiers, { gclid: "abc123456789" });
  assertEquals(event.eventTimestamp, "2026-12-08T16:00:00.000Z");
  assertEquals(event.userData.userIdentifiers[0].emailAddress.length, 64);
  assertEquals(body.encoding, "HEX");
});

Deno.test("signs the service account JWT with RS256 so Google can verify it", async () => {
  const { signServiceAccountJwt } = await import("./google-ads-conversions.ts");
  const pair = await crypto.subtle.generateKey(
    { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
    true,
    ["sign", "verify"],
  );
  const pkcs8 = new Uint8Array(await crypto.subtle.exportKey("pkcs8", pair.privateKey));
  const pem = `-----BEGIN PRIVATE KEY-----\n${btoa(String.fromCharCode(...pkcs8)).replace(/.{64}/g, "$&\n")}\n-----END PRIVATE KEY-----\n`;
  const jwt = await signServiceAccountJwt({ client_email: "sa@project.iam.gserviceaccount.com", private_key: pem }, 1796745600);
  const [h, c, sig] = jwt.split(".");
  const fromB64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - s.length % 4) % 4)), (ch) => ch.charCodeAt(0));
  const claims = JSON.parse(new TextDecoder().decode(fromB64url(c)));
  assertEquals(JSON.parse(new TextDecoder().decode(fromB64url(h))), { alg: "RS256", typ: "JWT" });
  assertEquals(claims.iss, "sa@project.iam.gserviceaccount.com");
  assertEquals(claims.scope, "https://www.googleapis.com/auth/datamanager");
  assertEquals(claims.aud, "https://oauth2.googleapis.com/token");
  assertEquals(claims.exp - claims.iat, 3600);
  const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", pair.publicKey, fromB64url(sig), new TextEncoder().encode(`${h}.${c}`));
  assertEquals(ok, true);
});
