// feat-021 · spec 05 · The four "Add card" emails.
import { describe, expect, it } from "vitest";
import { dueReminder, offerLine, reminderSchedule, reminderWords } from "../../../../supabase/functions/_shared/card-skip";
import { src } from "./_src";

const START = Date.parse("2026-12-03T12:00:00Z");
const END = Date.parse("2026-12-17T12:00:00Z");
const RUN = src("supabase/functions/card-reminder-run/index.ts");
const LINK = src("supabase/functions/card-link/index.ts");
const MIGRATION = src("supabase/migrations/20261203120000_card_skip.sql");

describe("05 the four Add card emails", () => {
  it("05.2 days 1, 7, 12, 13 for a 14-day trial", () => {
    expect(reminderSchedule(START, END)).toEqual([
      { day: 1, dueMs: Date.parse("2026-12-04T12:00:00Z") },
      { day: 7, dueMs: Date.parse("2026-12-10T12:00:00Z") },
      { day: 12, dueMs: Date.parse("2026-12-15T12:00:00Z") },
      { day: 13, dueMs: Date.parse("2026-12-16T12:00:00Z") },
    ]);
  });

  // Worked examples: [#, now, already sent, sends]
  it.each([
    [1, "2026-12-04T12:30:00Z", [], 1],
    [2, "2026-12-05T13:00:00Z", [], null],
    [3, "2026-12-10T12:10:00Z", [1], 7],
    [4, "2026-12-15T12:00:00Z", [1, 7], 12],
    [5, "2026-12-16T12:00:00Z", [1, 7, 12], 13],
    [6, "2026-12-16T12:00:00Z", [1, 7, 12, 13], null],
    [7, "2026-12-17T12:01:00Z", [1, 7], null],
  ])("05.2 #%i now %s, sent %j: sends day %s", (_n, now, sent, day) => {
    expect(dueReminder({ nowMs: Date.parse(now as string), trialStartMs: START, trialEndMs: END, sent: new Set(sent as number[]) })).toBe(day);
  });

  it("05.5 #8 day 7 counts the days left and the cars added", () => {
    const w = reminderWords(7, { firstName: "Rene", trialEndMs: END, nowMs: Date.parse("2026-12-10T12:10:00Z"), cars: 4 });
    expect(w.subject).toBe("You're halfway through your free trial");
    expect(w.paragraphs[0]).toBe("Hi Rene, you have 7 days left. So far you've added 4 cars. Add a card to keep your account and booking site after December 17. No charge until then.");
    const none = reminderWords(7, { firstName: "Rene", trialEndMs: END, nowMs: Date.parse("2026-12-10T12:10:00Z"), cars: 0 });
    expect(none.paragraphs[0]).toContain("So far you've not added any cars yet.");
  });

  it("05.5 the words of days 1, 12 and 13", () => {
    const now = START;
    const d1 = reminderWords(1, { firstName: "Rene", trialEndMs: END, nowMs: now, cars: 0 });
    expect(d1.subject).toBe("Welcome to Drive247: 3 things to set up first");
    expect(d1.paragraphs[0]).toBe("Hi Rene, your Drive247 account is ready. To get your booking site live:");
    expect(d1.steps).toEqual(["Add your cars.", "Connect your Stripe account so renters pay you directly.", "Preview your booking site."]);
    expect(d1.paragraphs[1]).toBe("Your free trial runs until December 17. Add a card any time before then to keep your account. No charge until December 17.");
    const d12 = reminderWords(12, { firstName: "Rene", trialEndMs: END, nowMs: now, cars: 0 });
    expect(d12.subject).toBe("Your free trial ends in 2 days");
    expect(d12.paragraphs[0]).toBe("Hi Rene, your trial ends on December 17. Add a card now to keep your account, your cars and your booking site. You won't be charged until December 17.");
    const d13 = reminderWords(13, { firstName: "Rene", trialEndMs: END, nowMs: now, cars: 0 });
    expect(d13.subject).toBe("Your Drive247 account closes tomorrow");
    expect(d13.paragraphs[0]).toBe("Hi Rene, your free trial ends tomorrow, December 17. Without a card, your account and booking site close and your setup is lost. It takes a minute to add one.");
    expect(RUN).toContain('"The Drive247 team"');
    expect(RUN).toContain("...DRIVE247_SENDER,");
  });

  it("05.6 the offer line: NEWYEAR20, BF30, or nothing", () => {
    expect(offerLine("NEWYEAR20")).toBe("You're on our New Year offer: 20% off your first 3 months.");
    expect(offerLine("bf30")).toBe("You're on our Black Friday offer: 30% off your first 3 months.");
    expect(offerLine("WELCOME20")).toBeNull();
    expect(offerLine(null)).toBeNull();
    const w = reminderWords(12, { firstName: "A", trialEndMs: END, nowMs: START, cars: 0, promoCode: "NEWYEAR20" });
    expect(w.paragraphs.at(-1)).toBe("You're on our New Year offer: 20% off your first 3 months.");
  });

  it("05.1 only skippers on a live trial with no card", () => {
    expect(RUN).toContain('.eq("status", "trialing")');
    expect(RUN).toContain('.is("card_last4", null)');
    expect(RUN).toContain('if (sub.metadata?.d247_card_skipped !== "true") return');
    expect(RUN).toContain('if (sub.default_payment_method) return { tenant: t.slug, skip: "card_on_file" };');
  });

  it("05.3 claimed before sending, once per company+day and per email+day", () => {
    expect(MIGRATION).toContain("create unique index if not exists card_reminder_sends_tenant_day on public.card_reminder_sends (tenant_id, day);");
    expect(MIGRATION).toContain("create unique index if not exists card_reminder_sends_email_day on public.card_reminder_sends (lower(email), day);");
    expect(RUN.indexOf('.from("card_reminder_sends")\n    .insert(')).toBeLessThan(RUN.indexOf("await sendResendEmail("));
    expect(RUN).toContain('if (claimError.code === "23505") return { tenant: t.slug, day, skip: "already_sent" };');
  });

  it("05.4 they stop once a card is added (both our table and Stripe are asked)", () => {
    expect(RUN).toContain('.is("card_last4", null)');
    expect(RUN).toContain("if (sub.default_payment_method)");
  });

  it("05.7 the button: a hashed token, a fresh sign-in link, the card form open", () => {
    expect(RUN).toContain('source: `email_day${v.day}`');
    expect(RUN).toContain("const hash = await sha256Hex(token);");
    expect(LINK).toContain('type: "magiclink"');
    expect(LINK).toContain("const next = `/?addCard=1&src=${encodeURIComponent(link.source)}`;");
    expect(LINK).toContain("if (Date.parse(link.expires_at) < Date.now() || !owner?.user?.email) return redirect(signIn);");
    expect(MIGRATION).toContain("'card-reminder-run',\n    '17 * * * *',");
  });
});
