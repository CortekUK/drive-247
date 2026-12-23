'use client';

/**
 * "Change password", in a window over whatever page the customer is on: the
 * operator's change-password-dialog-v2.tsx, step for step (Hamza, 23 Dec 2026:
 * the line at the top must open the window, not send them to Settings).
 *
 *   1. The new password, the same again, and the rules ticking off.
 *   2. The six-digit code to the account's own address (`signInWithOtp`,
 *      `shouldCreateUser: false`), checked with `verifyOtp({ type: 'email' })`,
 *      and only then `updateUser({ password })`.
 *
 * Opened by the line at the top (password-banner.tsx) and by Settings → Account.
 */

import { useEffect, useRef, useState } from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { ArrowLeft, Check, Eye, EyeOff, Loader2 } from 'lucide-react-nw';
import { toast } from 'sonner-nw';

import {
  codeRedirect,
  PASSWORD_RULES,
} from '@/app/(northwind-v2)/northwind-site-v2/portal-v2/settings/_components/account-flows';
import { PV_INPUT } from '@/app/(northwind-v2)/northwind-site-v2/portal-v2/settings/_components/pv-kit';
import { V2_BUTTON_DEFAULT, V2_BUTTON_OUTLINE } from '@portal-v2-shared/button-styles';
import { Dialog } from '@nw/components/ui/dialog';
import { Input } from '@nw/components/ui/input';
import { useCustomerAuth } from '@nw/contexts/CustomerAuthContext';
import { useTenant } from '@nw/contexts/TenantContext';
import { supabase } from '@nw/integrations/supabase/client';
import { cn } from '@nw/lib/utils';

import {
  AccountWindow,
  CodeStep,
  RESEND_COOLDOWN_SECONDS,
  WINDOW_LINK,
  WINDOW_TEXT,
  WINDOW_TITLE,
  type WindowMessage,
} from './account-window';

interface Props {
  open: boolean;
  /** False when they have none yet (made with Google, or booked by code). */
  hasPassword: boolean;
  onClose: () => void;
  /** Runs once the password is saved, before the window closes. It may throw. */
  onSaved?: () => Promise<void>;
}

export function ChangePasswordDialog({ open, onClose, ...rest }: Props) {
  const [busy, setBusy] = useState(false);
  // Kept while the window is closed, so opening it again does not ask for
  // another code inside the minute: the one already sent still works.
  const [sentTo, setSentTo] = useState('');
  const [cooldown, setCooldown] = useState(0);
  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(() => setCooldown((value) => value - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  return (
    <Dialog open={open} onOpenChange={(next) => !next && !busy && onClose()}>
      <AccountWindow data-testid="customer-change-password">
        {/* Everything typed lives in here, so it is gone when the window closes. */}
        <Steps {...rest} {...{ onClose, busy, setBusy, sentTo, setSentTo, cooldown, setCooldown }} />
      </AccountWindow>
    </Dialog>
  );
}

const messageOf = (cause: unknown, fallback: string) =>
  cause instanceof Error && cause.message ? cause.message : fallback;

function Steps({
  hasPassword,
  onClose,
  onSaved,
  busy,
  setBusy,
  sentTo,
  setSentTo,
  cooldown,
  setCooldown,
}: Omit<Props, 'open'> & {
  busy: boolean;
  setBusy: (busy: boolean) => void;
  sentTo: string;
  setSentTo: (email: string) => void;
  cooldown: number;
  setCooldown: (seconds: number) => void;
}) {
  const { user } = useCustomerAuth();
  const { tenant } = useTenant();
  const address = user?.email ?? '';

  const [stage, setStage] = useState<'password' | 'code'>('password');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [message, setMessage] = useState<WindowMessage | null>(null);
  const [sending, setSending] = useState(false);
  /** The code was right, in this window: a refused password needs no second code. */
  const [proved, setProved] = useState(false);
  /** The password already saved here, when only what follows it failed. */
  const saved = useRef<string | null>(null);

  const rulesMet = PASSWORD_RULES.every((rule) => rule.test(password));
  const matches = confirm.length > 0 && confirm === password;
  const mismatch = confirm.length > 0 && confirm !== password && !password.startsWith(confirm);

  const sendCode = async (): Promise<string | null> => {
    try {
      const { error: sendError } = await supabase.auth.signInWithOtp({
        email: address,
        options: { shouldCreateUser: false, emailRedirectTo: codeRedirect(tenant?.slug) },
      });
      if (sendError) throw sendError;
      setSentTo(address);
      setCooldown(RESEND_COOLDOWN_SECONDS);
      return null;
    } catch (cause) {
      return messageOf(cause, 'We could not send the code. Please try again.');
    }
  };

  /** Saves it. Only ever called once the code has been checked. */
  const save = async (): Promise<string | null> => {
    try {
      if (saved.current !== password) {
        const { error: updateError } = await supabase.auth.updateUser({ password, data: { temporary_password: false } });
        if (updateError) {
          return updateError.code === 'same_password'
            ? 'That is already your password. Choose a different one.'
            : updateError.message;
        }
        saved.current = password;
      }
      await onSaved?.();
      toast.success(hasPassword ? 'Password updated' : 'Password set', {
        description: 'Use it the next time you sign in.',
      });
      onClose();
      return null;
    } catch (cause) {
      return messageOf(cause, 'We could not update your password. Please try again.');
    }
  };

  const submitPassword = async () => {
    if (!rulesMet || !matches || busy) return;
    setBusy(true);
    setError(null);
    // Back and forward again within the minute: the code already sent still works.
    const waiting = !proved && sentTo === address && cooldown > 0;
    const problem = proved ? await save() : waiting ? null : await sendCode();
    setBusy(false);
    if (problem) return setError(problem);
    if (proved) return;
    setCode('');
    setMessage(null);
    setStage('code');
  };

  const checkCode = async (value: string) => {
    if (value.length !== 6 || busy) return;
    setBusy(true);
    setMessage(null);
    const { error: codeError } = await supabase.auth
      .verifyOtp({ type: 'email', email: sentTo, token: value })
      .catch((cause: unknown) => ({ error: cause }));
    if (codeError) {
      setBusy(false);
      setCode('');
      setMessage({ tone: 'error', text: "That code didn't work. Check it, or send a new one." });
      return;
    }
    setProved(true);
    setCooldown(0); // a code works once
    const problem = await save();
    setBusy(false);
    if (problem) {
      setError(problem);
      setStage('password');
    }
  };

  const resend = async () => {
    if (busy || cooldown > 0) return;
    setSending(true);
    setMessage(null);
    const problem = await sendCode();
    setSending(false);
    setCode('');
    setMessage(problem ? { tone: 'error', text: problem } : { tone: 'info', text: 'A new code is on its way.' });
  };

  if (stage === 'code') {
    return (
      <CodeStep
        id="change-password-code"
        email={sentTo}
        code={code}
        onCode={setCode}
        onSubmit={(value) => void checkCode(value)}
        submitLabel={hasPassword ? 'Update password' : 'Set password'}
        checking={busy}
        sending={sending}
        cooldown={cooldown}
        onResend={() => void resend()}
        message={message}
        aside={
          <button
            type="button"
            className={cn(WINDOW_LINK, 'text-pv-muted-fg hover:text-pv-fg')}
            onClick={() => setStage('password')}
            disabled={busy}
          >
            <ArrowLeft aria-hidden className="size-3.5" />
            Back
          </button>
        }
      />
    );
  }

  return (
    <>
      <div className="flex flex-col gap-1.5">
        <DialogPrimitive.Title className={WINDOW_TITLE}>{hasPassword ? 'Change password' : 'Set a password'}</DialogPrimitive.Title>
        <DialogPrimitive.Description className={WINDOW_TEXT}>You&apos;ll use it the next time you sign in.</DialogPrimitive.Description>
      </div>
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          void submitPassword();
        }}
      >
        <PasswordField id="new-password" label="New password" value={password} onChange={setPassword} placeholder="Type a password" autoFocus />
        <div className="space-y-1.5">
          <PasswordField id="confirm-password" label="Confirm password" value={confirm} onChange={setConfirm} placeholder="Type it again" invalid={mismatch} />
          <div aria-live="polite">
            {mismatch ? <p className="text-[12.5px] text-pv-danger">The two passwords are different.</p> : null}
          </div>
        </div>

        <ul className="grid gap-x-3 gap-y-1.5 sm:grid-cols-2">
          {PASSWORD_RULES.map((rule) => {
            const ok = rule.test(password);
            return (
              <li key={rule.label} className={cn('flex items-center gap-2 text-[12.5px]', ok ? 'text-pv-fg' : 'text-pv-muted-fg')}>
                <span
                  aria-hidden
                  className={cn(
                    'flex size-4 shrink-0 items-center justify-center rounded-full transition-colors duration-200 motion-reduce:transition-none',
                    ok ? 'bg-pv-success text-white' : 'border border-pv-border',
                  )}
                >
                  {ok ? <Check className="size-2.5" strokeWidth={3.5} /> : null}
                </span>
                {rule.label}
                <span className="sr-only">{ok ? '(met)' : '(not met yet)'}</span>
              </li>
            );
          })}
        </ul>

        {error ? (
          <p role="alert" className="text-[13px] text-pv-danger">
            {error}
          </p>
        ) : null}

        <div className="account-window-buttons flex justify-end gap-2 pt-1">
          <button type="button" className={cn(V2_BUTTON_OUTLINE, 'h-11 sm:h-10')} onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="submit" className={cn(V2_BUTTON_DEFAULT, 'h-11 sm:h-10')} disabled={!rulesMet || !matches || busy}>
            {busy ? <Loader2 aria-hidden className="animate-spin" /> : null}
            {proved ? (busy ? 'Saving…' : 'Save password') : busy ? 'Sending code…' : 'Continue'}
          </button>
        </div>
      </form>
    </>
  );
}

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
      <label htmlFor={id} className="block text-sm font-medium leading-none text-pv-fg">
        {label}
      </label>
      <div className="relative">
        <Input
          id={id}
          type={shown ? 'text' : 'password'}
          autoComplete="new-password"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
          autoFocus={autoFocus}
          aria-invalid={invalid || undefined}
          className={cn(PV_INPUT, 'pr-12')}
        />
        <button
          type="button"
          onClick={() => setShown((current) => !current)}
          aria-label={shown ? 'Hide password' : 'Show password'}
          aria-pressed={shown}
          className="absolute top-1/2 right-2 flex size-8 -translate-y-1/2 items-center justify-center rounded-full text-pv-muted-fg transition-colors hover:bg-pv-primary/10 hover:text-pv-fg focus-visible:ring-3 focus-visible:ring-pv-primary/25 focus-visible:outline-none"
        >
          {shown ? <EyeOff aria-hidden className="size-4" /> : <Eye aria-hidden className="size-4" />}
        </button>
      </div>
    </div>
  );
}
