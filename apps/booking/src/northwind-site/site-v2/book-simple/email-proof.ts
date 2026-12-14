import { useCustomerAuthStore } from "@nw/lib/stores/customer-auth-store";

/**
 * Has this signed-in person proved they own their email?
 *
 * Being signed in is not enough. Signing up with a password marks the email as
 * confirmed without sending anything to it, so only a sign-in by emailed code,
 * or by Google or Apple, counts. The session says which one it was.
 */
export function emailProved(email: string): boolean {
  const { session, membership } = useCustomerAuthStore.getState();
  const mine = membership?.customer.email?.trim().toLowerCase();
  if (!session || !mine || mine !== email.trim().toLowerCase()) return false;
  try {
    const part = session.access_token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const { amr } = JSON.parse(atob(part)) as { amr?: { method?: string }[] };
    return (amr ?? []).some(({ method }) => ["otp", "magiclink", "oauth"].includes(method ?? ""));
  } catch {
    return false;
  }
}
