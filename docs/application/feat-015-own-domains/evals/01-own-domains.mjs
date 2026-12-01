// Spec 01 · Own domains for every company on the new portal, and in onboarding.
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { statement, run, equal, ok, sql } from "../../eval-kit.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../../../..");

statement("01.1", "Every company on the new portal may connect its own domain; a company on the old portal may not", async () => {
  const [r] = await sql(`select
    (select bool_and(custom_domain_self_serve_allowed(id)) from tenants where portal_experience = 'v2') as v2,
    (select bool_or(custom_domain_self_serve_allowed(id)) from tenants where coalesce(portal_experience, 'v1') <> 'v2') as v1`);
  equal(`${r.v2}/${r.v1 ?? false}`, "true/false", "v2 allowed, v1 not");
});

statement("01.2", "New companies see 'Use your own web domain' in the setup checklist, linking to the screen", async () => {
  const [i] = await sql(`select title, guide_url, is_published from setup_checklist_items where item_key = 'custom_domain'`);
  ok(i && i.is_published, "published");
  equal(i.guide_url, "/integrations?open=Custom%20Domain", "link");
});

statement("01.3", "The drive-247.com subdomain keeps working: the booking site finds the company by either host", async () => {
  const mw = readFileSync(join(ROOT, "apps/booking/src/middleware.ts"), "utf8");
  ok(/custom_booking_domain/.test(mw), "middleware looks up the custom domain");
  ok(/x-tenant-slug|TENANT_HEADER/.test(mw), "and still serves the subdomain");
});

await run(import.meta.url);
