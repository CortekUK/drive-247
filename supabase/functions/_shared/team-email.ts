// feat-016 (Bryan's document, item 9): is this signup a team member's? Then it runs on Stripe test mode.
// The list lives in team_email_rules (super admin → Customer Management → Signups → Team accounts).
// A failed lookup answers false: a real customer must never be put on test mode by an outage.
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

export async function isTeamEmail(db: SupabaseClient, email: string | null | undefined): Promise<boolean> {
  if (!email) return false;
  try {
    const { data, error } = await db.rpc("is_team_email", { p_email: email });
    return !error && data === true;
  } catch {
    return false;
  }
}
