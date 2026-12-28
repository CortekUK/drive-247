"use client";

import { useState } from "react";
import { Check, Eye, EyeOff, Loader2 } from "lucide-react";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui-v2/button";
import { Input } from "@/components/ui-v2/input";
import { Label } from "@/components/ui-v2/label";

/**
 * The portal's one password form: the password, the same again under it, the
 * rules ticking off as they are met, and the buttons (Ghulam, 21 and 22 Dec
 * 2026: "password, then confirm password, then the rules below").
 *
 * Two windows draw it, so they cannot look different: "Choose a password"
 * after signup (onboarding/verify-account-dialog-v2.tsx) and "Change password"
 * from the profile (change-password-dialog-v2.tsx). The window owns the title
 * and what saving means; `onSubmit` resolves to an error message, or null when
 * it worked.
 */

export const PASSWORD_RULES: ReadonlyArray<{ label: string; test: (password: string) => boolean }> = [
  { label: "12 characters or more", test: (p) => p.length >= 12 },
  { label: "An uppercase letter", test: (p) => /[A-Z]/.test(p) },
  { label: "A lowercase letter", test: (p) => /[a-z]/.test(p) },
  { label: "A number", test: (p) => /\d/.test(p) },
];

function PasswordField({
  id,
  label,
  value,
  onChange,
  placeholder,
  autoFocus,
  invalid,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  autoFocus?: boolean;
  invalid?: boolean;
}) {
  const [shown, setShown] = useState(false);
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">
        <Input
          id={id}
          type={shown ? "text" : "password"}
          autoComplete="new-password"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          autoFocus={autoFocus}
          aria-invalid={invalid || undefined}
          className="h-11 pr-10"
        />
        <button
          type="button"
          onClick={() => setShown((v) => !v)}
          aria-label={shown ? "Hide password" : "Show password"}
          aria-pressed={shown}
          className="absolute right-1.5 top-1/2 flex size-7 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-primary/10 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
        >
          {shown ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
        </button>
      </div>
    </div>
  );
}

/** The rules, each ticking off as the password meets it. */
function RuleList({ password }: { password: string }) {
  return (
    <ul className="grid grid-cols-[auto_auto] gap-x-3 gap-y-1.5 max-[374px]:grid-cols-1 sm:grid-cols-2">
      {PASSWORD_RULES.map((rule) => {
        const ok = rule.test(password);
        return (
          <li key={rule.label} className={cn("flex items-center gap-2 whitespace-nowrap text-[12.5px]", ok ? "text-foreground" : "text-muted-foreground")}>
            <span
              aria-hidden
              className={cn(
                "flex size-4 shrink-0 items-center justify-center rounded-full transition-colors duration-200 motion-reduce:transition-none",
                ok ? "bg-emerald-500 text-white" : "border border-border",
              )}
            >
              {ok && <Check className="size-2.5" strokeWidth={3.5} />}
            </span>
            {rule.label}
            <span className="sr-only">{ok ? "(met)" : "(not met yet)"}</span>
          </li>
        );
      })}
    </ul>
  );
}

export function PasswordChangePanelV2({
  label = "Password",
  submitLabel = "Save password",
  busyLabel = "Saving…",
  cancelLabel = "Not now",
  required,
  startWith = "",
  startError = null,
  onSubmit,
  onCancel,
}: {
  label?: string;
  submitLabel?: string;
  busyLabel?: string;
  cancelLabel?: string;
  /** It cannot be left for later: no cancel button. */
  required?: boolean;
  /** A password already typed here, when the person comes back to this step. */
  startWith?: string;
  /** Why they were brought back to this step. */
  startError?: string | null;
  onSubmit: (password: string) => Promise<string | null>;
  onCancel: () => void;
}) {
  const [password, setPassword] = useState(startWith);
  const [confirm, setConfirm] = useState(startWith);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(startError);

  const rulesMet = PASSWORD_RULES.every((rule) => rule.test(password));
  const matches = confirm.length > 0 && confirm === password;
  const mismatch = confirm.length > 0 && confirm !== password && !password.startsWith(confirm);

  const submit = async () => {
    if (!rulesMet || !matches || busy) return;
    setBusy(true);
    setError(null);
    const problem = await onSubmit(password);
    setBusy(false);
    if (problem) setError(problem);
  };

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <PasswordField id="new-password" label={label} value={password} onChange={setPassword} placeholder="Type a password" autoFocus />
      <div className="space-y-1.5">
        <PasswordField id="confirm-password" label="Confirm password" value={confirm} onChange={setConfirm} placeholder="Type it again" invalid={mismatch} />
        <p className="text-[12.5px] text-destructive empty:hidden" aria-live="polite">
          {mismatch ? "The two passwords are different." : ""}
        </p>
      </div>
      <RuleList password={password} />
      {error && (
        <p role="alert" className="text-[13px] text-destructive">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2 pt-1 max-sm:flex-col-reverse">
        {!required && (
          <Button type="button" variant="outline" className="min-h-11 sm:min-h-10" onClick={onCancel} disabled={busy}>
            {cancelLabel}
          </Button>
        )}
        <Button type="submit" className="min-h-11 sm:min-h-10" disabled={!rulesMet || !matches || busy}>
          {busy && <Loader2 className="animate-spin" aria-hidden />}
          {busy ? busyLabel : submitLabel}
        </Button>
      </div>
    </form>
  );
}
