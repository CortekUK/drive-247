// feat-024 · spec 03 · A wrong recovery code changes nothing.
import { readFileSync } from "node:fs";
import { statement, run, equal, ok, STAGING_URL } from "../../eval-kit.mjs";

const ANON = readFileSync(new URL("../../../../.staging-credentials.local", import.meta.url), "utf8")
  .match(/^STAGING_ANON_KEY=(.+)$/m)?.[1]?.trim();

statement("03.7", "A wrong reset code is refused and signs nobody in", async () => {
  // Supabase checks the code itself. An address with no account and a made-up code must be refused.
  const res = await fetch(`${STAGING_URL}/auth/v1/verify`, {
    method: "POST",
    headers: { apikey: ANON, "Content-Type": "application/json" },
    body: JSON.stringify({ type: "recovery", email: "eval024-nobody@example.invalid", token: "000000" }),
  });
  const body = await res.json().catch(() => ({}));
  ok(res.status >= 400, `refused (status ${res.status})`);
  equal(Boolean(body.access_token), false, "a session was handed out");
});

await run(import.meta.url);
