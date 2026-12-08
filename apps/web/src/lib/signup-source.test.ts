import { describe, expect, it } from "vitest";
import { channelOf } from "./signup-source";

const p = (q: string) => new URLSearchParams(q);
const HOST = "www.drive-247.com";

describe("channelOf (Google Ads and SEO list, item 5)", () => {
  it("credits a Google ad click, including iPhone click ids", () => {
    expect(channelOf(p("gclid=abc123456789"), "", HOST)).toBe("google");
    expect(channelOf(p("gbraid=abc123456789"), "", HOST)).toBe("google");
    expect(channelOf(p("wbraid=abc123456789"), "", HOST)).toBe("google");
    expect(channelOf(p("utm_source=google&utm_medium=cpc"), "", HOST)).toBe("google");
  });
  it("credits Meta and TikTok ads", () => {
    expect(channelOf(p("fbclid=x"), "", HOST)).toBe("meta");
    expect(channelOf(p("utm_source=instagram"), "", HOST)).toBe("meta");
    expect(channelOf(p("ttclid=x"), "", HOST)).toBe("tiktok");
  });
  it("tells organic search, social referrals, other sites and direct apart", () => {
    expect(channelOf(p(""), "https://www.google.com/", HOST)).toBe("organic");
    expect(channelOf(p(""), "https://www.bing.com/search?q=x", HOST)).toBe("organic");
    expect(channelOf(p(""), "https://l.facebook.com/", HOST)).toBe("meta");
    expect(channelOf(p(""), "https://www.reddit.com/r/turo", HOST)).toBe("referral");
    expect(channelOf(p(""), "", HOST)).toBe("direct");
  });
  it("ignores our own pages, so moving around the site keeps the first channel", () => {
    expect(channelOf(p(""), "https://www.drive-247.com/turo-alternative", HOST)).toBeNull();
  });
});
