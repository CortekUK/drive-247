/**
 * feat-001 spec 04: who sees the portal's "confirm your email and choose a
 * password" window, and when it stops waiting for a first vehicle or customer.
 *
 * The one place these rules live. Pure (no imports), so the spec 04 eval runs
 * it in Vitest. The flags are written by the server only (signup-begin sets
 * them, signup-verify-email and signup-set-password clear them), in the
 * account's app_metadata, which the person cannot edit.
 */

export const PENDING_EMAIL = "d247_signup_email_pending";
export const PENDING_PASSWORD = "d247_signup_password_pending";

/** The window opens by itself, and stays, this many hours after the account was made (spec 04.4). */
export const VERIFY_DEADLINE_HOURS = 72;

type MaybeUser = { app_metadata?: Record<string, unknown> | null; created_at?: string | null } | null | undefined;

export function isEmailPending(user: MaybeUser): boolean {
  return user?.app_metadata?.[PENDING_EMAIL] === true;
}

export function isPasswordPending(user: MaybeUser): boolean {
  return user?.app_metadata?.[PENDING_PASSWORD] === true;
}

/** Anyone with a flag still set has the window to do; Google signups and finished accounts never do (04.7). */
export function needsSignupVerify(user: MaybeUser): boolean {
  return isEmailPending(user) || isPasswordPending(user);
}

/** Seconds between two codes; the server holds to the same (03.7). */
export const CODE_WAIT_SECONDS = 60;
/** A code works for 30 minutes (03.6). One this old is replaced, so nobody types one about to run out. */
const CODE_REUSE_MS = 10 * 60 * 1000;

/**
 * Seconds "Send a new code" waits when the window opens (03.19). A code sent
 * in the last 10 minutes is in the inbox, so the wait runs first. 0 means there
 * is none that recent, and the window sends one itself (03.21).
 */
export function codeWaitOnOpen(sentAt: string | null | undefined, now: Date = new Date()): number {
  const age = now.getTime() - new Date(sentAt ?? "").getTime();
  return Number.isNaN(age) || age >= CODE_REUSE_MS ? 0 : CODE_WAIT_SECONDS;
}

/** True from exactly 72 hours after `createdAt` (04.4). */
export function isSignupVerifyOverdue(createdAt: Date | string, now: Date = new Date()): boolean {
  const start = typeof createdAt === "string" ? new Date(createdAt) : createdAt;
  if (Number.isNaN(start.getTime())) return false;
  return now.getTime() - start.getTime() >= VERIFY_DEADLINE_HOURS * 60 * 60 * 1000;
}
