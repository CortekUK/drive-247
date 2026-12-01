// feat-016: does this address match the team list? Same rule as is_team_email() in the database.
// No imports, so Vitest runs it.
export function matchesTeam(email: string | null | undefined, patterns: readonly string[]): boolean {
  const e = (email ?? '').trim().toLowerCase();
  if (!e) return false;
  return patterns.some((p) => (p.startsWith('@') ? e.endsWith(p) : e === p));
}
