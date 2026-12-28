import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { useV2 } from "@/lib/v2-context";

/**
 * feat-024 spec 08: the two emails about a customer's own account, sent by the
 * `customer-login` edge function. v2 only: v1 portals keep working as before.
 */

type Result = { sent: boolean; to?: string; reason?: string };

async function call(action: "send" | "blocked", customerId: string, onlyIfMissing = false): Promise<Result> {
  const { data, error } = await supabase.functions.invoke("customer-login", { body: { action, customerId, onlyIfMissing } });
  if (error || typeof data?.sent !== "boolean") return { sent: false, reason: "email_failed" };
  return data as Result;
}

/** Why the sign-in details did not go out, in words staff can act on. */
function whyNot(result: Result): string {
  switch (result.reason) {
    case "no_email":
      return "They have no email. Add one, then press Send sign-in details on their page.";
    case "blocked":
      return "They are blocked. Unblock them first.";
    case "other_email":
      return `They already sign in with ${result.to}, so they need to use that email.`;
    default:
      return "Open their page, press the ⋯ button and then Send sign-in details to try again.";
  }
}

export function useCustomerLogin() {
  const v2 = useV2("chrome");
  const { toast } = useToast();

  /** Make their login if they have none, email them how to sign in, and say how it went. */
  const sendSignInDetails = async (customerId: string, name: string) => {
    const result = await call("send", customerId);
    if (result.sent) toast({ title: "Sign-in details sent", description: `${name} will get them at ${result.to}.` });
    else toast({ title: "Sign-in details not sent", description: whyNot(result), variant: "destructive" });
  };

  /** For a customer made in passing (an enquiry, a lead). Does nothing if they have a login. */
  const giveLoginQuietly = (customerId: string) => {
    if (v2) void call("send", customerId, true);
  };

  /** Tell customers who were just blocked. Staff hear about it only when an email fails. */
  const tellBlocked = async (customerIds: string[]) => {
    if (!v2) return;
    for (const id of customerIds) {
      const result = await call("blocked", id);
      if (!result.sent && result.reason !== "no_email") {
        toast({ title: "Blocked, but not emailed", description: "The email telling them did not go out.", variant: "destructive" });
      }
    }
  };

  return { sendSignInDetails, giveLoginQuietly, tellBlocked };
}
