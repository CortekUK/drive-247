import { describe, expect, it } from "vitest";
import { GOOGLE_TAG_CONTAINER_ID, googleTagScript } from "./google-ads";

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

  it("with an AW- id, configures it on the same queue and loads no second tag", () => {
    const s = googleTagScript(LIVE, { container: "GTM-P9GK2HJK", adsId: "AW-1234567890" });
    expect(s.match(/googletagmanager\.com/g)).toHaveLength(1);
    expect(s).not.toContain("gtag/js");
    expect(s).toContain('gtag("config","AW-1234567890",{allow_enhanced_conversions:true})');
  });

  it("falls back to gtag.js for the AW- id when there is no container, and to nothing when neither", () => {
    expect(googleTagScript(LIVE, { adsId: "AW-1234567890" })).toContain("gtag/js?id=AW-1234567890");
    expect(googleTagScript(LIVE, {})).toBe("");
  });

  it("refuses an id that is not a container id", () => {
    expect(googleTagScript(LIVE, { container: 'GTM-X"};alert(1)//' })).toBe("");
  });
});
