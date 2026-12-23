'use client';

/**
 * The email check in the customer portal (feat-024 spec 08): the window a new
 * company sees after signing up (the portal's verify-account-dialog-v2.tsx), on
 * the customer's own dashboard.
 *
 * Somebody who registered from an invite link typed their own email, so once
 * they are in, this window asks for a code we send to it. It cannot be closed.
 * The mark is `app_metadata.email_check` on their login, which only the server
 * can change, so they are asked every time until it is done. Customers staff
 * added never see it.
 *
 * A session that already proved the inbox (a code, Google, a password reset)
 * passes without being asked again.
 */

import { useCallback, useEffect, useRef, useState } from 'react';

import { confirmEmailChecked } from '@/lib/booking-server';
import { Dialog } from '@nw/components/ui/dialog';
import { useCustomerAuth } from '@nw/contexts/CustomerAuthContext';
import { supabase } from '@nw/integrations/supabase/client';
import { cn } from '@nw/lib/utils';

import { AccountWindow, CODE_LENGTH, CodeStep, RESEND_COOLDOWN_SECONDS, WINDOW_LINK, type WindowMessage } from './account-window';

/** Ask the server to clear the mark for this session, then pick up the new login details. */
async function passCheck(): Promise<boolean> {
  const { data } = await supabase.auth.getSession();
  if (!data.session || !(await confirmEmailChecked(data.session.access_token))) return false;
  const { error } = await supabase.auth.refreshSession();
  return !error;
}

export function EmailCheckDialog() {
  const { user } = useCustomerAuth();
  if (user?.app_metadata?.email_check !== true || !user.email) return null;
  return <EmailCheck key={user.id} email={user.email} />;
}

function EmailCheck({ email }: { email: string }) {
  const { sendSignUpCode, signOut } = useCustomerAuth();
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState('');
  const [message, setMessage] = useState<WindowMessage | null>(null);
  const [checking, setChecking] = useState(false);
  const [sending, setSending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const started = useRef(false);

  const send = useCallback(
    async (again: boolean) => {
      setMessage(null);
      setSending(true);
      const result = await sendSignUpCode(email);
      setSending(false);
      if (!result.ok) {
        setMessage({ tone: 'error', text: result.failure.message });
        return;
      }
      setCooldown(RESEND_COOLDOWN_SECONDS);
      if (again) {
        setCode('');
        setMessage({ tone: 'info', text: `A new code is on its way to ${email}.` });
      }
    },
    [email, sendSignUpCode],
  );

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void (async () => {
      if (await passCheck()) return;
      setOpen(true);
      await send(false);
    })();
  }, [send]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(() => setCooldown(cooldown - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  const verify = async (value: string) => {
    if (checking || value.length !== CODE_LENGTH) return;
    setMessage(null);
    setChecking(true);
    const { error } = await supabase.auth.verifyOtp({ type: 'email', email, token: value });
    // On success the mark is cleared, and the window goes by itself.
    if (!error && (await passCheck())) return;
    setChecking(false);
    setCode('');
    setMessage({
      tone: 'error',
      text: error
        ? 'That code is not right, or it has expired. Check it, or send a new one.'
        : 'We could not confirm your email just now. Please reload the page.',
    });
  };

  return (
    <Dialog open={open}>
      <AccountWindow closable={false} data-testid="customer-email-check">
        <CodeStep
          id="email-check-code"
          email={email}
          code={code}
          onCode={setCode}
          onSubmit={(value) => void verify(value)}
          submitLabel="Verify"
          checking={checking}
          sending={sending}
          cooldown={cooldown}
          onResend={() => void send(true)}
          message={message}
          aside={
            <button type="button" className={cn(WINDOW_LINK, 'text-pv-muted-fg hover:text-pv-fg')} onClick={() => void signOut()}>
              Sign out
            </button>
          }
        />
      </AccountWindow>
    </Dialog>
  );
}
