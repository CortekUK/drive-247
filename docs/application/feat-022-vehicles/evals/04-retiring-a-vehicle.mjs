// Spec 04 · retiring a vehicle and undoing it (worked example row 1). Throwaway car on Northwind.
import { statement, cleanup, run, sql, rest, equal, ok } from "../../eval-kit.mjs";

const [nw] = await sql(`select id from tenants where slug = 'northwind'`);
const [car] = await sql(`insert into vehicles (tenant_id, reg, make, model, colour, fuel_type, acquisition_type, status, daily_rent, purchase_price, acquisition_date)
  values ('${nw.id}', 'EVAL22-RET-${Date.now() % 100000}', 'Eval', 'Car', 'White', 'Petrol', 'Purchase', 'Available', 50, 20000, '2026-12-01') returning id`);
cleanup(() => sql(`delete from pnl_entries where vehicle_id = '${car.id}'`).then(() => sql(`delete from vehicles where id = '${car.id}'`)));

await sql(`select dispose_vehicle('${car.id}', '2026-12-05', 18000, 'Eval buyer', 'eval')`);

statement("04.1", "Retiring sets Disposed, marks it disposed, and stores the sale date and price", async () => {
  const [v] = await sql(`select status, is_disposed, disposal_date::text d, sale_proceeds::numeric p from vehicles where id = '${car.id}'`);
  equal(v.status, "Disposed", "status"); equal(v.is_disposed, true, "disposed");
  equal(v.d, "2026-12-05", "sale date"); equal(Number(v.p), 18000, "sale price");
});

statement("04.2", "A retired car can no longer be read by a visitor", async () => {
  const r = await rest(`vehicles?select=id&id=eq.${car.id}`, { as: "anon" });
  equal(r.data.length, 0, "hidden from visitors");
});

statement("04.3", "Retiring books the sale price as Disposal revenue: bought 20,000, sold 18,000, the car is 2,000 behind", async () => {
  const rows = await sql(`select side, amount::numeric a from pnl_entries where vehicle_id = '${car.id}' and category = 'Disposal'`);
  equal(rows.length, 1, "one disposal row"); equal(rows[0].side, "Revenue", "side"); equal(Number(rows[0].a), 18000, "sale price");
  const [net] = await sql(`select sum(case when side = 'Revenue' then amount else -amount end)::numeric n from pnl_entries where vehicle_id = '${car.id}'`);
  equal(Number(net.n), -2000, "net");
});

statement("04.4", "Undo puts the car back to Available, clears the sale and removes the Disposal line", async () => {
  await sql(`select undo_vehicle_disposal('${car.id}')`);
  const [v] = await sql(`select status, is_disposed, sale_proceeds from vehicles where id = '${car.id}'`);
  equal(v.status, "Available", "status"); equal(v.is_disposed, false, "not disposed"); equal(v.sale_proceeds, null, "sale cleared");
  const rows = await sql(`select count(*)::int n from pnl_entries where vehicle_id = '${car.id}' and category = 'Disposal'`);
  equal(rows[0].n, 0, "disposal line removed");
  ok(true, "done");
});

await run(import.meta.url);
