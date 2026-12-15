// feat-028 · spec 01 · A delivery result that beats the save is not lost.
import { describe, expect, it } from "vitest";
import { catchUpSmsStatus } from "../../../../supabase/functions/_shared/sms-delivery";

/** Just enough of the database: one log, one saved message, and the real "may replace" rule. */
function fakeDb(logged: string[], saved: string) {
  const row = { external_status: saved };
  return {
    row,
    from: (table: string) => ({
      select: () => ({ eq: async () => ({ data: logged.map((status) => ({ status })), error: null }) }),
      update: (u: { external_status: string }) => ({
        eq: () => ({
          or: async (rule: string) => {
            const may = rule.match(/in\.\(([^)]*)\)/)?.[1].split(",") ?? [];
            if (table === "chat_channel_messages" && may.includes(row.external_status)) row.external_status = u.external_status;
            return { error: null };
          },
        }),
      }),
    }),
  };
}

describe("01 no text is lost", () => {
  it.each([
    [["delivered"], "delivered"],
    [["failed"], "failed"],
    [["delivered", "sent"], "delivered"],
    [["sent"], "sent"],
    [[], "queued"],
  ])("01.8 log %j before the save ends as %s", async (logged, expected) => {
    const db = fakeDb(logged, "queued");
    await catchUpSmsStatus(db, "id-1");
    expect(db.row.external_status).toBe(expected);
  });
});
