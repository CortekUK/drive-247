// eval-stripe-test-proxy · STAGING ONLY · used by docs/application/*/evals/*-stripe.mjs
//
// Ghulam keeps the Stripe test key in Supabase and does not share it. The money
// evals need to call Stripe (test clocks, test subscriptions), so this function
// makes those calls for them with the key it already holds. The key never
// leaves Supabase.
//
// Guards:
//  - only the service role may call it (the evals hold the staging service key);
//  - only a key that starts with sk_test_ is ever used, so it cannot touch live money;
//  - it refuses to run on the production project;
//  - only api.stripe.com/v1/<path> is reached.
const PROD_REF = "hviqoaokxvlancmftwuo";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

function role(req: Request): string | null {
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  try {
    const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    return payload.role ?? null;
  } catch {
    return null;
  }
}

Deno.serve(async (req) => {
  if ((Deno.env.get("SUPABASE_URL") ?? "").includes(PROD_REF)) return json(403, { error: { message: "not on production" } });
  if (req.method !== "POST") return json(405, { error: { message: "POST only" } });
  if (role(req) !== "service_role") return json(401, { error: { message: "service role only" } });

  // Signups bill on the "uae" Stripe account; on staging the other Stripe
  // secret names hold a placeholder.
  const key = Deno.env.get("STRIPE_UAE_TEST_SECRET_KEY") ?? "";
  if (!key.startsWith("sk_test_")) return json(500, { error: { message: "no Stripe test key on this project" } });

  const { path, method = "POST", body = "" } = await req.json().catch(() => ({}));
  if (typeof path !== "string" || !/^[a-z_]+(\/[A-Za-z0-9_-]+)*$/.test(path)) return json(400, { error: { message: "bad path" } });
  if (!["GET", "POST", "DELETE"].includes(method)) return json(400, { error: { message: "bad method" } });

  const url = `https://api.stripe.com/v1/${path}${method === "GET" && body ? `?${body}` : ""}`;
  const res = await fetch(url, {
    method,
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: method === "GET" ? undefined : String(body),
  });
  return new Response(await res.text(), { status: res.status, headers: { "Content-Type": "application/json" } });
});
