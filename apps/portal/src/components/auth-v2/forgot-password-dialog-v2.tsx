"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { callAccountFn } from "@/lib/account-functions";
import { isEmailPending } from "@/lib/signup-verify";
import { isWrongPortal } from "@/lib/wrong-portal";
import { fetchAppUserResult, useAuthStore } from "@/stores/auth-store";
import { useTenant } from "@/contexts/TenantContext";
import { Button } from "@/components/ui-v2/button";
import { Input } from "@/components/ui-v2/input";
import { CodeInput } from "@/components/ui-v2/code-input";
import { Label } from "@/components/ui-v2/label";
import { PasswordInput } from "@/components/ui/password-input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui-v2/dialog";
import { toast } from "@/hooks/use-toast";

/**
 * Forgot password on the v2 login — a six-digit code, not a link.
 *
 * Three screens in one dialog:
 *   1. the address → `resetPasswordForEmail` with `?otp=1` on the redirect,
 *      which tells `custom-auth-email` to send a code instead of a button;
 *   2. the code → `verifyOtp({ type: "recovery" })`, which is Supabase checking
 *      the code itself. A login from another company stops here with the login
 *      page's own message, its password untouched (Hamza, 22 Dec);
 *   3. the new password → `updateUser({ password })`.
 *
 * Checking the code signs the person in. The login page holds its redirect
 * while this window is open, so the password can be chosen (and any error read)
 * before the dashboard takes over.
 *
 * Step one always reports success: saying whether an address exists, or whose it
 * is, would let anyone list a tenant's staff. That is why the company is checked
 * after the code and not before.
 *
 * v1's login is untouched and still sends the link to /reset-password.
 */
export function ForgotPasswordDialogV2({
  open,
  onOpenChange,
  initialEmail,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialEmail: string;
}) {
  const [email, setEmail] = useState("");
  const { tenant } = useTenant();
  const [codeSent, setCodeSent] = useState(false);
  const [codeOk, setCodeOk] = useState(false);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setEmail(initialEmail);
    setCodeSent(false);
    setCodeOk(false);
    setCode("");
    setPassword("");
    setConfirm("");
    setError("");
  }, [open, initialEmail]);

  const sendCode = async () => {
    const address = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
      setError("Enter the email address you sign in with.");
      return;
    }
    setError("");
    setBusy(true);
    try {
      await supabase.auth.resetPasswordForEmail(address, {
        redirectTo: `${window.location.origin}/reset-password?otp=1`,
      });
    } catch {
      /* Same answer either way — see the header. */
    } finally {
      setBusy(false);
      setCodeSent(true);
      toast({
        title: "Check your email",
        description: "If that address belongs to an account, I've sent it a six-digit code.",
      });
    }
  };

  const checkCode = async (value = code) => {
    if (busy) return;
    if (value.trim().length < 6) {
      setError("Enter the six-digit code from your email.");
      return;
    }
    setError("");
    setBusy(true);
    try {
      const { data: verified, error: codeError } = await supabase.auth.verifyOtp({
        type: "recovery",
        email: email.trim(),
        token: value.trim(),
      });
      if (codeError || !verified.user) {
        setCode("");
        setError("That code didn't work. Check it, or send a new one.");
        return;
      }

      // The same checks as the emailed sign-in code (sign-in-code-dialog).
      const profile = await fetchAppUserResult(verified.user);
      if (profile.status !== "ok" || (!profile.appUser.is_super_admin && !profile.appUser.is_active)) {
        await supabase.auth.signOut({ scope: "local" });
        setCode("");
        setError(
          profile.status === "unavailable"
            ? "We could not load your account just now. Please send a new code and try again."
            : profile.status === "absent"
              ? "There is no portal account for this email. Ask your administrator to invite you."
              : "Your account has been deactivated. Please contact your system administrator.",
        );
        return;
      }
      if (isWrongPortal(profile.appUser, tenant?.id)) {
        // The login page signs them out and shows its message.
        useAuthStore.setState({ user: verified.user, appUser: profile.appUser, loading: false, initialized: true });
        onOpenChange(false);
        return;
      }

      // For a new owner whose email is still to confirm, this code confirms it
      // too, so the dashboard does not ask for another one (Hamza, 22 Dec).
      if (isEmailPending(verified.user)) {
        await callAccountFn("signup-verify-email", { action: "verify", code: value.trim() });
      }
      setCodeOk(true);
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const problem = (): string | null => {
    if (password !== confirm) return "Passwords do not match.";
    if (password.length < 12) return "Password must be at least 12 characters long.";
    if (!/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/\d/.test(password)) {
      return "Password must contain uppercase, lowercase, and numeric characters.";
    }
    return null;
  };

  const resetPassword = async () => {
    const issue = problem();
    if (issue) {
      setError(issue);
      return;
    }
    setError("");
    setBusy(true);
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password });
      // Typing the password they already have is no failure: it still works.
      const samePassword =
        updateError?.code === "same_password" || /different from the old/i.test(updateError?.message ?? "");
      if (updateError && !samePassword) throw updateError;

      // feat-001: a password now exists. Tell the server (it also ends a 3-step
      // signup's "password still owed" flag) and bring that into the session,
      // or the portal would keep treating this account as having none.
      await callAccountFn("account-identity-check", { action: "password_set" });
      await supabase.auth.refreshSession().catch(() => {});

      toast(
        samePassword
          ? { title: "You're signed in", description: "That is already your password, so nothing changed." }
          : { title: "Password updated", description: "You're signed in with your new password." },
      );
      onOpenChange(false);
    } catch (e: any) {
      setError(e?.message || "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Reset your password</DialogTitle>
          <DialogDescription>
            {codeOk
              ? "Choose a new password for your account."
              : codeSent
                ? `Enter the code I sent to ${email.trim()}.`
                : "I'll email you a six-digit code to confirm it's you."}
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4">
          {!codeSent ? (
            <div className="space-y-1.5">
              <Label htmlFor="reset-email">Email</Label>
              <Input
                id="reset-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && !busy && sendCode()}
                placeholder="you@example.com"
                autoFocus
              />
            </div>
          ) : !codeOk ? (
            <div className="space-y-1.5">
              <Label htmlFor="reset-code">Six-digit code</Label>
              <CodeInput
                id="reset-code"
                value={code}
                onChange={setCode}
                onComplete={(v) => void checkCode(v)}
                disabled={busy}
                autoFocus
              />
              <button
                type="button"
                className="text-[12px] font-medium text-foreground underline-offset-2 hover:underline"
                onClick={sendCode}
                disabled={busy}
              >
                Send a new code
              </button>
            </div>
          ) : (
            <>
              <div className="space-y-1.5">
                <Label htmlFor="reset-password">New password</Label>
                <PasswordInput
                  id="reset-password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 12 characters"
                  autoFocus
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="reset-confirm">Confirm password</Label>
                <PasswordInput
                  id="reset-confirm"
                  autoComplete="new-password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  placeholder="Type it again"
                />
              </div>
              <p className="text-[12px] text-muted-foreground">
                At least 12 characters, with an uppercase letter, a lowercase letter and a
                number.
              </p>
            </>
          )}

          {error && <p className="text-[13px] text-destructive">{error}</p>}

          <Button onClick={() => void (codeOk ? resetPassword() : codeSent ? checkCode() : sendCode())} disabled={busy} className="w-full">
            {busy ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : codeOk ? (
              "Reset password"
            ) : codeSent ? (
              "Continue"
            ) : (
              "Send code"
            )}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
