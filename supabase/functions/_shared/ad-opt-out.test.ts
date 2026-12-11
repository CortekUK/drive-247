import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { adOptedOut, withAdOptOut } from "./ad-opt-out.ts";

const req = (headers: Record<string, string> = {}) => new Request("https://x.supabase.co/functions/v1/f", { headers });

Deno.test("adOptedOut: the site's signal or the browser's GPC header", () => {
  assertEquals(adOptedOut({ adOptOut: true }, req()), true);
  assertEquals(adOptedOut({ fbp: "fb.1.2.3" }, req({ "sec-gpc": "1" })), true);
  assertEquals(adOptedOut({ fbp: "fb.1.2.3" }, req()), false);
  assertEquals(adOptedOut({ adOptOut: "true" }, req()), false); // only a real true counts
  assertEquals(adOptedOut(null, null), false);
  assertEquals(adOptedOut(undefined, req({ "sec-gpc": "0" })), false);
});

Deno.test("withAdOptOut: what the signup record keeps", () => {
  assertEquals(withAdOptOut({ fbc: "x" }, req()), { fbc: "x" });
  assertEquals(withAdOptOut({ fbc: "x" }, req({ "sec-gpc": "1" })), { fbc: "x", adOptOut: true });
  assertEquals(withAdOptOut(null, req({ "sec-gpc": "1" })), { adOptOut: true });
  assertEquals(withAdOptOut(null, req()), null);
});
