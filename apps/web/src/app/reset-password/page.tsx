import type { Metadata } from "next";

import { ResetPasswordScreen } from "@/components/onboarding/reset-password-screen";

/**
 * `/reset-password?token_hash=…&type=recovery`: where the "Reset my password"
 * email lands (Ghulam, 22 Dec 2026). The new password is chosen on the site the
 * request came from (ray2, staging, drive-247.com); then this page signs the
 * person in to their own portal. Nothing on the server reads the address.
 */
export const metadata: Metadata = {
  title: "Reset your password — Drive247",
  robots: { index: false, follow: false },
};

export default function ResetPasswordPage() {
  return <ResetPasswordScreen />;
}
