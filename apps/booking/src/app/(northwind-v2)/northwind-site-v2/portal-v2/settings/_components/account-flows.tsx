'use client';

/**
 * The customer's sign-in details. The password is changed in its own window
 * (portal-v2/change-password-dialog.tsx); its rules are here.
 *
 *   EMAIL. `updateUser({ email }, { emailRedirectTo })` sends a code to the
 *   NEW address; nothing changes until `verifyOtp({ type: 'email_change' })`
 *   checks it. Then the customer row's copy of the address follows, for this
 *   customer and this tenant only.
 *
 * `?otp=1` on the redirect asks the auth email hook (custom-auth-email) for a
 * six-digit code instead of a link.
 */

import { useCallback, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react-nw';

import { Input } from '@nw/components/ui/input';
import { useCustomerAuth } from '@nw/contexts/CustomerAuthContext';
import { useTenant } from '@nw/contexts/TenantContext';
import { useCustomer } from '@nw/hooks/use-customer';
import { supabase } from '@nw/integrations/supabase/client';
import { cn } from '@nw/lib/utils';
import { CodeInput } from '@nw/portal-v2/account-window';

import { PV_BUTTON_OUTLINE_SM, PV_BUTTON_SM, PV_INPUT } from './pv-kit';
import { RowHint } from './settings-ui';
import { otpRedirectOrigin } from '@nw/lib/otp-redirect';

/** `?otp=1` asks custom-auth-email for a code instead of a link. See `otpRedirectOrigin`. */
export const codeRedirect = (slug: string | null | undefined) => `${otpRedirectOrigin(slug)}/?otp=1`;

/** The one password rule (customer-rules validPassword), one line per part of the checklist. */
export const PASSWORD_RULES: ReadonlyArray<{ label: string; test: (password: string) => boolean }> = [
  { label: '12 characters or more', test: (p) => p.length >= 12 },
  { label: 'An uppercase letter', test: (p) => /[A-Z]/.test(p) },
  { label: 'A number', test: (p) => /\d/.test(p) },
];

const message = (cause: unknown, fallback: string) => (cause instanceof Error && cause.message ? cause.message : fallback);

const LABEL = 'text-[13px] font-medium text-pv-fg';
const PANEL = 'rounded-2xl border border-pv-border bg-pv-card p-5';

/* ──────────────────────────────── email ────────────────────────────────── */

export function EmailChangeForm({ onCancel, onDone }: { onCancel: () => void; onDone: (email: string) => void }) {
  const { tenant } = useTenant();
  const { customerId, refresh } = useCustomer();
  const { user } = useAccountUser();
  const current = user?.email ?? '';
  const [email, setEmail] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const send = async () => {
    const next = email.trim();
    if (!next || next.toLowerCase() === current.toLowerCase()) return setError('Enter a different email address.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(next)) return setError("That doesn't look like an email address.");
    setError(null);
    setBusy(true);
    try {
      const { error: sendError } = await supabase.auth.updateUser({ email: next }, { emailRedirectTo: codeRedirect(tenant?.slug) });
      if (sendError) throw sendError;
      setCode('');
      setSentTo(next);
    } catch (cause) {
      setError(message(cause, 'We could not change your email. Please try again.'));
    } finally {
      setBusy(false);
    }
  };

  const verify = async (token = code) => {
    if (!sentTo || token.trim().length < 6 || busy) return;
    setError(null);
    setBusy(true);
    try {
      const { error: codeError } = await supabase.auth.verifyOtp({ type: 'email_change', email: sentTo, token: token.trim() });
      if (codeError) throw new Error(`That code didn't work. ${codeError.message}`);
      const { data } = await supabase.auth.getUser();
      const confirmed = data?.user?.email ?? sentTo;
      // The customer row keeps a copy of the address; bring it along, for this
      // customer on this site only. A failure here does not undo the change.
      if (customerId && tenant?.id) {
        await supabase.from('customers').update({ email: confirmed }).eq('id', customerId).eq('tenant_id', tenant.id);
        await refresh();
      }
      onDone(confirmed);
    } catch (cause) {
      setError(message(cause, 'We could not confirm your email. Please try again.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={cn(PANEL, 'space-y-3')}>
      {sentTo ? (
        <div className="space-y-2">
          <label htmlFor="email-code" className={LABEL}>
            Code sent to {sentTo}
          </label>
          <CodeInput id="email-code" value={code} onChange={setCode} onComplete={(value) => void verify(value)} disabled={busy} autoFocus />
          <p className="text-[12px] text-pv-muted-fg">
            Until you enter it, you sign in with {current}.
          </p>
        </div>
      ) : (
        <div className="space-y-1.5">
          <label htmlFor="new-email" className={LABEL}>
            New email address
          </label>
          <Input
            id="new-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@example.com"
            className={PV_INPUT}
          />
          <p className="text-[12px] text-pv-muted-fg">We send a six-digit code to the new address. Your email only changes once you enter it.</p>
        </div>
      )}
      {error ? <RowHint tone="danger">{error}</RowHint> : null}
      <div className="flex justify-end gap-2">
        <button type="button" className={PV_BUTTON_OUTLINE_SM} onClick={onCancel} disabled={busy}>
          Cancel
        </button>
        <button
          type="button"
          className={PV_BUTTON_SM}
          onClick={() => void (sentTo ? verify() : send())}
          disabled={busy || (sentTo ? code.trim().length < 6 : !email.trim())}
        >
          {busy ? <Loader2 aria-hidden className="animate-spin" /> : null}
          {busy ? (sentTo ? 'Checking…' : 'Sending…') : sentTo ? 'Confirm email' : 'Send code'}
        </button>
      </div>
    </div>
  );
}

/* ─────────────────────────────── the user ──────────────────────────────── */

/** The signed-in auth user. */
export function useAccountUser() {
  const { user } = useCustomerAuth();
  return { user };
}

/** The account's sign-in identities (email, google), re-read on demand. */
export function useIdentities() {
  const [identities, setIdentities] = useState<{ id: string; provider: string; email: string | null; raw: unknown }[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    const { data, error: readError } = await supabase.auth.getUserIdentities();
    if (readError) {
      setError(readError.message);
      setIdentities([]);
      return;
    }
    setError(null);
    setIdentities(
      (data?.identities ?? []).map((identity) => ({
        id: identity.identity_id,
        provider: identity.provider,
        email: (identity.identity_data?.email as string | undefined) ?? null,
        raw: identity,
      })),
    );
  }, []);

  return { identities, error, reload };
}
