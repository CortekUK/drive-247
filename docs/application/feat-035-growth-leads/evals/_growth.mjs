// Shared setup for the feat-035 (Growth > Leads, Part 1) evals.
//
// The growth_* functions are SECURITY INVOKER and resolve the tenant from the
// caller's JWT (get_user_tenant_id()), so lead/stage mutations are made as the
// northwind head admin (an editor). Reads and clean-up use sql() (the server),
// which bypasses RLS. growth_seed_stages is gated to the caller's own tenant,
// so it too runs as the head admin.
import { sql, rest, signIn, LOGINS } from "../../eval-kit.mjs";

export const NW = "6e5c544f-b374-451f-a662-360a634bff15"; // northwind on staging

let _head = null;
export async function head() {
  if (!_head) _head = await signIn(LOGINS.portal);
  return _head;
}

/** Call a growth_* rpc through PostgREST, as the head admin unless told otherwise. */
export async function rpc(name, body = {}, as) {
  const token = as !== undefined ? as : await head();
  return rest(`rpc/${name}`, { method: "POST", body, as: token });
}

/** Reset northwind's board to the canonical five seeded stages, no leads. */
export async function resetBoard() {
  await sql(`delete from public.growth_lead_events where tenant_id = '${NW}'`);
  await sql(`delete from public.growth_leads where tenant_id = '${NW}'`);
  await sql(`delete from public.growth_lead_stages where tenant_id = '${NW}'`);
  await sql(`insert into public.growth_lead_stages (tenant_id, name, position, role) values
    ('${NW}','New',0,'new'),
    ('${NW}','Contacted',1,'custom'),
    ('${NW}','Interested',2,'custom'),
    ('${NW}','Booked',3,'booked'),
    ('${NW}','Lost',4,'lost')`);
}

export async function wipeLeads() {
  await sql(`delete from public.growth_lead_events where tenant_id = '${NW}'`);
  await sql(`delete from public.growth_leads where tenant_id = '${NW}'`);
}

export async function stages() {
  return sql(`select id, name, role, position from public.growth_lead_stages where tenant_id = '${NW}' order by position`);
}

export async function stageId(role) {
  const rows = await sql(`select id from public.growth_lead_stages where tenant_id = '${NW}' and role = '${role}' limit 1`);
  return rows[0]?.id;
}

/** Insert a lead directly (server), for the numbers/quiet evals that need control
 *  over created_at, stage and the test flag. Returns the new id. */
export async function insertLead({ stage, source = "meta", isTest = false, createdAt = "now()", lastHuman = null, name = null, phone = null, email = null }) {
  const lh = lastHuman ? `'${lastHuman}'` : (createdAt === "now()" ? "now()" : `'${createdAt}'`);
  const ca = createdAt === "now()" ? "now()" : `'${createdAt}'`;
  const rows = await sql(`
    insert into public.growth_leads
      (tenant_id, stage_id, name, phone, email, source, is_test, created_at, last_activity_at, last_human_activity_at)
    values ('${NW}', '${stage}', ${name ? `'${name}'` : "null"}, ${phone ? `'${phone}'` : "null"},
            ${email ? `'${email}'` : "null"}, '${source}', ${isTest}, ${ca}, ${ca}, ${lh})
    returning id`);
  return rows[0].id;
}
