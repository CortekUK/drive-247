// feat-024 · spec 06 · An invite link opens the site it was made on.
import { statement, run, sql, fn, signIn, LOGINS, equal, cleanup } from "../../eval-kit.mjs";

const [{ id: TENANT }] = await sql(`select id from public.tenants where slug = 'northwind'`);

statement("06.1", "An invite link made on staging, a ray site or localhost opens that same site", async () => {
  const token = await signIn(LOGINS.portal);
  const cases = [
    ["https://northwind.portal.ray2.drive-247.com", "https://northwind.ray2.drive-247.com/register/"],
    ["https://northwind.portal.staging.drive-247.com", "https://northwind.staging.drive-247.com/register/"],
    ["http://northwind.portal.localhost:4002", "http://northwind.localhost:3000/register/"],
    ["https://northwind.portal.drive-247.com", "https://northwind.drive-247.com/register/"],
  ];
  for (const [origin, expected] of cases) {
    const res = await fn("create-customer-invite", { tenantId: TENANT, tenantSlug: "northwind" }, { as: token, headers: { Origin: origin } });
    if (res.data?.token) cleanup(() => sql(`delete from public.customer_registration_invites where token = '${res.data.token}'`));
    equal(String(res.data?.url || "").replace(/[0-9a-f-]{36}$/, ""), expected, `link made from ${origin}`);
  }
});

await run(import.meta.url);
