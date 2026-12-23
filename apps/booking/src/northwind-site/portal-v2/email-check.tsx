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
import { Loader2, Mail } from 'lucide-react-nw';

import { PV_BUTTON_SM } from '@/app/(northwind-v2)/northwind-site-v2/portal-v2/settings/_components/pv-kit';
import { CodeInput } from '@/app/(northwind-v2)/northwind-site-v2/portal-v2/settings/_components/account-flows';
import { confirmEmailChecked } from '@/lib/booking-server';
import { Dialog } from '@nw/components/ui/dialog';
import { useCustomerAuth } from '@nw/contexts/CustomerAuthContext';
import { supabase } from '@nw/integrations/supabase/client';
import { cn } from '@nw/lib/utils';

import { PvDialogContent, PvDialogHeader } from './dialog';

const CODE_LENGTH = 6;
/** Supabase sends at most one code a minute to an address. */
const RESEND_COOLDOWN_SECONDS = 60;

const LINK =
  'min-h-11 cursor-pointer font-medium underline-offset-2 outline-none hover:underline focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-pv-primary/30 disabled:cursor-default disabled:text-pv-muted-fg disabled:no-underline';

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
  const [message, setMessage] = useState<{ tone: 'error' | 'info'; text: string } | null>(null);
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
        ? 'That code is not right, or it has expired. Check it, or resend the code.'
        : 'We could not confirm your email just now. Please reload the page.',
    });
  };

  const stay = (event: Event) => event.preventDefault();

  return (
    <Dialog open={open}>
      <PvDialogContent
        onEscapeKeyDown={stay}
        onPointerDownOutside={stay}
        onInteractOutside={stay}
        data-testid="customer-email-check"
      >
        <PvDialogHeader
          title="Check your email"
          description={
            <>
              <Mail aria-hidden className="mr-1 inline size-3.5 align-middle" />
              We sent a {CODE_LENGTH}-digit code to{' '}
              <span className="font-medium text-pv-fg [overflow-wrap:anywhere]">{email}</span>. Enter it to keep using your
              account.
            </>
          }
        />

        <div className="space-y-4">
          <CodeInput
            id="email-check-code"
            className="mx-auto"
            value={code}
            onChange={setCode}
            onComplete={(value) => void verify(value)}
            disabled={checking}
            autoFocus
          />

          {message ? (
            <p
              role={message.tone === 'error' ? 'alert' : 'status'}
              className={cn('text-[13px]', message.tone === 'error' ? 'text-pv-danger' : 'text-pv-muted-fg')}
            >
              {message.text}
            </p>
          ) : null}

          <button
            type="button"
            className={cn(PV_BUTTON_SM, 'h-11 w-full')}
            onClick={() => void verify(code)}
            disabled={checking || code.length !== CODE_LENGTH}
          >
            {checking ? <Loader2 aria-hidden className="animate-spin" /> : null}
            {checking ? 'Checking…' : 'Verify'}
          </button>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
            <button
              type="button"
              className={cn(LINK, 'text-pv-fg')}
              onClick={() => void send(true)}
              disabled={checking || sending || cooldown > 0}
            >
              {sending ? 'Sending…' : cooldown > 0 ? `Resend code in ${cooldown}s` : 'Resend code'}
            </button>
            <button type="button" className={cn(LINK, 'text-pv-muted-fg hover:text-pv-fg')} onClick={() => void signOut()}>
              Sign out
            </button>
          </div>
        </div>
      </PvDialogContent>
    </Dialog>
  );
}
