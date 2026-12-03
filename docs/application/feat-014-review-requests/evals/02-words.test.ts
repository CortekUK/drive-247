import { describe, expect, it } from "vitest";
import { reviewMessage } from "../../../../supabase/functions/_shared/review-request";
import { isGoogleReviewUrl } from "../../../../apps/portal/src/lib/google-review-url";

describe("02 review request words and link", () => {
  const m = reviewMessage({ company: "Northwind Rentals", firstName: "Rita Renter", reviewUrl: "https://g.page/r/abc/review" });
  it("02.1 the email greets the renter by first name and carries the company's own link", () => {
    expect(m.subject).toBe("How was your trip with Northwind Rentals?");
    const html = m.emailHtml((s) => s);
    expect(html).toContain("Hi Rita,");
    expect(html).toContain('href="https://g.page/r/abc/review"');
  });
  it("02.2 nothing is pre-written: no star rating or review text is suggested", () => {
    const html = m.emailHtml((s) => s).toLowerCase();
    expect(html).not.toMatch(/5 stars|five stars|★|copy this|suggested review/);
  });
  it("02.3 the text is short and has the link", () => {
    expect(m.sms.length).toBeLessThan(200);
    expect(m.sms).toContain("https://g.page/r/abc/review");
  });
  it("02.4 only a Google review link is accepted in settings", () => {
    for (const ok of ["https://g.page/r/abc/review", "https://search.google.com/local/writereview?placeid=x", "https://maps.app.goo.gl/xyz"]) expect(isGoogleReviewUrl(ok)).toBe(true);
    for (const bad of ["http://g.page/r/abc", "https://evil.example/review", "not a link"]) expect(isGoogleReviewUrl(bad)).toBe(false);
  });
});
