"use client";

import { useEffect, useState } from "react";
import type { FormEvent } from "react";

import { Button } from "@nw/components/ui/button";
import { useCustomerAuth } from "@nw/contexts/CustomerAuthContext";
import type { AuthFailure } from "@nw/lib/stores/customer-auth-store";

import { AuthCard } from "./auth-card";
import {
  AuthCodeField,
  FormNotice,
  SubmitButton,
  useFieldIds,
} from "./auth-fields";
import { VERIFICATION_CODE_LENGTH, validateVerificationCode } from "./validation";

/**
 * Sign-up's second step, only for an email this company already knows (a guest
 * booking, an invite, one staff added): a code from the inbox, because the new
 * account opens that person's existing record.
 */

/** Supabase sends at most one code a minute to an address. */
const RESEND_COOLDOWN_SECONDS = 60;
const FIELDS = ["code"] as const;

export function SignupCodeForm({
  email,
  password,
  company,
  onDone,
  onBack,
}: {
  email: string;
  password: string;
  company: string | null;
  onDone: () => void;
  onBack: () => void;
}) {
  const ids = useFieldIds(FIELDS);
  const { confirmSignUp, sendSignUpCode } = useCustomerAuth();
  const [code, setCode] = useState("");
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
    setCode("");
  };

  const resend = async () => {
    setFailure(null);
    setCode("");
    setPending(true);
    const result = await sendSignUpCode(email);
    setPending(false);
    if (result.ok) setCooldown(RESEND_COOLDOWN_SECONDS);
    else setFailure(result.failure);
  };

  return (
    <AuthCard
      title="Check your email"
      description={
        <>
          {company ?? "This company"} already has a record for{" "}
          <span className="font-medium text-brand-text">{email}</span>. Enter
          the {VERIFICATION_CODE_LENGTH}-digit code we sent there to show it is
          yours.
        </>
      }
      footer={
        <>
          Wrong address?{" "}
          <button
            type="button"
            disabled={pending}
            onClick={onBack}
            className="-my-3 inline-flex min-h-11 items-center align-baseline font-medium text-brand-forest underline underline-offset-4 transition-colors hover:text-brand-forest-deep focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-brand-forest/25 disabled:opacity-50"
          >
            Go back
          </button>
        </>
      }
    >
      <form noValidate onSubmit={submit} className="space-y-4">
        {failure ? <FormNotice tone="danger">{failure.message}</FormNotice> : null}

        <AuthCodeField
          id={ids.code}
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

        <SubmitButton pending={pending} pendingLabel="Checking your code…">
          Create account
        </SubmitButton>

        <div className="text-center text-xs text-brand-text-subtle">
          {cooldown > 0 ? (
            <span>You can ask for another code in {cooldown}s.</span>
          ) : (
            <Button
              type="button"
              variant="brand-ghost"
              size="sm"
              disabled={pending}
              onClick={() => void resend()}
              className="h-11 text-xs"
            >
              Send another code
            </Button>
          )}
        </div>
      </form>
    </AuthCard>
  );
}
