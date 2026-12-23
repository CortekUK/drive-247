'use client';

/**
 * The email check in front of the customer portal (feat-024 spec 08).
 *
 * Somebody who registered from an invite link typed their own email, so the
 * first time in they enter a code we send to it. The mark is `app_metadata.
 * email_check` on their login, which only the server can change, so they are
 * asked every time until it is done. Customers staff added never see this.
 *
 * A session that already proved the inbox (a code, Google, a password reset)
 * passes without being asked again.
 */

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import type { FormEvent } from 'react';

import { confirmEmailChecked } from '@/lib/booking-server';
import { PortalBoot } from '@nw/components/portal/portal-boot';
import { useCustomerAuth } from '@nw/contexts/CustomerAuthContext';
import { useTenant } from '@nw/contexts/TenantContext';
import { supabase } from '@nw/integrations/supabase/client';
import { AuthCodeFieldV2, AuthHeading, AuthNoticeV2, AuthSubmitV2 } from '@nw/auth-v2/auth-fields-v2';
import { AuthSplitShell, authLinkInk } from '@nw/auth-v2/auth-split-shell';
import {
  VERIFICATION_CODE_LENGTH,
  validateVerificationCode,
} from '@/app/(northwind)/northwind-site/(auth)/_components/validation';

/** Supabase sends at most one code a minute to an address. */
const RESEND_COOLDOWN_SECONDS = 60;

const LINK_CLASS =
  'inline-flex min-h-11 cursor-pointer items-center font-medium underline-offset-4 hover:underline focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-pv-primary/25 disabled:opacity-50';

/** Ask the server to clear the mark for this session, then pick up the new login details. */
async function passCheck(): Promise<boolean> {
  const { data } = await supabase.auth.getSession();
  if (!data.session || !(await confirmEmailChecked(data.session.access_token))) return false;
  const { error } = await supabase.auth.refreshSession();
  return !error;
}

export function EmailCheckGate({ fontClass, children }: { fontClass: string; children: React.ReactNode }) {
  const { user } = useCustomerAuth();
  if (user?.app_metadata?.email_check !== true || !user.email) return <>{children}</>;
  return (
    <div className={fontClass}>
      <EmailCheck key={user.id} email={user.email} />
    </div>
  );
}

function EmailCheck({ email }: { email: string }) {
  const id = useId();
  const { tenant } = useTenant();
  const { sendSignUpCode, signOut } = useCustomerAuth();
  const [asking, setAsking] = useState(false);
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState<string | undefined>();
  const [failure, setFailure] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const started = useRef(false);

  const send = useCallback(async () => {
    setFailure(null);
    setCode('');
    setPending(true);
    const result = await sendSignUpCode(email);
    setPending(false);
    if (result.ok) setCooldown(RESEND_COOLDOWN_SECONDS);
    else setFailure(result.failure.message);
  }, [email, sendSignUpCode]);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void (async () => {
      if (await passCheck()) return;
      setAsking(true);
      await send();
    })();
  }, [send]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(() => setCooldown(cooldown - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending) return;
    const problem = validateVerificationCode(code);
    setCodeError(problem);
    if (problem) return;

    setFailure(null);
    setPending(true);
    const { error } = await supabase.auth.verifyOtp({ type: 'email', email, token: code.trim() });
    // On success the mark is cleared and the gate opens by itself.
    if (!error && (await passCheck())) return;
    setPending(false);
    setCode('');
    setFailure(
      error
        ? 'That code is not right, or it has expired. Check it, or send another.'
        : 'We could not confirm your email just now. Please reload the page.',
    );
  };

  if (!asking) return <PortalBoot />;

  const ink = authLinkInk(tenant);
  return (
    <AuthSplitShell redirectSignedIn={false}>
      <AuthHeading
        title="Confirm your email"
        description={
          <>
            Enter the {VERIFICATION_CODE_LENGTH}-digit code we sent to{' '}
            <span className="font-medium text-pv-fg [overflow-wrap:anywhere]">{email}</span>. You only do this once.
          </>
        }
      />

      <form noValidate onSubmit={submit} className="space-y-4">
        {failure ? <AuthNoticeV2 tone="danger">{failure}</AuthNoticeV2> : null}

        <AuthCodeFieldV2
          id={id}
          label="Verification code"
          length={VERIFICATION_CODE_LENGTH}
          hint="The code expires 1 hour after it is sent."
          value={code}
          disabled={pending}
          error={codeError}
          onChange={(value) => {
            setCode(value);
            setCodeError(undefined);
          }}
        />

        <div className="pt-2">
          <AuthSubmitV2 pending={pending} pendingLabel="One moment…">
            Confirm and continue
          </AuthSubmitV2>
        </div>

        <div className="flex min-h-11 items-center justify-center text-center text-sm text-pv-muted-fg">
          {cooldown > 0 ? (
            <span>You can ask for another code in {cooldown}s.</span>
          ) : (
            <button type="button" disabled={pending} onClick={() => void send()} className={LINK_CLASS} style={{ color: ink }}>
              Send another code
            </button>
          )}
        </div>
      </form>

      <p className="mt-4 text-center text-sm text-pv-muted-fg">
        Not you?{' '}
        <button type="button" onClick={() => void signOut()} className={`${LINK_CLASS} -my-3 align-baseline`} style={{ color: ink }}>
          Sign out
        </button>
      </p>
    </AuthSplitShell>
  );
}
