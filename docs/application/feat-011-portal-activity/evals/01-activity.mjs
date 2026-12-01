// Spec 01 · Activity tracking: each milestone is recorded by the database, once, however it happens.
// Every statement runs inside one DO block that always rolls back, so staging is left untouched.
import { statement, run, equal } from "../../eval-kit.mjs";
import { sql } from "../../eval-kit.mjs";

/** Run `body` in a DO block that ends by raising RESULT <text>; return <text>. Nothing is kept. */
async function rolledBack(body) {
  try { await sql(`do $$ declare t uuid; c uuid; u record; got text; begin ${body} end $$;`); }
  catch (e) { const m = String(e.message).match(/RESULT ([^"\\]*)/); if (m) return m[1].trim(); throw e; }
  throw new Error("the block did not report a RESULT");
}
const newTenant = `insert into tenants (slug, company_name, tenant_type, status) values ('act-eval-'||substr(md5(random()::text),1,8), 'Activity Eval', 'test', 'active') returning id into t;`;

statement("01.1", "A first car, a first booking, a published site and a connected Stripe are each recorded", async () => {
  const got = await rolledBack(`${newTenant}
    delete from tenant_activity_events where tenant_id = t;
    insert into vehicles (tenant_id, reg, make, model) values (t, 'EV1', 'Test', 'Car');
    insert into customers (tenant_id, name, type) values (t, 'Eval Renter', 'Individual') returning id into c;
    insert into rentals (tenant_id, customer_id, start_date, monthly_amount) values (t, c, current_date, 0);
    update cms_pages set status = 'draft' where tenant_id = t;
    update cms_pages set status = 'published' where tenant_id = t;
    update tenants set own_stripe_account_id = 'acct_eval' where id = t;
    select string_agg(event, ',' order by event) into got from tenant_activity_events where tenant_id = t;
    raise exception 'RESULT %', got;`);
  equal(got, "car_added,first_booking,site_published,stripe_connected", "milestones");
});

statement("01.2", "A milestone is kept once, at the first time it happened", async () => {
  const got = await rolledBack(`${newTenant}
    insert into vehicles (tenant_id, reg, make, model) values (t, 'EV1', 'Test', 'Car');
    perform pg_sleep(0.01);
    insert into vehicles (tenant_id, reg, make, model) values (t, 'EV2', 'Test', 'Car');
    select count(*)::text into got from tenant_activity_events where tenant_id = t and event = 'car_added';
    raise exception 'RESULT %', got;`);
  equal(got, "1", "one car_added row");
});

statement("01.3", "A company user's login and a Bonzah form are recorded; a login with no company user is not", async () => {
  const got = await rolledBack(`
    select a.id, a.tenant_id into u from app_users a where a.tenant_id is not null and not coalesce(a.is_super_admin, false) limit 1;
    delete from tenant_activity_events where tenant_id = u.tenant_id and event in ('first_login', 'bonzah_submitted');
    insert into audit_logs (tenant_id, action, entity_type) values (u.tenant_id, 'login_success', 'auth');
    select coalesce(string_agg(event, ','), 'none') into got from tenant_activity_events where tenant_id = u.tenant_id and event = 'first_login';
    insert into audit_logs (tenant_id, action, actor_id, entity_type) values (u.tenant_id, 'login_success', u.id, 'auth');
    insert into bonzah_onboarding_submissions (tenant_id, business_trade_name, business_legal_name, primary_contact_email) values (u.tenant_id, 'T', 'T LLC', 't@example.com');
    select got || '|' || string_agg(event, ',' order by event) into got from tenant_activity_events where tenant_id = u.tenant_id and event in ('first_login', 'bonzah_submitted');
    raise exception 'RESULT %', got;`);
  equal(got, "none|bonzah_submitted,first_login", "anonymous login ignored, then both recorded");
});

statement("01.4", "Only a super admin can read the activity; nobody can write it directly", async () => {
  const [r] = await sql(`select count(*) filter (where cmd = 'SELECT')::int as reads, count(*) filter (where cmd <> 'SELECT')::int as writes
    from pg_policies where tablename = 'tenant_activity_events'`);
  equal(`${r.reads}/${r.writes}`, "1/0", "one read policy, no write policy");
});

await run(import.meta.url);
