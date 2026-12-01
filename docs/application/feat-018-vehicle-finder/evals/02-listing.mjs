// Spec 01.7 to 01.10 · who is listed and click counting, on staging inside a rolled-back block.
import { statement, run, equal, ok, sql, rest } from "../../eval-kit.mjs";

async function rolledBack(body) {
  try { await sql(`do $$ declare t uuid; v uuid; other uuid; got text; begin ${body} end $$;`); }
  catch (e) { const m = String(e.message).match(/RESULT ([^"\\]*)/); if (m) return m[1].trim(); throw e; }
  throw new Error("no RESULT");
}
// Makes Northwind fully operational for the length of the block.
const operational = `
  select id into t from tenants where slug = 'northwind';
  update tenants set tenant_type = 'production', status = 'active', own_stripe_account_id = coalesce(own_stripe_account_id, 'acct_eval'), address = '1 Main St, Tampa, FL 33602' where id = t;
  delete from tenant_subscription_pauses where tenant_id = t;
  update tenant_subscriptions set status = 'active' where tenant_id = t and status in ('active', 'trialing', 'past_due', 'unpaid');
  if not found then
    insert into tenant_subscriptions (tenant_id, stripe_subscription_id, stripe_customer_id, status) values (t, 'sub_eval_' || gen_random_uuid(), 'cus_eval', 'active');
  end if;
  if not exists (select 1 from bonzah_onboarding_submissions where tenant_id = t and status in ('pending','approved')) then
    insert into bonzah_onboarding_submissions (tenant_id, business_trade_name, business_legal_name, primary_contact_email, status) values (t, 'NW', 'NW LLC', 'nw@example.com', 'pending');
  end if;
  update cms_pages set status = 'published' where tenant_id = t and slug = 'home';
  insert into vehicles (tenant_id, reg, make, model, year, daily_rent, show_on_website) values (t, 'FINDER1', 'Toyota', 'Corolla', 2022, 45, true) returning id into v;`;

statement("01.7", "A fully operational company's website cars are listed, with a link to the car on its own site", async () => {
  const got = await rolledBack(`${operational}
    select count(*)::text || '|' || coalesce(max(car_url) filter (where vehicle_id = v), 'none') || '|' || coalesce(max(operator_zip), '') || '|' ||
      coalesce((select substring(s.content->>'zip' from '[0-9]{5}') from cms_pages p join cms_page_sections s on s.page_id = p.id
                where p.tenant_id = t and p.slug = 'site-settings' and p.status = 'published' and s.section_key = 'contact' limit 1), '33602')
      into got from vehicle_finder_cars() where tenant_slug = 'northwind';
    raise exception 'RESULT %', got;`);
  const [n, url, zip, expected] = got.split("|");
  ok(Number(n) >= 1, `listed (${n})`);
  ok(/^https:\/\/.+\/booking\/[0-9a-f-]{36}$|^https:\/\/northwind\.drive-247\.com$/.test(url), `link ${url}`);
  equal(zip, expected, "zip from the website's contact details, else the address");
});

statement("01.8", "A company on a trial (not paying) is not listed", async () => {
  const got = await rolledBack(`${operational}
    update tenant_subscriptions set status = 'trialing' where tenant_id = t;
    select count(*)::text into got from vehicle_finder_cars() where tenant_slug = 'northwind';
    raise exception 'RESULT %', got;`);
  equal(got, "0", "not listed");
});

statement("01.9", "A click on a listed car is counted for its company; an unlisted car is ignored", async () => {
  const got = await rolledBack(`${operational}
    insert into vehicles (tenant_id, reg, make, model, daily_rent, show_on_website) values (t, 'HIDDEN1', 'Kia', 'Rio', 30, false) returning id into other;
    perform record_finder_click(v, '33602');
    perform record_finder_click(other, '33602');
    select count(*) filter (where vehicle_id = v)::text || '/' || count(*) filter (where vehicle_id = other)::text into got from finder_clicks where tenant_id = t and clicked_at > now() - interval '1 minute';
    raise exception 'RESULT %', got;`);
  equal(got, "1/0", "counted once, hidden car ignored");
});

statement("01.10", "The public can search and click, but cannot read anyone's click counts", async () => {
  const a = await rest("rpc/vehicle_finder_cars", { method: "POST", body: {} });
  equal(a.status, 200, "anon can search");
  const b = await rest("finder_clicks?select=id");
  equal(Array.isArray(b.data) ? b.data.length : 0, 0, "no click rows for anon");
});

await run(import.meta.url);
