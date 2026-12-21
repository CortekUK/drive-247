"use client";

/**
 * The landing site's "Choose a new password" page (Ghulam, 22 Dec 2026).
 *
 * The emailed link carries a recovery token's hash. It is spent only when the
 * person presses Save (verifyOtp), so a mail scanner that opens the link cannot
 * use it up. Then: the new password, the signup's "password still owed" flag
 * cleared, a fresh one-time sign-in to their portal from signup-resume, and
 * straight into the dashboard. The session on this site is dropped on the way
 * out; the portal has its own.
 */

import * as React from "react";
import { Check, Circle, Loader2 } from "lucide-react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { getBrowserSupabase } from "@/lib/supabase/browser";
import { accountPasswordSet, signupResume } from "@/components/onboarding/onboarding-api";
import { PasswordToggle } from "@/components/onboarding/password-toggle";
import {
  FieldError,
  SIGNUP_INPUT,
  SIGNUP_LABEL,
  SIGNUP_LEAD,
  SIGNUP_PRIMARY,
  SIGNUP_TITLE,
} from "@/components/onboarding/signup-ui";
const PASSWORD_MAX_LENGTH = 72;

// The portal's rule for a new password (its Forgot password and Change password),
// not signup's: this is the password they sign in to the portal with (Hamza, 22 Dec).
const PORTAL_PASSWORD_RULES: ReadonlyArray<{ label: string; test: (p: string) => boolean }> = [
  { label: "12 characters or more", test: (p) => p.length >= 12 },
  { label: "An uppercase letter", test: (p) => /[A-Z]/.test(p) },
  { label: "A lowercase letter", test: (p) => /[a-z]/.test(p) },
  { label: "A number", test: (p) => /\d/.test(p) },
];

type Phase = "form" | "opening" | "saved-no-portal";

export function ResetPasswordScreen() {
  const [tokenHash, setTokenHash] = React.useState<string | null | undefined>(undefined);
  /** The link's one-time proof of the inbox; saving with it also confirms the email. */
  const [resetProof, setResetProof] = React.useState<string | null>(null);
  const [password, setPassword] = React.useState("");
  const [confirm, setConfirm] = React.useState("");
  const [showPassword, setShowPassword] = React.useState(false);
  const [showConfirm, setShowConfirm] = React.useState(false);
  const [touchedConfirm, setTouchedConfirm] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [linkDead, setLinkDead] = React.useState(false);
  const [phase, setPhase] = React.useState<Phase>("form");
  // Once the link is spent, a retry (say, the new password was refused) must
  // not try to spend it again.
  const verifiedRef = React.useRef(false);

  React.useEffect(() => {
    // The layout's first script moved the token off the address (so no tracker
    // records it); read it from there, or from this tab's storage after a reload.
    let raw = (window as unknown as { __d247Reset?: string }).__d247Reset ?? "";
    if (!raw) {
      try {
        raw = sessionStorage.getItem("d247-reset") ?? "";
      } catch {
        raw = "";
      }
    }
    const p = new URLSearchParams(raw);
    const hash = p.get("token_hash");
    setTokenHash(hash && p.get("type") === "recovery" ? hash : null);
    setResetProof(p.get("proof"));
  }, []);

  const rules = PORTAL_PASSWORD_RULES.map((rule) => ({ rule, met: rule.test(password) }));
  const tooLong = password.length > PASSWORD_MAX_LENGTH;
  const passwordOk = rules.every((r) => r.met) && !tooLong;
  const confirmOk = confirm.length > 0 && confirm === password;
  const showMismatch = touchedConfirm && confirm.length > 0 && !confirmOk;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || !tokenHash) return;
    setError(null);
    if (!passwordOk) {
      setError(tooLong ? "Use at most 72 characters." : "Use at least 12 characters, with an uppercase letter, a lowercase letter and a number.");
      return;
    }
    if (!confirmOk) {
      setTouchedConfirm(true);
      setError("The two passwords don't match.");
      return;
    }
    setBusy(true);
    const supabase = getBrowserSupabase();
    try {
      if (!verifiedRef.current) {
        const { error: verifyError } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: "recovery" });
        if (verifyError) {
          setLinkDead(true);
          return;
        }
        verifiedRef.current = true;
        try {
          sessionStorage.removeItem("d247-reset");
        } catch {
          /* nothing kept */
        }
      }
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) {
        setError(
          /different from the old/i.test(updateError.message)
            ? "Choose a password you haven't used for this account before."
            : updateError.message || "Your password could not be saved. Please try again.",
        );
        return;
      }
      setPhase("opening");
      await accountPasswordSet(resetProof).catch((err) => console.warn("[reset-password] password flag not cleared", err));
      let target: string | null = null;
      try {
        const res = await signupResume({ portalSignIn: true });
        const result = res.signup?.result ?? null;
        const signIn = result?.portalSignInUrl;
        const portal = result?.portalUrl?.replace(/\/+$/, "");
        if (signIn && /^https?:\/\//.test(signIn)) target = signIn;
        else if (portal && /^https?:\/\//.test(portal)) {
          target = `${portal}/login?email=${encodeURIComponent(res.signup?.email ?? "")}`;
        }
      } catch (err) {
        console.warn("[reset-password] could not find the portal", err);
      }
      await supabase.auth.signOut({ scope: "local" }).catch(() => {});
      if (target) {
        window.location.assign(target);
        return;
      }
      setPhase("saved-no-portal");
    } finally {
      setBusy(false);
    }
  };

  let body: React.ReactNode;
  if (tokenHash === undefined) {
    body = <Loader2 className="mx-auto size-6 animate-spin text-indigo-600" aria-label="Loading" />;
  } else if (!tokenHash || linkDead) {
    body = (
      <div className="text-center">
        <h1 className={cn(SIGNUP_TITLE, "text-center")}>This link has expired</h1>
        <p className={cn(SIGNUP_LEAD, "mx-auto mt-4 text-center")}>
          Reset links work once, for an hour. Ask for a new one: tap Sign in, then &quot;Forgot password?&quot;.
        </p>
        <Button asChild className={cn(SIGNUP_PRIMARY, "mt-8 w-full")}>
          <a href="/?signup=start">Get a new link</a>
        </Button>
      </div>
    );
  } else if (phase === "opening") {
    body = (
      <div className="text-center">
        <Loader2 className="mx-auto size-7 animate-spin text-indigo-600" aria-hidden />
        <h1 className={cn(SIGNUP_TITLE, "mt-6 text-center")}>Password saved</h1>
        <p className={cn(SIGNUP_LEAD, "mx-auto mt-4 text-center")} role="status">
          Opening your dashboard…
        </p>
      </div>
    );
  } else if (phase === "saved-no-portal") {
    body = (
      <div className="text-center">
        <h1 className={cn(SIGNUP_TITLE, "text-center")}>Password saved</h1>
        <p className={cn(SIGNUP_LEAD, "mx-auto mt-4 text-center")} role="status">
          Your new password is set. Sign in to your portal with it.
        </p>
        <Button asChild className={cn(SIGNUP_PRIMARY, "mt-8 w-full")}>
          <a href="/?signup=start">Sign in</a>
        </Button>
      </div>
    );
  } else {
    body = (
      <form onSubmit={submit} noValidate>
        <h1 className={cn(SIGNUP_TITLE, "text-center")}>Choose a new password</h1>
        <p className={cn(SIGNUP_LEAD, "mx-auto mt-4 text-center")}>
          Once it&apos;s saved, your dashboard opens.
        </p>

        <div className="mt-8 flex flex-col gap-5">
          <div>
            <Label htmlFor="reset-new-password" className={SIGNUP_LABEL}>
              New password
            </Label>
            <div className="relative mt-1">
              <Input
                id="reset-new-password"
                name="new-password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                placeholder="At least 12 characters"
                value={password}
                disabled={busy}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setError(null);
                }}
                className={cn(SIGNUP_INPUT, "pr-12")}
              />
              <PasswordToggle shown={showPassword} onToggle={() => setShowPassword((v) => !v)} />
            </div>
            <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
              {rules.map(({ rule, met }) => (
                <li key={rule.label} className={cn("flex items-center gap-1.5", met && "text-green-700")}>
                  {met ? <Check className="size-3.5" aria-hidden /> : <Circle className="size-3.5" aria-hidden />}
                  {rule.label}
                </li>
              ))}
            </ul>
          </div>

          <div>
            <Label htmlFor="reset-confirm-password" className={SIGNUP_LABEL}>
              Confirm new password
            </Label>
            <div className="relative mt-1">
              <Input
                id="reset-confirm-password"
                name="confirm-password"
                type={showConfirm ? "text" : "password"}
                autoComplete="new-password"
                placeholder="Type it again"
                value={confirm}
                disabled={busy}
                aria-invalid={showMismatch ? true : undefined}
                onBlur={() => setTouchedConfirm(true)}
                onChange={(e) => {
                  setConfirm(e.target.value);
                  setError(null);
                }}
                className={cn(SIGNUP_INPUT, "pr-12")}
              />
              <PasswordToggle
                shown={showConfirm}
                onToggle={() => setShowConfirm((v) => !v)}
                fieldLabel="confirm password"
              />
            </div>
            {showMismatch && <FieldError>The two passwords don&apos;t match.</FieldError>}
          </div>
        </div>

        {error && !showMismatch && (
          <p role="alert" className="mt-4 text-center text-sm text-destructive">
            {error}
          </p>
        )}

        <Button type="submit" disabled={busy} className={cn(SIGNUP_PRIMARY, "mt-8 w-full")}>
          {busy ? <Loader2 className="size-4 animate-spin" /> : null}
          {busy ? "Saving…" : "Save and open my dashboard"}
        </Button>
      </form>
    );
  }

  return (
    <main className="flex min-h-dvh flex-col items-center bg-[#fafafc] px-6 py-8 text-foreground">
      <a href="/" className="self-center sm:self-start">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo-light.png" alt="Drive247" className="h-8 w-auto" />
      </a>
      <div className="flex w-full flex-1 items-center justify-center py-10">
        <div className="w-full max-w-md">{body}</div>
      </div>
    </main>
  );
}
