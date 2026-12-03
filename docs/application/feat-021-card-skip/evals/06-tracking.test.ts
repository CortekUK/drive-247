// feat-021 · spec 06 · Tracking and the Meta signal.
import { describe, expect, it } from "vitest";
import { src } from "./_src";

const PROVISION = src("supabase/functions/signup-provision/index.ts");
const META = src("supabase/functions/_shared/meta-conversions.ts");
const FN = src("supabase/functions/platform-card/index.ts");
const RUN = src("supabase/functions/card-reminder-run/index.ts");
const PROVIDER = src("apps/web/src/components/onboarding/onboarding-provider.tsx");
const PIXEL = src("apps/web/src/lib/meta-tracking.ts");
const PH = src("supabase/functions/_shared/posthog-server.ts");

describe("06 tracking", () => {
  it("06.1 StartTrial never on a skip (server and pixel)", () => {
    expect(PROVISION).toContain("const trackStartTrial = trackMeta && !cardSkipped;");
    expect(PROVIDER).toMatch(/if \(res\.cardSkipped\) \{[\s\S]{0,400}return;\s*\}\s*if \(res\.startTrialEventId === null\) return;/);
  });

  it("06.2 the later StartTrial: server, the one trial id, the saved click and UTMs", () => {
    expect(META).toContain('return sendEvent("StartTrial", startTrialEventId(input.userId), input, {');
    expect(FN).toContain("const firstCard = meta.cardSkipped === true && !meta.cardAddedAt;");
    expect(FN).toContain("signals: meta.tracking ?? null,");
  });

  it("06.3 TrialNoCard on a skip, pixel and server under one id", () => {
    expect(META).toContain("return `${userId}_trialnocard`;");
    expect(PROVISION).toContain("await sendTrialNoCard({");
    expect(PIXEL).toContain('sendOnce("TrialNoCard", { ...input, eventId: `${input.userId}_trialnocard` }, {}, true);');
    expect(PIXEL).toContain('send(custom ? "trackCustom" : "track", eventName');
  });

  it("06.4 the ad's UTMs kept 90 days and sent with the signup", () => {
    expect(PIXEL).toContain('const UTM_COOKIE = "d247_utm";');
    expect(PIXEL).toContain("if (utm) signals.utm = utm;");
  });

  it("06.5 PostHog: signup_card_skipped, card_added_later, card_reminder_email_sent; production only", () => {
    expect(PROVIDER).toMatch(/captureSignup\("signup_card_skipped", \{[\s\S]{0,200}device:/);
    expect(FN).toContain('await captureServer("card_added_later", ownerId, {');
    expect(RUN).toContain('await captureServer("card_reminder_email_sent", ownerId, {');
    expect(PH).toContain('return (Deno.env.get("SUPABASE_URL") ?? "").includes(PRODUCTION_REF);');
  });

  it("06.6 Stripe: d247_card_skipped and d247_card_added_at", () => {
    expect(PROVISION).toContain('d247_card_skipped: "true"');
    expect(FN).toContain("d247_card_added_at: now.toISOString(),");
  });
});
