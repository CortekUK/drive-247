// Hamza, 22 Dec: a new owner who signs in with an emailed code is not asked for
// a second one. Runs the REAL custom-auth-email and signup-verify-email against
// an in-memory Supabase Auth. No network, no keys, nothing deployed.
//
//   deno test -A --no-check supabase/functions/_tests/signin-code-confirms-email_test.ts
// deno-lint-ignore-file no-explicit-any
const SECRET = btoa("a-test-secret-of-some-length");
for (const [k, v] of Object.entries({
  SUPABASE_URL: "http://supabase.test",
  SUPABASE_SERVICE_ROLE_KEY: "service-key",
  SUPABASE_ANON_KEY: "anon-key",
  SIGNUP_OTP_PEPPER: "test-pepper",
  RESEND_API_KEY: "re_test",
  SEND_EMAIL_HOOK_SECRET: `v1,whsec_${SECRET}`,
})) Deno.env.set(k, v);
const { Webhook } = await import("https://esm.sh/standardwebhooks@1.0.0");

const ID = "11111111-1111-4111-8111-111111111111";
let account: any;
let staff = true;
let emails = 0;
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });
const realFetch = globalThis.fetch;
globalThis.fetch = async (input: any, init?: any) => {
  const req = input instanceof Request && !init ? input : new Request(input, init);
  const url = new URL(req.url);
  if (url.protocol === "file:" || url.host.endsWith("esm.sh") || url.host === "deno.land") return realFetch(input, init);
  if (url.host === "api.resend.com") { emails++; return json({ id: "em" }); }
  if (url.pathname.startsWith("/rest/v1/")) {
    if (url.pathname.endsWith("/app_users") && staff) return json([{ tenant_id: null }]);
    return json([]);
  }
  if (url.pathname === "/auth/v1/user" || (url.pathname === `/auth/v1/admin/users/${ID}` && req.method === "GET")) return json(account);
  if (url.pathname === `/auth/v1/admin/users/${ID}` && req.method === "PUT") {
    const b = await req.json();
    account.app_metadata = { ...account.app_metadata, ...b.app_metadata };
    return json(account);
  }
  throw new Error(`unexpected call ${req.method} ${req.url}`);
};

const handlers = new Map<string, (r: Request) => Promise<Response>>();
let loading = "";
Object.defineProperty(Deno, "serve", { configurable: true, writable: true, value: (h: any) => { handlers.set(loading, h); return { finished: Promise.resolve() }; } });
for (const name of ["custom-auth-email", "signup-verify-email"]) { loading = name; await import(`../${name}/index.ts`); }

const eq = (a: unknown, b: unknown, what: string) => {
  if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`);
};
const reset = (pending = true, isStaff = true) => {
  staff = isStaff;
  emails = 0;
  account = { id: ID, email: "new@example.com", aud: "authenticated", app_metadata: { d247_signup_email_pending: pending, d247_signup_password_pending: true, d247_signup: { v: 1, slug: "keep-me" } } };
};
async function sendCode(token: string, type = "magiclink", path = "/login?otp=1") {
  const body = JSON.stringify({ user: { id: ID, email: account.email, user_metadata: {} }, email_data: { token, token_hash: "h", redirect_to: `https://x.portal.drive-247.com${path}`, email_action_type: type, site_url: "https://drive-247.com" } });
  const at = new Date();
  const sig = new Webhook(SECRET).sign("msg_1", at, body);
  const r = await handlers.get("custom-auth-email")!(new Request("http://supabase.test/f", { method: "POST", body, headers: { "webhook-id": "msg_1", "webhook-timestamp": String(Math.floor(at.getTime() / 1000)), "webhook-signature": sig } }));
  eq(r.status, 200, "email hook");
  eq(emails, 1, "one email");
}
async function verify(code: string) {
  const r = await handlers.get("signup-verify-email")!(new Request("http://supabase.test/f", { method: "POST", headers: { Authorization: "Bearer t", "Content-Type": "application/json" }, body: JSON.stringify({ action: "verify", code }) }));
  return { status: r.status, ...(await r.json()) };
}

Deno.test("the emailed sign-in code confirms the email, and the password is still owed", async () => {
  reset();
  await sendCode("482913");
  eq(JSON.stringify(account).includes("482913"), false, "the code itself is never stored");
  eq((await verify("482913")).ok, true, "accepted");
  eq(account.app_metadata.d247_signup_email_pending, false, "email confirmed");
  eq(account.app_metadata.d247_signup_password_pending, true, "password still owed");
  eq(account.app_metadata.d247_signup.slug, "keep-me", "signup details kept");
  eq(account.app_metadata.d247_signup.otp, undefined, "code spent");
});
Deno.test("a wrong code is refused and the email stays unconfirmed", async () => {
  reset();
  await sendCode("482913");
  const r = await verify("000000");
  eq([r.status, r.attemptsRemaining], [400, 4], "refused");
  eq(account.app_metadata.d247_signup_email_pending, true, "still pending");
});
Deno.test("a Forgot password code confirms the email too", async () => {
  reset();
  await sendCode("739201", "recovery", "/reset-password?otp=1");
  eq((await verify("739201")).ok, true, "accepted");
  eq(account.app_metadata.d247_signup_email_pending, false, "email confirmed");
});
Deno.test("nothing is kept for a confirmed owner, a customer, or a reset link", async () => {
  reset(false);
  await sendCode("482913");
  eq(account.app_metadata.d247_signup.otp, undefined, "confirmed owner");
  reset(true, false);
  await sendCode("482913");
  eq(account.app_metadata.d247_signup.otp, undefined, "customer");
  reset();
  await sendCode("482913", "recovery", "/reset-password");
  eq(account.app_metadata.d247_signup.otp, undefined, "reset link");
});
