// Spec 01 · vehicle data and who can see it. Throwaway cars on Northwind, removed afterwards.
import { statement, cleanup, run, sql, rest, signIn, LOGINS, equal, ok } from "../../eval-kit.mjs";

const [nw] = await sql(`select id from tenants where slug = 'northwind'`);
const staff = await signIn(LOGINS.portal);
const plate = (s) => `EVAL22-${s}-${Date.now() % 100000}`;
const base = (reg, extra = {}) => ({ tenant_id: nw.id, reg, make: "Eval", model: "Car", colour: "White", fuel_type: "Petrol", acquisition_type: "Purchase", status: "Available", daily_rent: 50, ...extra });

async function serviceCar(reg, extra = "") {
  const [v] = await sql(`insert into vehicles (tenant_id, reg, make, model, colour, fuel_type, acquisition_type, status, daily_rent, lockbox_code, security_notes${extra ? ", " + extra.split("=")[0] : ""})
    values ('${nw.id}', '${reg}', 'Eval', 'Car', 'White', 'Petrol', 'Purchase', 'Available', 50, '4321', 'EVAL secret'${extra ? ", " + extra.split("=")[1] : ""}) returning id`);
  cleanup(() => sql(`delete from vehicles where id = '${v.id}'`));
  return v.id;
}

statement("01.1", "A company's staff can add a car for their own company and read it back", async () => {
  const r = await rest("vehicles", { method: "POST", body: base(plate("A")), as: staff });
  equal(r.status, 201, "insert");
  const id = r.data[0].id; cleanup(() => sql(`delete from vehicles where id = '${id}'`));
  const back = await rest(`vehicles?select=id,tenant_id&id=eq.${id}`, { as: staff });
  equal(back.data.length, 1, "read back"); equal(back.data[0].tenant_id, nw.id, "own company");
});

statement("01.2", "A company's staff cannot add a car for another company", async () => {
  const [other] = await sql(`select id from tenants where slug <> 'northwind' limit 1`);
  const r = await rest("vehicles", { method: "POST", body: base(plate("B"), { tenant_id: other.id }), as: staff });
  ok(r.status >= 400, `refused (${r.status})`);
  const left = await sql(`select count(*)::int n from vehicles where tenant_id = '${other.id}' and reg like 'EVAL22-B-%'`);
  equal(left[0].n, 0, "nothing saved");
});

statement("01.3", "A visitor can read a listed car's plate, make, model and daily rate", async () => {
  const reg = plate("C"); const id = await serviceCar(reg);
  const r = await rest(`vehicles?select=reg,make,model,daily_rent&id=eq.${id}`, { as: "anon" });
  equal(r.status, 200, "status"); equal(r.data[0]?.reg, reg, "plate");
});

statement("01.4", "A visitor cannot read a car's lockbox code", async () => {
  const id = await serviceCar(plate("D"));
  const r = await rest(`vehicles?select=lockbox_code&id=eq.${id}`, { as: "anon" });
  ok(r.status === 401 || r.status === 403, `refused (${r.status})`);
});

statement("01.5", "A visitor cannot read a car's security notes", async () => {
  const id = await serviceCar(plate("E"));
  const r = await rest(`vehicles?select=security_notes&id=eq.${id}`, { as: "anon" });
  ok(r.status === 401 || r.status === 403, `refused (${r.status})`);
});

statement("01.6", "A visitor cannot add, change or delete a car", async () => {
  const id = await serviceCar(plate("F"));
  const add = await rest("vehicles", { method: "POST", body: base(plate("G")), as: "anon" });
  ok(add.status >= 400, `add refused (${add.status})`);
  await rest(`vehicles?id=eq.${id}`, { method: "PATCH", body: { daily_rent: 1 }, as: "anon" });
  await rest(`vehicles?id=eq.${id}`, { method: "DELETE", as: "anon" });
  const [v] = await sql(`select daily_rent from vehicles where id = '${id}'`);
  ok(v, "still there"); equal(Number(v.daily_rent), 50, "rate unchanged");
});

statement("01.7", "A retired car cannot be read by a visitor", async () => {
  const id = await serviceCar(plate("H"));
  await sql(`update vehicles set status = 'Disposed', is_disposed = true where id = '${id}'`);
  const r = await rest(`vehicles?select=id&id=eq.${id}`, { as: "anon" });
  equal(r.data.length, 0, "hidden");
});

statement("01.8", "Fuel outside Petrol, Diesel, Hybrid, Electric is refused", async () => {
  const r = await rest("vehicles", { method: "POST", body: base(plate("I"), { fuel_type: "Gas" }), as: staff });
  ok(r.status >= 400, `refused (${r.status})`);
  if (r.status === 201) cleanup(() => sql(`delete from vehicles where id = '${r.data[0].id}'`));
});

statement("01.9", "A class outside the six allowed is refused", async () => {
  const r = await rest("vehicles", { method: "POST", body: base(plate("J"), { category: "truck" }), as: staff });
  ok(r.status >= 400, `refused (${r.status})`);
  if (r.status === 201) cleanup(() => sql(`delete from vehicles where id = '${r.data[0].id}'`));
});

await run(import.meta.url);
