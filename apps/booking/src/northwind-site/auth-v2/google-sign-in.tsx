'use client';

/**
 * "Continue with Google" for the customer sign-in and sign-up pages, as the
 * operator portal v2's login draws it (apps/portal/src/components/auth-v2/
 * login-v2.tsx): an "or" rule under the form's own button, then the outline
 * button with Google's mark, tinted so it does not read as disabled beside the
 * solid primary above it.
 *
 * Two legs (customer-auth-store `startGoogleSignIn` / `completeGoogleSignIn`):
 *   1. the button leaves for Google, which returns to THIS page with
 *      `?oauth=google`;
 *   2. on that return this component finishes the sign-in: the Google account
 *      becomes (or is found to be) a customer of this site, the block checks
 *      run, and the page moves on to where the form would have sent it.
 *
 * The same component on both pages, because for a Google account signing in
 * and signing up are one action: a first visit creates the customer, a later
 * one finds it.
 *
 * V2 ONLY. Drawn only for a tenant on V2 (`portal_experience = 'v2'`, or a
 * canary slug: `isLeanTenant`, the rule every v2 gate uses), and the
 * `customer-google-link` function refuses anyone else with the same rule. A v1
 * tenant's customers keep email and password. Until the answer is in, nothing
 * is drawn, so a v1 site never flashes the button.
 */

import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertCircle, Loader2 } from 'lucide-react-nw';

import { isLeanTenant, readTenantOnV2ById } from '@/lib/lean-tenants';
import { supabase } from '@nw/integrations/supabase/client';

import { useCustomerAuth } from '@nw/contexts/CustomerAuthContext';
import { useTenant } from '@nw/contexts/TenantContext';
import { GOOGLE_RETURN_PARAM, type AuthFailure, type OauthProvider } from '@nw/lib/stores/customer-auth-store';
import { appleSignInEnabled } from '@nw/lib/apple-sign-in';

/**
 * Google's four-colour mark, inline and unaltered, as Google's brand rules ask
 * (the operator portal's components/ui/google-mark.tsx). `aria-hidden`: the
 * button's text already says "Google".
 */
export function GoogleMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 18 18" aria-hidden="true" className={className}>
      <path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.91c1.7-1.57 2.69-3.88 2.69-6.62Z" />
      <path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.91-2.26c-.81.54-1.84.86-3.05.86-2.35 0-4.34-1.58-5.05-3.71H.96v2.33A9 9 0 0 0 9 18Z" />
      <path fill="#FBBC05" d="M3.95 10.71a5.41 5.41 0 0 1 0-3.42V4.96H.96a9 9 0 0 0 0 8.08l2.99-2.33Z" />
      <path fill="#EA4335" d="M9 3.58c1.32 0 2.51.45 3.44 1.35l2.58-2.59C13.46.89 11.43 0 9 0A9 9 0 0 0 .96 4.96l2.99 2.33C4.66 5.16 6.65 3.58 9 3.58Z" />
    </svg>
  );
}

/** Apple's logo, inline like Google's; takes the button's text colour. */
export function AppleMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 17 20" aria-hidden="true" className={className} fill="currentColor">
      <path d="M14.06 10.62c-.02-2.25 1.84-3.33 1.92-3.38-1.05-1.53-2.68-1.74-3.26-1.76-1.39-.14-2.71.82-3.42.82-.7 0-1.79-.8-2.95-.78-1.52.02-2.92.88-3.7 2.24-1.58 2.74-.4 6.79 1.13 9.01.75 1.09 1.65 2.31 2.82 2.26 1.13-.04 1.56-.73 2.93-.73 1.37 0 1.75.73 2.95.71 1.22-.02 1.99-1.1 2.73-2.2.86-1.26 1.22-2.49 1.24-2.55-.03-.01-2.37-.91-2.39-3.64ZM11.8 3.94c.62-.76 1.05-1.81.93-2.86-.9.04-1.99.6-2.64 1.36-.58.67-1.09 1.75-.95 2.78 1 .08 2.03-.51 2.66-1.28Z" />
    </svg>
  );
}

/** "Continue with Apple" is drawn once Apple is switched on in Supabase (lib/apple-sign-in.ts). */
function useAppleEnabled(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let live = true;
    void appleSignInEnabled(supabase).then((value) => {
      if (live) setOn(value);
    });
    return () => {
      live = false;
    };
  }, []);
  return on;
}

/** Is this site's tenant on V2? Null while the answer is not in. */
function useTenantOnV2(): boolean | null {
  const { tenant } = useTenant();
  const query = useQuery({
    queryKey: ['tenant-on-v2', tenant?.id],
    queryFn: () => readTenantOnV2ById(supabase, tenant?.id),
    enabled: !!tenant?.id,
    staleTime: 5 * 60_000,
  });
  if (!tenant?.id) return null;
  if (isLeanTenant(tenant.slug)) return true;
  return query.isSuccess ? isLeanTenant(tenant.slug, query.data) : null;
}

/** Drop the return marker (and anything Google added) so a reload does not repeat the finish. */
function cleanAddress() {
  const url = new URL(window.location.href);
  for (const key of [GOOGLE_RETURN_PARAM, 'error', 'error_code', 'error_description']) url.searchParams.delete(key);
  url.hash = '';
  window.history.replaceState({}, '', url.toString());
}

export function ContinueWithGoogle({
  disabled = false,
  onSignedIn,
  onBusyChange,
}: {
  /** The form is submitting. */
  disabled?: boolean;
  /** Signed in as a customer of this site: go where the form would go. */
  onSignedIn: () => void;
  /** Lets the page hold its own form while Google is in progress. */
  onBusyChange?: (busy: boolean) => void;
}) {
  const { startGoogleSignIn, completeGoogleSignIn } = useCustomerAuth();
  const { isLoading: tenantLoading } = useTenant();
  const onV2 = useTenantOnV2();
  const appleOn = useAppleEnabled();
  const [busy, setBusy] = useState(false);
  // Which button is connecting, for its "Connecting to …" label.
  const [via, setVia] = useState<OauthProvider>('google');
  const [failure, setFailure] = useState<AuthFailure | null>(null);
  const finishing = useRef(false);

  useEffect(() => onBusyChange?.(busy), [busy, onBusyChange]);

  // THE RETURN LEG: finish once the tenant is known (the link is per tenant).
  useEffect(() => {
    if (tenantLoading || finishing.current) return;
    const params = new URLSearchParams(window.location.search);
    const returned = params.get(GOOGLE_RETURN_PARAM);
    if (returned !== 'google' && returned !== 'apple') return;
    finishing.current = true;
    setVia(returned);
    const name = returned === 'apple' ? 'Apple' : 'Google';

    // Google (or Supabase) says why it stopped, e.g. the person pressed Cancel.
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const denied = params.get('error_description') ?? hash.get('error_description');
    if (denied) {
      cleanAddress();
      setFailure({ kind: 'unexpected', message: `${name} sign-in was cancelled. Please try again.` });
      return;
    }

    setBusy(true);
    void completeGoogleSignIn().then((result) => {
      cleanAddress();
      if (result.ok) {
        onSignedIn(); // stay busy through the navigation
        return;
      }
      setBusy(false);
      setFailure(result.failure);
    });
  }, [tenantLoading, completeGoogleSignIn, onSignedIn]);

  // A v1 tenant (or one not known yet) gets no Google option at all.
  if (onV2 !== true) return null;

  const start = async (provider: OauthProvider) => {
    setFailure(null);
    setVia(provider);
    setBusy(true);
    const result = await startGoogleSignIn(provider);
    if (!result.ok) {
      setBusy(false);
      setFailure(result.failure);
    }
    // On success the browser is leaving for Google; keep the spinner until it does.
  };

  return (
    <div className="space-y-4">
      <div className="relative py-1">
        <div className="absolute inset-0 flex items-center">
          <span className="w-full border-t border-pv-border" />
        </div>
        <div className="relative flex justify-center text-xs uppercase">
          <span className="bg-white px-2 text-pv-muted-fg">or</span>
        </div>
      </div>

      <button
        type="button"
        onClick={() => void start('google')}
        disabled={busy || disabled || tenantLoading}
        className="inline-flex h-12 w-full cursor-pointer items-center justify-center gap-3 rounded-2xl border border-pv-primary/20 bg-pv-primary/[0.06] text-base font-medium text-pv-fg shadow-sm transition-colors hover:border-pv-primary/30 hover:bg-pv-primary/[0.12] focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-pv-primary/30 active:translate-y-px disabled:pointer-events-none disabled:opacity-50"
      >
        {busy && via === 'google' ? (
          <>
            <Loader2 aria-hidden className="size-4 animate-spin" />
            Connecting to Google…
          </>
        ) : (
          <>
            <GoogleMark className="size-5" />
            Continue with Google
          </>
        )}
      </button>

      {/* Apple's branding: a black button with the white mark. */}
      {appleOn ? (
        <button
          type="button"
          data-testid="customer-apple-sign-in"
          onClick={() => void start('apple')}
          disabled={busy || disabled || tenantLoading}
          className="inline-flex h-12 w-full cursor-pointer items-center justify-center gap-3 rounded-2xl bg-black text-base font-medium text-white shadow-sm transition-colors hover:bg-zinc-800 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-pv-primary/30 active:translate-y-px disabled:pointer-events-none disabled:opacity-50"
        >
          {busy && via === 'apple' ? (
            <>
              <Loader2 aria-hidden className="size-4 animate-spin" />
              Connecting to Apple…
            </>
          ) : (
            <>
              <AppleMark className="h-5 w-[17px]" />
              Continue with Apple
            </>
          )}
        </button>
      ) : null}

      {failure ? (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-pv-danger/30 bg-pv-danger-light px-4 py-3 text-sm text-pv-danger"
        >
          <AlertCircle aria-hidden className="mt-0.5 size-4 shrink-0" />
          <p>{failure.message}</p>
        </div>
      ) : null}
    </div>
  );
}
