"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react-nw";

import { supabase } from "@nw/integrations/supabase/client";
import { useCustomerAuthStore } from "@nw/lib/stores/customer-auth-store";
import { cn } from "@nw/lib/utils";

import { FLOW_INPUT } from "../book/steps/flow-fields";
import { QUIET_LINK } from "../book/steps/step-shell";

const RESEND_AFTER = 60;

/**
 * The six digits: checked on the sixth, then the signed-in person is joined to
 * their customer record.
 */
export function CodeEntry({ email, onResend, onSignedIn }: {
  email: string;
  /** Sends another code. Resolves to a message when it could not. */
  onResend: () => Promise<string | null>;
  onSignedIn: () => void;
}) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [wait, setWait] = useState(RESEND_AFTER);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setWait(RESEND_AFTER);
    setCode("");
    setError(null);
    input.current?.focus();
  }, [email]);
  useEffect(() => {
    if (wait <= 0) return;
    const timer = window.setTimeout(() => setWait((s) => s - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [wait]);

  const refuse = (message: string) => {
    setError(message);
    setCode("");
    setBusy(false);
    // After the field is usable again.
    window.setTimeout(() => input.current?.focus(), 0);
  };

  const check = async (digits: string) => {
    setBusy(true);
    setError(null);
    const { error: wrong } = await supabase.auth.verifyOtp({ type: "email", email, token: digits });
    if (wrong) {
      const ours = wrong.status === undefined || wrong.status === 0 || wrong.status >= 500;
      refuse(ours ? "We could not check the code just now. Try again." : "That code didn't work. Check it, or send a new one.");
      return;
    }
    // The same join Google and Apple sign-in use: the email is proved, so the
    // customer with that email on this site is theirs.
    const joined = await useCustomerAuthStore.getState().completeGoogleSignIn();
    if (!joined.ok) {
      refuse(joined.failure.message);
      return;
    }
    onSignedIn();
  };

  return (
    <div>
      <div className="relative">
        <input
          ref={input}
          value={code}
          disabled={busy}
          inputMode="numeric"
          autoComplete="one-time-code"
          aria-label="Six digit code"
          aria-invalid={error !== null}
          placeholder="000000"
          onChange={(event) => {
            const digits = event.target.value.replace(/\D/g, "").slice(0, 6);
            setCode(digits);
            if (digits.length === 6 && !busy) void check(digits);
          }}
          className={cn(FLOW_INPUT, "h-16 w-full text-center text-[30px] font-semibold tabular-nums tracking-[0.35em] outline-none sm:text-[34px] md:text-[34px]")}
        />
        {busy ? <Loader2 aria-label="Checking" className="absolute right-0 top-5 size-5 animate-spin text-pv-primary motion-reduce:animate-none" /> : null}
      </div>
      {error ? <p role="alert" className="mt-2 text-center text-[13.5px] text-pv-danger">{error}</p> : null}
      <p className="mt-4 text-center text-[13px] text-pv-muted-fg">
        Can&apos;t find it? Check your spam folder.{" "}
        <button
          type="button"
          disabled={wait > 0 || busy}
          onClick={() => {
            setWait(RESEND_AFTER);
            void onResend().then(setError);
          }}
          className={cn(QUIET_LINK, "text-[13px] font-medium text-pv-primary disabled:cursor-default disabled:text-pv-muted-fg")}
        >
          {wait > 0 ? `Resend in ${wait}s` : "Resend code"}
        </button>
      </p>
    </div>
  );
}
