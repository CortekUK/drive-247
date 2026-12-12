import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * feat-024 privacy · a short-lived pass that says "this browser just found or created customer
 * C for company T". The checkout's later steps (the rental, the invoice, the documents) must
 * present it, so nobody can book, or link an ID check, under a customer id they typed in.
 *
 * Signed with the server key, which never leaves the server. Valid for 3 hours: long enough to
 * fill in a checkout slowly and come back from the card page, short enough to be useless later.
 */

const LIFETIME_SECONDS = 3 * 60 * 60;

function secret(): string {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("SUPABASE_SERVICE_ROLE_KEY is not set on the booking site");
  return key;
}

function sign(payload: string): string {
  return createHmac("sha256", secret()).update(`booking-pass.v1.${payload}`).digest("base64url");
}

export function makePass(tenantId: string, customerId: string): string {
  const exp = Math.floor(Date.now() / 1000) + LIFETIME_SECONDS;
  const payload = `${tenantId}.${customerId}.${exp}`;
  return `${payload}.${sign(payload)}`;
}

/** The customer id the pass is for, or null if it is forged, expired or for another company. */
export function readPass(pass: unknown, tenantId: string): string | null {
  if (typeof pass !== "string") return null;
  const parts = pass.split(".");
  if (parts.length !== 4) return null;
  const [t, c, exp, mac] = parts;
  const expected = sign(`${t}.${c}.${exp}`);
  const a = Buffer.from(mac);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  if (t !== tenantId) return null;
  if (!/^\d+$/.test(exp) || Number(exp) < Date.now() / 1000) return null;
  return c;
}
