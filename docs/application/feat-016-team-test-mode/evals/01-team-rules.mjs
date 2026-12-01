// Spec 01 · Who counts as team, and who can see the list (staging).
import { statement, run, equal, sql, rest } from "../../eval-kit.mjs";

statement("01.1", "A team address matches by domain or exactly, ignoring case; a look-alike domain does not", async () => {
  const [r] = await sql(`select is_team_email('Neema@Cortek.UK') a, is_team_email('dev@drive-247.com') b,
    is_team_email('owner@gmail.com') c, is_team_email('x@evilcortek.uk') d, is_team_email('cortek.uk@gmail.com') e`);
  equal(`${r.a}/${r.b}/${r.c}/${r.d}/${r.e}`, "true/true/false/false/false", "matches");
});

statement("01.2", "A rule must be @domain or one full address, in lower case", async () => {
  let refused = 0;
  for (const bad of ["cortek.uk", "@CORTEK.UK", "not an email"]) {
    try { await sql(`insert into team_email_rules (pattern) values ('${bad}')`); await sql(`delete from team_email_rules where pattern = '${bad}'`); }
    catch { refused++; }
  }
  equal(refused, 3, "bad rules refused");
});

statement("01.3", "The public cannot read the team list", async () => {
  const r = await rest("team_email_rules?select=pattern");
  equal(Array.isArray(r.data) ? r.data.length : 0, 0, "nothing for anon");
});

await run(import.meta.url);
