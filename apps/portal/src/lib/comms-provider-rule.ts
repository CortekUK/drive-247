/**
 * feat-023: which provider a company texts and calls through. Pure, so the eval
 * can run it. Same rule as supabase/functions/_shared/telnyx-pure.ts.
 * Telnyx once connected; else Twilio while an old Twilio connection is stored;
 * else Telnyx, so every new connection is Telnyx.
 */
export type CommsProvider = "telnyx" | "twilio";

export function commsProvider(
  row: { telnyx_account_label?: string | null; twilio_account_sid?: string | null } | null | undefined,
): CommsProvider {
  if (row?.telnyx_account_label) return "telnyx";
  if (row?.twilio_account_sid) return "twilio";
  return "telnyx";
}
