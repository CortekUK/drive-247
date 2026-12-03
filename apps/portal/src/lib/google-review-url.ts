// feat-014: a Google review link must be https and on Google (g.page, google.com, maps.app.goo.gl).
// No imports, so Vitest runs it.
export function isGoogleReviewUrl(url: string): boolean {
  try {
    const u = new URL(url.trim());
    return u.protocol === "https:" && /(^|\.)(google\.[a-z.]+|g\.page|goo\.gl)$/i.test(u.hostname);
  } catch {
    return false;
  }
}
