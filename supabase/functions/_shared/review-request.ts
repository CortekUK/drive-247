// feat-014 · The words of the review request (Bryan's document, item 12). No imports, so Vitest runs it.
// Written for the renter, short, with the company's own review link; nothing about what to write.

export interface ReviewInput {
  company: string;
  firstName: string | null;
  reviewUrl: string;
}

export function reviewMessage(i: ReviewInput) {
  const company = i.company.trim() || "us";
  const first = (i.firstName ?? "").trim().split(/\s+/)[0] || "there";
  return {
    subject: `How was your trip with ${company}?`,
    preheader: "It takes a minute, and it helps a small business a lot.",
    /** `esc` is the email layout's HTML escaper. */
    emailHtml: (esc: (s: string) => string) => `
<p>Hi ${esc(first)},</p>
<p>Thank you for renting with ${esc(company)}. How was your trip?</p>
<p>If you have a minute, a review on Google helps other people find us, and helps us keep getting better.</p>
<p><a href="${esc(i.reviewUrl)}">Leave a review</a></p>
<p>Thank you,<br>${esc(company)}</p>`,
    sms: `${company}: thanks for renting with us! How was your trip? A quick Google review helps us a lot: ${i.reviewUrl}`,
  };
}
