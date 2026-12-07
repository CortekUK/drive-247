// Spec 05 · bookings and a car's status. Everything runs inside rolled-back blocks: nothing is left behind.
import { statement, run, sql, equal, ok } from "../../eval-kit.mjs";

async function rolledBack(body) {
  try { await sql(`do $$ declare t uuid; c uuid; v uuid; got text; begin
    select id into t from tenants where slug = 'northwind';
    select id into c from customers where tenant_id = t limit 1;
    delete from tenant_subscription_pauses where tenant_id = t and status in ('scheduled','active');
    insert into vehicles (tenant_id, reg, make, model, colour, fuel_type, acquisition_type, status, daily_rent)
      values (t, 'EVAL22-BK', 'Eval', 'Car', 'White', 'Petrol', 'Purchase', 'Available', 50) returning id into v;
    ${body} end $$;`); }
  catch (e) { const m = String(e.message).match(/RESULT ([^"\\]*)/); if (m) return m[1].trim(); throw e; }
  throw new Error("no RESULT");
}
const rental = (start, end, status) =>
  `insert into rentals (tenant_id, customer_id, vehicle_id, start_date, end_date, monthly_amount, status) values (t, c, v, '${start}', '${end}', 100, '${status}')`;

statement("05.1", "A second rental of the same car that overlaps in time is refused", async () => {
  const got = await rolledBack(`${rental("2027-03-01", "2027-03-05", "Pending")};
    begin ${rental("2027-03-03", "2027-03-08", "Pending")}; raise exception 'RESULT allowed';
    exception when others then if sqlerrm like 'RESULT%' then raise; end if; raise exception 'RESULT refused %', sqlerrm; end;`);
  ok(got.startsWith("refused"), got);
});

statement("05.2", "A rental of the same car after the first one ends is allowed", async () => {
  const got = await rolledBack(`${rental("2027-03-01", "2027-03-05", "Pending")}; ${rental("2027-03-10", "2027-03-12", "Pending")};
    raise exception 'RESULT allowed';`);
  equal(got, "allowed", "second booking");
});

statement("05.3", "When a rental becomes Active, the car becomes Rented", async () => {
  const got = await rolledBack(`${rental("2027-03-01", "2027-03-05", "Pending")};
    update rentals set status = 'Active' where vehicle_id = v;
    select status into got from vehicles where id = v; raise exception 'RESULT %', got;`);
  equal(got, "Rented", "car status");
});

statement("05.4", "When an Active rental becomes Closed, the car becomes Available", async () => {
  const got = await rolledBack(`${rental("2027-03-01", "2027-03-05", "Pending")};
    update rentals set status = 'Active' where vehicle_id = v;
    update rentals set status = 'Closed' where vehicle_id = v;
    select status into got from vehicles where id = v; raise exception 'RESULT %', got;`);
  equal(got, "Available", "car status");
});

statement("05.5", "A Cancelled rental does not block the car's dates", async () => {
  const got = await rolledBack(`${rental("2027-03-01", "2027-03-05", "Cancelled")}; ${rental("2027-03-02", "2027-03-04", "Pending")};
    raise exception 'RESULT allowed';`);
  equal(got, "allowed", "booking over a cancelled one");
});

await run(import.meta.url);
