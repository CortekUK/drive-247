// feat-024 privacy: has the person behind this session proved they own its email address?
//
// Signing up with a password marks the email as confirmed without sending anything to it, so
// "confirmed" proves nothing. A code or link from the inbox does, and so does Google or Apple.
// The session itself says which one was used (`amr`), and keeps saying it when it is renewed.
//
// Pass only a token Supabase has already accepted (auth.getUser): this reads it, it does not check it.
// No imports: the booking site keeps a byte-for-byte copy (apps/booking/src/lib/server/email-proof.ts).

const PROOF = new Set(["otp", "magiclink", "recovery", "oauth"]);

export function sessionProvesEmail(accessToken: string): boolean {
  try {
    const part = accessToken.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const { amr } = JSON.parse(atob(part.padEnd(Math.ceil(part.length / 4) * 4, "="))) as { amr?: unknown };
    return Array.isArray(amr) && amr.some((m) => PROOF.has(typeof m === "string" ? m : m?.method));
  } catch {
    return false;
  }
}
