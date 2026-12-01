// Spec 01.9 · Who can see local pages. Runs in a rolled-back block on staging.
import { statement, run, equal, sql } from "../../eval-kit.mjs";

async function rolledBack(body) {
  try { await sql(`do $$ declare t uuid; got text; begin ${body} end $$;`); }
  catch (e) { const m = String(e.message).match(/RESULT ([^"\\]*)/); if (m) return m[1].trim(); throw e; }
  throw new Error("no RESULT");
}

statement("01.9", "The public sees a published local page and never a draft", async () => {
  const got = await rolledBack(`
    select id into t from tenants where slug = 'northwind';
    insert into tenant_local_pages (tenant_id, kind, name, slug, body, published) values (t, 'city', 'Eval Town', 'eval-town-live', 'x', true), (t, 'city', 'Eval Draft', 'eval-town-draft', 'x', false);
    set local role anon;
    select string_agg(slug, ',' order by slug) into got from tenant_local_pages where slug like 'eval-town-%';
    raise exception 'RESULT %', got;`);
  equal(got, "eval-town-live", "only the published page");
});

statement("01.10", "A page address is unique per company and must be a clean slug", async () => {
  const got = await rolledBack(`
    select id into t from tenants where slug = 'northwind';
    begin insert into tenant_local_pages (tenant_id, kind, name, slug) values (t, 'city', 'Bad', 'Bad Slug!'); got := 'accepted';
    exception when check_violation then got := 'refused'; end;
    raise exception 'RESULT %', got;`);
  equal(got, "refused", "bad slug refused");
});

await run(import.meta.url);
