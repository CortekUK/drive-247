// Spec 02 · adding a vehicle. Throwaway cars on Northwind; the paused case runs in a rolled-back block.
import { statement, cleanup, run, sql, rest, signIn, LOGINS, equal, ok } from "../../eval-kit.mjs";

const [nw] = await sql(`select id from tenants where slug = 'northwind'`);
const staff = await signIn(LOGINS.portal);
const plate = (s) => `EVAL22-${s}-${Date.now() % 100000}`;

async function add(reg, extra = {}) {
  const r = await rest("vehicles", { method: "POST", as: staff, body: { tenant_id: nw.id, reg, make: "Eval", model: "Car", colour: "White", fuel_type: "Petrol", acquisition_type: "Purchase", daily_rent: 50, weekly_rent: 300, monthly_rent: 1000, ...extra } });
  if (r.status === 201) {
    const id = r.data[0].id;
    cleanup(() => sql(`delete from pnl_entries where vehicle_id = '${id}'`).then(() => sql(`delete from vehicles where id = '${id}'`)));
  }
  return r;
}

statement("02.1", "A new car is saved with its company, Available, listed, and all three hire lengths on", async () => {
  const r = await add(plate("A"));
  equal(r.status, 201, "insert");
  const [v] = await sql(`select tenant_id, status, show_on_website, available_daily, available_weekly, available_monthly from vehicles where id = '${r.data[0].id}'`);
  equal(v.tenant_id, nw.id, "company"); equal(v.status, "Available", "status");
  equal(v.show_on_website, true, "listed");
  ok(v.available_daily && v.available_weekly && v.available_monthly, "all three hire lengths");
});

statement("02.2", "A purchase price is recorded as an Acquisition cost in the car's P&L", async () => {
  const r = await add(plate("B"), { purchase_price: 20000, acquisition_date: "2026-12-01" });
  const rows = await sql(`select side, category, amount::numeric a from pnl_entries where vehicle_id = '${r.data[0].id}' and category = 'Acquisition'`);
  equal(rows.length, 1, "one acquisition row"); equal(rows[0].side, "Cost", "side"); equal(Number(rows[0].a), 20000, "amount");
});

statement("02.3", "A second car with a plate already in use is refused as a duplicate", async () => {
  const reg = plate("C");
  equal((await add(reg)).status, 201, "first");
  const second = await add(reg);
  equal(second.status, 409, "second refused"); equal(second.data?.code, "23505", "duplicate key");
});

statement("02.6", "A car cannot be added while the company's subscription is paused", async () => {
  let got;
  try {
    await sql(`do $$ declare t uuid; begin
      select id into t from tenants where slug = 'northwind';
      delete from tenant_subscription_pauses where tenant_id = t and status in ('scheduled','active');
      insert into tenant_subscription_pauses (tenant_id, start_date, end_date, months, starts_at, ends_at, status)
        values (t, current_date - 1, current_date + 30, 1, now() - interval '1 day', now() + interval '30 days', 'active');
      begin
        insert into vehicles (tenant_id, reg, make, model, colour, fuel_type, acquisition_type) values (t, 'EVAL22-PAUSED', 'Eval', 'Car', 'White', 'Petrol', 'Purchase');
        raise exception 'RESULT added';
      exception when others then
        if sqlerrm like 'RESULT%' then raise; end if;
        raise exception 'RESULT refused %', sqlerrm;
      end;
    end $$;`);
  } catch (e) { got = (String(e.message).match(/RESULT ([^"\\]*)/) || [])[1]; }
  ok(got && got.startsWith("refused"), `refused (${got})`);
  ok(/paused/i.test(got), "says the account is paused");
});

await run(import.meta.url);
