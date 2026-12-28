/**
 * The quiet-mark rule (spec 06.7-06.11), in one importable place so the board,
 * the hook and the eval all read the same logic.
 *
 * A card is "quiet" when no PERSON has touched it for two whole days. Booked and
 * Lost cards are never quiet. "last human activity" is last_human_activity_at,
 * falling back to when the lead arrived if nothing human has happened yet.
 */
export const QUIET_AFTER_MS = 2 * 24 * 60 * 60 * 1000; // two days

export function isLeadQuiet(
  lastHumanActivityAtOrCreated: string,
  stageRole: "new" | "booked" | "lost" | "custom",
  nowMs: number,
): boolean {
  if (stageRole === "booked" || stageRole === "lost") return false;
  const last = new Date(lastHumanActivityAtOrCreated).getTime();
  return nowMs - last >= QUIET_AFTER_MS;
}
