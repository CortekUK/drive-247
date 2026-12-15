'use client';

/**
 * Sign-up's second step, only for an email this company already knows (a guest
 * booking, an invite, one staff added): a code from the inbox, because the new
 * account opens that person's existing record.
 */

import { useEffect, useId, useState } from 'react';
import type { FormEvent } from 'react';

import { useCustomerAuth } from '@nw/contexts/CustomerAuthContext';
import type { AuthFailure } from '@nw/lib/stores/customer-auth-store';
import {
  VERIFICATION_CODE_LENGTH,
  validateVerificationCode,
} from '@/app/(northwind)/northwind-site/(auth)/_components/validation';

import { AuthCodeFieldV2, AuthHeading, AuthNoticeV2, AuthSubmitV2 } from './auth-fields-v2';
import { AuthSplitShell } from './auth-split-shell';

/** Supabase sends at most one code a minute to an address. */
const RESEND_COOLDOWN_SECONDS = 60;

const LINK_CLASS =
  'inline-flex min-h-11 cursor-pointer items-center font-medium underline-offset-4 hover:underline focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-pv-primary/25 disabled:opacity-50';

export function SignupCodeV2({
  email,
  password,
  company,
  ink,
  onDone,
  onBack,
}: {
  email: string;
  password: string;
  company: string | null;
  ink?: string;
  onDone: () => void;
  onBack: () => void;
}) {
  const id = useId();
  const { confirmSignUp, sendSignUpCode } = useCustomerAuth();
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState<string | undefined>();
  const [failure, setFailure] = useState<AuthFailure | null>(null);
  const [pending, setPending] = useState(false);
  const [cooldown, setCooldown] = useState(RESEND_COOLDOWN_SECONDS);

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
    const result = await confirmSignUp(email, code, password);
    if (result.ok) {
      onDone();
      return;
    }
    setPending(false);
    setFailure(result.failure);
    setCode('');
  };

  const resend = async () => {
    setFailure(null);
    setCode('');
    setPending(true);
    const result = await sendSignUpCode(email);
    setPending(false);
    if (result.ok) setCooldown(RESEND_COOLDOWN_SECONDS);
    else setFailure(result.failure);
  };

  return (
    <AuthSplitShell>
      <AuthHeading
        title="Check your email"
        description={
          <>
            {company ?? 'This company'} already has a record for <span className="font-medium text-pv-fg">{email}</span>.
            Enter the {VERIFICATION_CODE_LENGTH}-digit code we sent there to show it is yours.
          </>
        }
      />

      <form noValidate onSubmit={submit} className="space-y-4">
        {failure ? <AuthNoticeV2 tone="danger">{failure.message}</AuthNoticeV2> : null}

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
          <AuthSubmitV2 pending={pending} pendingLabel="Checking your code…">
            Create account
          </AuthSubmitV2>
        </div>

        <div className="flex min-h-11 items-center justify-center text-center text-sm text-pv-muted-fg">
          {cooldown > 0 ? (
            <span>You can ask for another code in {cooldown}s.</span>
          ) : (
            <button type="button" disabled={pending} onClick={() => void resend()} className={LINK_CLASS} style={{ color: ink }}>
              Send another code
            </button>
          )}
        </div>
      </form>

      <p className="mt-4 text-center text-sm text-pv-muted-fg">
        Wrong address?{' '}
        <button type="button" disabled={pending} onClick={onBack} className={`${LINK_CLASS} -my-3 align-baseline`} style={{ color: ink }}>
          Go back
        </button>
      </p>
    </AuthSplitShell>
  );
}
