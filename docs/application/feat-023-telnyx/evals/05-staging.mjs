// feat-023 · the statements that need STAGING: the migration's locks and the webhooks' refusals.
// Needs 20261210120000_telnyx_v2.sql applied to staging and the four functions deployed there.
import { statement, run, sql, rest, fn, equal, ok, STAGING_URL } from "../../eval-kit.mjs";

statement("02.8", "Visitors and signed-in users cannot run the Telnyx secret functions or read browser phones; the migration's columns exist", async () => {
  const [g] = await sql(`select
      has_function_privilege('anon', 'public.telnyx_get_secrets(uuid)', 'execute') as anon_get,
      has_function_privilege('authenticated', 'public.telnyx_get_secrets(uuid)', 'execute') as auth_get,
      has_function_privilege('authenticated', 'public.telnyx_set_secret(uuid,text,text)', 'execute') as auth_set,
      has_function_privilege('service_role', 'public.telnyx_get_secrets(uuid)', 'execute') as svc_get,
      has_table_privilege('authenticated', 'public.telnyx_voice_credentials', 'select') as auth_creds,
      has_table_privilege('anon', 'public.telnyx_voice_credentials', 'select') as anon_creds`);
  equal(g, { anon_get: false, auth_get: false, auth_set: false, svc_get: true, auth_creds: false, anon_creds: false }, "privileges");
  const r = await rest("rpc/telnyx_get_secrets", { method: "POST", body: { p_tenant_id: "00000000-0000-0000-0000-000000000000" } });
  ok(r.status === 401 || r.status === 403 || r.status === 404, `anon RPC refused (got ${r.status})`);

  // And the migration's columns exist with the right defaults.
  const cols = await sql(`select table_name, column_name, column_default from information_schema.columns
    where table_schema='public' and ((table_name='tenants' and column_name like 'telnyx_%')
      or (table_name in ('sms_message_log','call_logs') and column_name='provider')) order by 1,2`);
  equal(cols.filter((c) => c.table_name === "tenants").length, 10, "tenants.telnyx_* columns");
  ok(cols.some((c) => c.table_name === "sms_message_log" && /'twilio'/.test(c.column_default)), "sms_message_log.provider defaults to twilio");
  ok(cols.some((c) => c.table_name === "call_logs" && /'twilio'/.test(c.column_default)), "call_logs.provider defaults to twilio");
});

statement("01.3", "telnyx-messaging-webhook refuses a request without the company's token", async () => {
  const [t] = await sql(`select id from public.tenants where portal_experience = 'v2' limit 1`);
  for (const q of ["", `?tid=${t.id}`, `?tid=${t.id}&t=not-the-token`]) {
    const res = await fetch(`${STAGING_URL}/functions/v1/telnyx-messaging-webhook${q}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ data: { event_type: "message.received", payload: { id: "eval", from: { phone_number: "+15550000000" }, text: "x" } } }),
    });
    equal(res.status, 403, `status for "${q}"`);
  }
});

statement("03.11", "telnyx-voice refuses a request without the company's token", async () => {
  const [t] = await sql(`select id from public.tenants where portal_experience = 'v2' limit 1`);
  for (const q of ["", `?tid=${t.id}&t=nope`, `?tid=${t.id}&t=nope&step=status`]) {
    const res = await fetch(`${STAGING_URL}/functions/v1/telnyx-voice${q}`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: "CallSid=eval&From=%2B15550000000&To=%2B15550000001",
    });
    equal(res.status, 403, `status for "${q}"`);
  }
});

statement("02.1", "manage-telnyx-connection and manage-telnyx-voice refuse a caller who is not signed in", async () => {
  for (const slug of ["manage-telnyx-connection", "manage-telnyx-voice"]) {
    const r = await fn(slug, { action: "get-status" });
    ok(r.status === 401 || r.status === 403, `${slug} refused (got ${r.status})`);
  }
});

await run(import.meta.url);
