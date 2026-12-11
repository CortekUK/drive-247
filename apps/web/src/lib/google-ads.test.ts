import { describe, expect, it } from "vitest";
import { afterEach, beforeEach, vi } from "vitest";
import {
  GOOGLE_ADS_ID,
  GOOGLE_ADS_TRIAL_LABEL,
  GOOGLE_TAG_CONTAINER_ID,
  googleTagScript,
  isTagDebug,
  rememberTagDebug,
  trackGoogleTrialStarted,
} from "./google-ads";

const LIVE = `/^(www\\.)?drive-247\\.com$/.test(location.hostname)`;

describe("googleTagScript (Google tag container, Neema 11 Dec 2026)", () => {
  it("loads Neema's container by default, as Google's own snippet", () => {
    expect(GOOGLE_TAG_CONTAINER_ID).toBe("GTM-P9GK2HJK");
    const s = googleTagScript(LIVE);
    expect(s).toContain("https://www.googletagmanager.com/gtm.js?id=GTM-P9GK2HJK");
    expect(s).toContain("window.dataLayer=window.dataLayer||[]");
    expect(s).toContain('gtag("js",new Date())');
  });

  it("keeps the two rules: not in a frame, the live site only", () => {
    expect(googleTagScript(LIVE)).toMatch(/^if\(window\.self===window\.top&&\/\^\(www/);
  });

  it("with the container, loads no second tag and does not configure the AW- id again", () => {
    // The container already configures the account (live site, 11 Dec): a second config would
    // count every page view twice.
    const s = googleTagScript(LIVE, { container: "GTM-P9GK2HJK", adsId: "AW-1234567890" });
    expect(s.match(/googletagmanager\.com/g)).toHaveLength(1);
    expect(s).not.toContain("gtag/js");
    expect(s).not.toContain('gtag("config"');
  });

  it("falls back to gtag.js for the AW- id when there is no container, and to nothing when neither", () => {
    expect(googleTagScript(LIVE, { adsId: "AW-1234567890" })).toContain("gtag/js?id=AW-1234567890");
    expect(googleTagScript(LIVE, {})).toBe("");
  });

  it("refuses an id that is not a container id", () => {
    expect(googleTagScript(LIVE, { container: 'GTM-X"};alert(1)//' })).toBe("");
  });
});

describe("trackGoogleTrialStarted (Neema's dev brief, 10 Dec v2)", () => {
  const calls: unknown[][] = [];
  const store = new Map<string, string>();
  const storage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
  };
  beforeEach(() => {
    calls.length = 0;
    store.clear();
    vi.stubGlobal("window", {
      gtag: (...args: unknown[]) => calls.push(args),
      localStorage: storage,
      sessionStorage: storage,
      location: { search: "" },
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  const trial = {
    transactionId: "sub_123",
    value: 1,
    currency: "USD",
    userData: {
      email: "jane@gmail.com",
      phone_number: "+13125550123",
      address: { first_name: "Jane", last_name: "Doe", city: "Austin", region: "TX", country: "US" },
    },
  };

  it("uses Neema's account and label", () => {
    expect(GOOGLE_ADS_ID).toBe("AW-18627920246");
    expect(GOOGLE_ADS_TRIAL_LABEL).toBe("r4hpCLzX2MkdEPaCvrJF");
  });

  it("sets the user's details, then sends the conversion with her values", () => {
    trackGoogleTrialStarted(trial);
    expect(calls).toEqual([
      ["set", "user_data", trial.userData],
      [
        "event",
        "conversion",
        { send_to: "AW-18627920246/r4hpCLzX2MkdEPaCvrJF", value: 1, currency: "USD", transaction_id: "sub_123" },
      ],
    ]);
  });

  it("once per subscription on this browser, and nothing when the server says no", () => {
    trackGoogleTrialStarted(trial);
    trackGoogleTrialStarted(trial);
    trackGoogleTrialStarted(null);
    trackGoogleTrialStarted(undefined);
    expect(calls.filter((c) => c[0] === "event")).toHaveLength(1);
  });

  it("does nothing without the tag (opted out, or not accepted in the UK/EU)", () => {
    vi.stubGlobal("window", { localStorage: storage, location: { search: "" } });
    expect(() => trackGoogleTrialStarted(trial)).not.toThrow();
    expect(store.size).toBe(0);
  });

  it("remembers Tag Assistant for the rest of the tab", () => {
    expect(isTagDebug()).toBe(false);
    (window as unknown as { location: { search: string } }).location.search = "?gtm_debug=x";
    rememberTagDebug();
    (window as unknown as { location: { search: string } }).location.search = "";
    expect(isTagDebug()).toBe(true);
  });
});
