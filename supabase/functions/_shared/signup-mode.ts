// feat-016 (Bryan's item 9): which Stripe mode a new signup is locked to. No imports, so Vitest runs it.
// The rehearsal keeps its own mode; a team member always gets test; everyone else the environment's.
export function pickSignupMode(rehearsalMode: "test" | "live" | null, team: boolean, envMode: "test" | "live"): "test" | "live" {
  return rehearsalMode ?? (team ? "test" : envMode);
}
