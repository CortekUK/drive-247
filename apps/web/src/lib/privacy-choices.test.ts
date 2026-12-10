import { describe, expect, it } from "vitest";
import { gatedScript, privacyGateScript } from "./privacy-choices";

interface Gate {
  state: { consentRegion: boolean; consent: string | null; gpc: boolean; adOptOut: boolean; analytics: boolean; ads: boolean };
  add: (kind: "ads" | "analytics", fn: () => void) => void;
  refresh: () => void;
}

/** Runs the head gate in a made-up browser and returns it, with a way to change the cookies. */
function browser({ cookie = "", timeZone = "America/Chicago", gpc = false } = {}) {
  const doc = { cookie };
  const win: Record<string, unknown> = { navigator: { globalPrivacyControl: gpc }, dispatchEvent: () => true };
  const intl = { DateTimeFormat: () => ({ resolvedOptions: () => ({ timeZone }) }) };
  new Function("window", "document", "Intl", "Event", privacyGateScript())(win, doc, intl, class {});
  const gate = win.__d247Privacy as Gate;
  const run = (script: string) => new Function("window", script)(win);
  return { gate, doc, run };
}

describe("privacy gate (Ghulam, 11 Dec 2026)", () => {
  it("a US visitor: analytics and ad tags load", () => {
    const { gate } = browser({ cookie: "d247_cc=US" });
    expect(gate.state).toMatchObject({ consentRegion: false, analytics: true, ads: true });
  });

  it("a UK visitor who has not answered: nothing loads until Accept, then each tag once", () => {
    const { gate, doc } = browser({ cookie: "d247_cc=GB" });
    expect(gate.state).toMatchObject({ consentRegion: true, consent: null, analytics: false, ads: false });
    let meta = 0;
    let posthog = 0;
    gate.add("ads", () => meta++);
    gate.add("analytics", () => posthog++);
    expect([meta, posthog]).toEqual([0, 0]);
    doc.cookie = "d247_cc=GB; d247_consent=granted";
    gate.refresh();
    gate.refresh();
    expect([meta, posthog]).toEqual([1, 1]);
  });

  it("a UK/EU Reject keeps everything off", () => {
    expect(browser({ cookie: "d247_cc=DE; d247_consent=denied" }).gate.state).toMatchObject({ analytics: false, ads: false });
  });

  it("no country cookie: a Europe/* time zone counts as UK/EU", () => {
    expect(browser({ timeZone: "Europe/London" }).gate.state.consentRegion).toBe(true);
    expect(browser({ timeZone: "America/New_York" }).gate.state.consentRegion).toBe(false);
  });

  it("the country cookie wins over the time zone", () => {
    expect(browser({ cookie: "d247_cc=US", timeZone: "Europe/Paris" }).gate.state.consentRegion).toBe(false);
  });

  it("Global Privacy Control: no ad tags, analytics still allowed outside the UK/EU", () => {
    expect(browser({ cookie: "d247_cc=US", gpc: true }).gate.state).toMatchObject({ gpc: true, adOptOut: true, ads: false, analytics: true });
  });

  it("the Do Not Sell opt-out: no ad tags, even after a UK Accept", () => {
    expect(browser({ cookie: "d247_cc=US; d247_ad_optout=1" }).gate.state).toMatchObject({ adOptOut: true, ads: false });
    expect(browser({ cookie: "d247_cc=GB; d247_consent=granted; d247_ad_optout=1" }).gate.state).toMatchObject({ analytics: true, ads: false });
  });

  it("an explicit Reject counts anywhere (Cookie settings in the footer)", () => {
    expect(browser({ cookie: "d247_cc=US; d247_consent=denied" }).gate.state).toMatchObject({ analytics: false, ads: false });
  });

  it("gatedScript registers a tag with the gate instead of running it", () => {
    const { gate, run } = browser({ cookie: "d247_cc=GB" });
    run(gatedScript("ads", "window.loaded=(window.loaded||0)+1;"));
    const win = (gate as unknown as { queue: unknown[] }).queue;
    expect(win).toHaveLength(1);
  });
});
