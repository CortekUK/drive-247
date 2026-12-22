"use client";

import { useEffect, useState } from "react";
import { ArrowLeft, Loader2, Mail } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { callAccountFn } from "@/lib/account-functions";
import { useAuthStore } from "@/stores/auth-store";
import { toast } from "@/hooks/use-toast";
import { Button } from "@/components/ui-v2/button";
import { CodeInput } from "@/components/ui-v2/code-input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui-v2/dialog";
import { PasswordChangePanelV2 } from "./password-change-panel-v2";

/**
 * "Change password" from the profile, in a window of its own (Ghulam, 22 Dec
 * 2026: "it should close this and open its own whole screen"). It looks like
 * the signup's "Choose a password" and "Check your email", and draws the same
 * password form.
 *
 *   1. The new password.
 *   2. The six-digit code: a sign-in code to the account's own address
 *      (`signInWithOtp`, `shouldCreateUser: false`), checked with
 *      `verifyOtp({ type: "email" })`, and only then `updateUser({ password })`.
 *
 * Supabase's own reauthentication nonce is not used: with "Secure password
 * change" it is only enforced for sessions older than 24h, so a code asked for
 * every time would go unchecked most of the time. This one is always checked.
 * It also works for someone who signed up with Google and has no password yet.
 */
export function ChangePasswordDialogV2({
  open,
  hasPassword,
  onCancel,
  onDone,
}: {
  open: boolean;
  /** False for a Google-only account, which sets its first one here. */
  hasPassword: boolean;
  onCancel: () => void;
  onDone: () => void;
}) {
  const [busy, setBusy] = useState(false);
  // Kept while the window is closed, so opening it again does not ask for
  // another code inside the minute: the one already sent still works.
  const [email, setEmail] = useState("");
  const [cooldown, setCooldown] = useState(0);
  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((v) => v - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !busy) onCancel();
      }}
    >
      <DialogContent className="max-h-[90vh] grid-cols-[minmax(0,1fr)] overflow-y-auto sm:max-w-md max-sm:px-5" data-testid="change-password-dialog">
        {/* Everything typed lives in here, so it is gone when the window closes. */}
        <Steps {...{ hasPassword, onCancel, onDone, busy, setBusy, email, setEmail, cooldown, setCooldown }} />
      </DialogContent>
    </Dialog>
  );
}

function Steps({
  hasPassword,
  onCancel,
  onDone,
  busy,
  setBusy,
  email,
  setEmail,
  cooldown,
  setCooldown,
}: {
  hasPassword: boolean;
  onCancel: () => void;
  onDone: () => void;
  busy: boolean;
  setBusy: (busy: boolean) => void;
  /** Where the last code went. */
  email: string;
  setEmail: (email: string) => void;
  cooldown: number;
  setCooldown: (seconds: number) => void;
}) {
  const appUser = useAuthStore((s) => s.appUser);

  const [stage, setStage] = useState<"password" | "code">("password");
  const [password, setPassword] = useState("");
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [code, setCode] = useState("");
  /** The code was right, in this window: a refused password needs no second code. */
  const [proved, setProved] = useState(false);
  const [message, setMessage] = useState<{ tone: "error" | "info"; text: string } | null>(null);

  /** Emails the code to the address the account signs in with. */
  const sendCode = async (): Promise<string | null> => {
    try {
      const { data } = await supabase.auth.getUser();
      const address = data?.user?.email ?? appUser?.email ?? "";
      const { error } = await supabase.auth.signInWithOtp({
        email: address,
        // `otp=1` asks custom-auth-email for a code instead of a link.
        options: { shouldCreateUser: false, emailRedirectTo: `${window.location.origin}/?otp=1` },
      });
      if (error) throw error;
      setEmail(address);
      setCooldown(60);
      return null;
    } catch (error: any) {
      return error?.message || "We could not send a code. Please try again.";
    }
  };

  /** Saves it. Only ever called once the code has been checked. */
  const save = async (next: string): Promise<string | null> => {
    try {
      const { error } = await supabase.auth.updateUser({ password: next });
      if (error) {
        return (error as { code?: string }).code === "same_password"
          ? "That is already your password. Choose a different one."
          : error.message;
      }
      if (appUser?.id) {
        await (supabase as any).from("app_users").update({ must_change_password: false }).eq("id", appUser.id);
        useAuthStore.setState({ appUser: { ...appUser, must_change_password: false } });
      }
      // 07.2: a Google-only account now has a password too. It also ends a
      // signup's "password still owed" flag; the refresh brings that into this
      // session so the verify window stops asking.
      await callAccountFn("account-identity-check", { action: "password_set" });
      await supabase.auth.refreshSession().catch(() => undefined);
      toast({ title: "Password updated", description: "Your new password is live." });
      onDone();
      return null;
    } catch (error: any) {
      return error?.message || "We could not update your password. Please try again.";
    }
  };

  const submitPassword = async (next: string): Promise<string | null> => {
    setPassword(next);
    if (proved) return save(next);
    // Back and forward again within the minute: the code already sent still works.
    const problem = email && cooldown > 0 ? null : await sendCode();
    if (problem) return problem;
    setCode("");
    setMessage(null);
    setStage("code");
    return null;
  };

  const checkCode = async (value: string) => {
    if (value.trim().length !== 6 || busy) return;
    setBusy(true);
    setMessage(null);
    const { error } = await supabase.auth
      .verifyOtp({ type: "email", email, token: value.trim() })
      .catch((e: unknown) => ({ error: e }));
    if (error) {
      setBusy(false);
      setCode("");
      setMessage({ tone: "error", text: "That code didn't work. Check it, or send a new one." });
      return;
    }
    setProved(true);
    setCooldown(0); // a code works once, so the next Continue sends a new one
    const problem = await save(password);
    setBusy(false);
    if (problem) {
      setPasswordError(problem);
      setStage("password");
    }
  };

  const resend = async () => {
    if (busy || cooldown > 0) return;
    setBusy(true);
    setMessage(null);
    const problem = await sendCode();
    setBusy(false);
    setMessage(problem ? { tone: "error", text: problem } : { tone: "info", text: "A new code is on its way." });
  };

  if (stage === "password") {
    return (
      <>
        <DialogHeader>
          <DialogTitle className="text-xl">{hasPassword ? "Change password" : "Set a password"}</DialogTitle>
          <DialogDescription>
            {appUser?.must_change_password
              ? "A password change is required before continuing."
              : "You'll use it the next time you sign in."}
          </DialogDescription>
        </DialogHeader>
        <PasswordChangePanelV2
          label="New password"
          submitLabel={proved ? "Save password" : "Continue"}
          busyLabel={proved ? "Saving…" : "Sending code…"}
          cancelLabel="Cancel"
          startWith={password}
          startError={passwordError}
          onSubmit={submitPassword}
          onCancel={onCancel}
        />
      </>
    );
  }

  return (
    <>
      <DialogHeader className="items-center gap-2 text-center">
        <span aria-hidden className="mb-1 flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary">
          <Mail className="size-5" />
        </span>
        <DialogTitle className="text-xl">Check your email</DialogTitle>
        <DialogDescription>
          Enter the 6-digit code we sent to
          <span className="block font-medium text-foreground [overflow-wrap:anywhere]">{email}</span>
        </DialogDescription>
      </DialogHeader>
      <div className="space-y-5">
        <CodeInput id="change-password-code" className="mx-auto" value={code} onChange={setCode} onComplete={(v) => void checkCode(v)} disabled={busy} autoFocus />
        {message && (
          <p role={message.tone === "error" ? "alert" : "status"} className={message.tone === "error" ? "text-center text-[13px] text-destructive" : "text-center text-[13px] text-muted-foreground"}>
            {message.text}
          </p>
        )}
        <Button className="min-h-11 w-full" onClick={() => void checkCode(code)} disabled={busy || code.trim().length !== 6}>
          {busy && <Loader2 className="animate-spin" aria-hidden />}
          {busy ? "Checking…" : "Update password"}
        </Button>
        <div className="-my-2 flex flex-wrap items-center justify-center gap-x-6 text-[13px]">
          <button
            type="button"
            onClick={() => void resend()}
            disabled={busy || cooldown > 0}
            className="min-h-11 font-medium text-foreground underline-offset-2 hover:underline disabled:cursor-default disabled:text-muted-foreground disabled:no-underline"
          >
            {cooldown > 0 ? `Send a new code in ${cooldown}s` : "Send a new code"}
          </button>
          <button
            type="button"
            onClick={() => {
              setPasswordError(null);
              setStage("password");
            }}
            disabled={busy}
            className="inline-flex min-h-11 items-center gap-1.5 font-medium text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft aria-hidden className="size-3.5" />
            Back
          </button>
        </div>
      </div>
    </>
  );
}
