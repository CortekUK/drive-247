// feat-024 · spec 05 · Staging companies sign in BoldSign's test mode.
import { statement, run, sql, equal } from "../../eval-kit.mjs";

statement("05.4", "The northwind company on staging uses BoldSign test mode", async () => {
  const [t] = await sql(`select boldsign_mode from public.tenants where slug = 'northwind'`);
  equal(t.boldsign_mode, "test", "northwind boldsign_mode");
});

await run(import.meta.url);
