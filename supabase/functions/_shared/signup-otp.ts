// =============================================================================
// signup-otp — the email verification code, and the rules around it.
//
// WHY IT IS HAND-ROLLED RATHER THAN SUPABASE'S OWN
// ------------------------------------------------
// Supabase can email a confirmation itself, but turning that on is a
// PROJECT-WIDE auth setting: it would start demanding confirmation for every
// user of every tenant, including the 64 operator portals and their customers,
// and `custom-auth-email` deliberately skips signup mail today. The blast
// radius of that switch is the whole platform.
//
// This lives in `app_metadata.d247_signup` instead — service-role-only, already
// the home of every other in-flight signup fact, and scoped to the one flow
// being changed. Nothing outside the signup dialog can see it or be affected
// by it.
//
// WHAT IS STORED, AND WHAT IS NOT
// -------------------------------
// The HASH, never the code. `app_metadata` is readable by anything holding the
// service key, and a plaintext code sitting there is a code anyone with a log
// line or a database dump can replay.
// =============================================================================

/** Six digits: short enough to read aloud, long enough with the attempt cap. */
import { renderDrive247Email } from "./drive247-email.ts";

const CODE_LENGTH = 6;

/** Long enough to find the email, short enough that a leaked code goes stale. */
// 30 minutes since 2026-11-25 (Neema): people who leave Instagram or Facebook to
// find the code often take longer than 10. Still at most OTP_MAX_ATTEMPTS tries
// per code, so a longer life does not make guessing practical.
export const OTP_TTL_MS = 30 * 60 * 1000;

/**
 * Five tries against a 6-digit code is a 1-in-200,000 chance of a blind guess.
 * The cap matters more than the length: without it, 1,000,000 attempts is a
 * few minutes of scripting.
 */
export const OTP_MAX_ATTEMPTS = 5;

/** Stops the resend button being an email cannon pointed at someone's inbox. */
export const OTP_RESEND_COOLDOWN_MS = 60 * 1000;

export interface SignupOtp {
  hash: string;
  expiresAt: string;
  attempts: number;
  sentAt: string;
}

/**
 * A pepper, so a leaked `app_metadata` dump is not directly replayable: the
 * attacker needs the secret as well as the hash.
 *
 * Falls back to the service-role key, which is always present wherever this
 * runs. That is deliberately not ideal and deliberately not fatal — a missing
 * `SIGNUP_OTP_PEPPER` must not take signup down, and the fallback is still a
 * secret the same processes already hold.
 */
function pepper(): string {
  return (
    Deno.env.get("SIGNUP_OTP_PEPPER") ??
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ??
    ""
  );
}

/** Cryptographically random, and never `Math.random()` — this guards an account. */
export function generateCode(): string {
  const bytes = new Uint8Array(CODE_LENGTH);
  crypto.getRandomValues(bytes);
  let out = "";
  for (const b of bytes) out += String(b % 10);
  return out;
}

export async function hashCode(code: string): Promise<string> {
  const data = new TextEncoder().encode(`${code}:${pepper()}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * Constant time. A plain `===` on the hash returns as soon as two characters
 * differ, and that timing is measurable — it turns a 1-in-a-million guess into
 * a character-by-character walk.
 */
export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** What is stored for a code sent just now: its hash and its rules, never the code. */
export async function otpForCode(code: string): Promise<SignupOtp> {
  const now = Date.now();
  return {
    hash: await hashCode(code),
    expiresAt: new Date(now + OTP_TTL_MS).toISOString(),
    attempts: 0,
    sentAt: new Date(now).toISOString(),
  };
}

export async function mintOtp(): Promise<{ code: string; otp: SignupOtp }> {
  const code = generateCode();
  return { code, otp: await otpForCode(code) };
}

export type OtpVerdict =
  | { ok: true }
  | { ok: false; reason: "expired" | "too_many_attempts" | "mismatch" | "absent" };

export async function checkOtp(
  otp: SignupOtp | undefined | null,
  input: string,
): Promise<OtpVerdict> {
  if (!otp) return { ok: false, reason: "absent" };
  if (otp.attempts >= OTP_MAX_ATTEMPTS) {
    return { ok: false, reason: "too_many_attempts" };
  }
  if (Date.now() > new Date(otp.expiresAt).getTime()) {
    return { ok: false, reason: "expired" };
  }
  const candidate = await hashCode(String(input).trim());
  return safeEqual(candidate, otp.hash) ? { ok: true } : { ok: false, reason: "mismatch" };
}

export function canResend(otp: SignupOtp | undefined | null): boolean {
  if (!otp) return true;
  return Date.now() - new Date(otp.sentAt).getTime() >= OTP_RESEND_COOLDOWN_MS;
}

/**
 * The code is in the subject so a phone's notification shows it: the operator
 * can read it without leaving the signup to open the email.
 *
 * "verification code", said in the subject, the preview line, the body and
 * the plain-text part (Ghulam, 2026-11-23): Gmail draws its own "Copy code"
 * card only for mail it is sure carries a one-time code, and those words, a
 * plain-text part and the bare digits are what it reads. Gmail still decides.
 */
export function otpSubject(code: string): string {
  return `${code} is your Drive247 verification code`;
}

/** The plain-text part, sent with the HTML: what code detectors read best. */
export function otpEmailText(code: string): string {
  const minutes = Math.round(OTP_TTL_MS / 60_000);
  return [
    `Your Drive247 verification code is ${code}`,
    "",
    `Enter it on the screen that asked for it. It expires in ${minutes} minutes.`,
    "",
    "Didn't ask for this? You can ignore this email. Nobody can use your address without this code.",
    "",
    "Drive247 · drive-247.com",
  ].join("\n");
}

/**
 * The email, in Drive247's plain letter. It never says who the account belongs to.
 */
export function otpEmailHtml(code: string): string {
  const minutes = Math.round(OTP_TTL_MS / 60_000);
  return renderDrive247Email({
    preheader: `Your Drive247 verification code is ${code}. It expires in ${minutes} minutes.`,
    title: "Confirm your email",
    intro: ["Here is your verification code. Enter it on the screen that asked for it:"],
    code,
    outro: [`This code expires in ${minutes} minutes.`],
    note: "Didn't ask for this? You can ignore this email. Nobody can use your address without this code.",
  });
}
