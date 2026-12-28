"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Key, Loader2, Mail } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { GoogleMark } from "@/components/ui/google-mark";
import { Badge } from "@/components/ui-v2/badge";
import { Button } from "@/components/ui-v2/button";
import { toast } from "@/hooks/use-toast";
import { callAccountFn, type AccountAnswer } from "@/lib/account-functions";

/**
 * feat-001 spec 07 · the "Sign-in" tab of the profile: email, password and
 * Google, one line each (Ghulam, 23 Dec 2026). Apple gets its line here once
 * Apple sign-in works.
 *
 * Shows how this account signs in (07.1) and connects / disconnects Google.
 * Every rule is enforced by `account-identity-check` on the server; this only
 * asks and shows. Connecting is Supabase's `linkIdentity`, a trip to Google
 * and back; `GoogleLinkReturn` (mounted in the dashboard layout) checks the
 * link the moment the person lands back, and this panel checks again each time
 * it opens, so a Google account with another email never stays linked (07.4).
 */

/** Instagram and Facebook's own browsers: Google refuses to sign in there (07.10). */
export const isInAppBrowser = () =>
  typeof navigator !== "undefined" && /Instagram|FBAN|FBAV|FB_IAB/i.test(navigator.userAgent);

/** Marker on the way back from Google, so the return can be told apart. */
const RETURN_FLAG = "google_link";

/** The refusal names two emails: longer on screen than the usual 5 seconds. */
const REFUSED_MS = 10_000;

export type SignInMethods = { password: boolean; google: string | null };

export function useSignInMethods(enabled: boolean) {
  const [methods, setMethods] = useState<SignInMethods | null>(null);
  const [failed, setFailed] = useState(false);

  const refresh = useCallback(async () => {
    setFailed(false);
    // check_google first: it removes a wrongly linked Google account on the
    // server before anything is shown.
    const checked = await callAccountFn("account-identity-check", { action: "check_google" });
    if (checked.code === "GOOGLE_EMAIL_MISMATCH") {
      toast({ title: "Google not connected", description: checked.error, variant: "destructive", duration: REFUSED_MS });
    }
    const r = await callAccountFn("account-identity-check", { action: "status" });
    if (!r.ok) {
      setFailed(true);
      return null;
    }
    const next = { password: !!r.password, google: r.google ?? null };
    setMethods(next);
    return next;
  }, []);

  useEffect(() => {
    if (enabled) void refresh();
  }, [enabled, refresh]);

  return { methods, failed, refresh };
}

/** One way to sign in: its mark, its name, how it stands, and one button. */
function MethodRow({
  icon,
  title,
  status,
  children,
}: {
  icon: ReactNode;
  title: ReactNode;
  status: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="flex min-h-[4.25rem] items-center gap-3 p-3">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/[0.06] text-primary dark:bg-primary/20 dark:text-[hsl(var(--v2-link,var(--primary)))]">
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-2 text-sm font-medium">{title}</p>
        {/* A long address goes onto a second line, never cut short. */}
        <p className="text-[12px] text-muted-foreground [overflow-wrap:anywhere]">{status}</p>
      </div>
      {children}
    </div>
  );
}

const ROW_BUTTON =
  "shrink-0 border-primary/20 bg-primary/[0.06] text-primary hover:border-primary/30 hover:bg-primary/[0.12] hover:text-primary dark:bg-primary/10 dark:text-[hsl(var(--v2-link,var(--primary)))] dark:hover:bg-primary/20 max-sm:min-h-11 max-sm:px-4";

export function SignInMethodsV2({
  email,
  emailOnly,
  passwordRequired,
  methods,
  failed,
  onChangeEmail,
  onChanged,
  onSetPassword,
}: {
  email: string;
  /** A super admin has only the email here. */
  emailOnly: boolean;
  passwordRequired: boolean;
  onChangeEmail: () => void;
  methods: SignInMethods | null;
  failed: boolean;
  onChanged: () => void;
  onSetPassword: () => void;
}) {
  const [busy, setBusy] = useState<"connect" | "disconnect" | null>(null);
  // `busy` disables the buttons only after a redraw; quick taps landed first
  // and sent the request three times (found testing step 7).
  const working = useRef(false);
  const inApp = isInAppBrowser();

  const connect = async () => {
    if (working.current) return;
    working.current = true;
    setBusy("connect");
    const url = new URL(window.location.href);
    url.searchParams.set(RETURN_FLAG, "1");
    const { error } = await supabase.auth.linkIdentity({
      provider: "google",
      options: { redirectTo: url.toString() },
    });
    // On success the browser is already on its way to Google.
    if (error) {
      working.current = false;
      setBusy(null);
      toast({
        title: "Couldn't connect Google",
        // Supabase Auth needs the Google provider AND "manual linking" on.
        description: /manual linking|provider is not enabled|unsupported provider/i.test(error.message)
          ? "Connecting Google is not switched on for this portal yet."
          : error.message,
        variant: "destructive",
      });
    }
  };

  const disconnect = async () => {
    if (working.current) return;
    working.current = true;
    setBusy("disconnect");
    const r: AccountAnswer = await callAccountFn("account-identity-check", { action: "unlink_google" });
    working.current = false;
    setBusy(null);
    if (r.ok) {
      toast({ title: "Google disconnected", description: "You now sign in with your email and password." });
      onChanged();
      return;
    }
    toast({ title: "Couldn't disconnect Google", description: r.error || "Please try again.", variant: "destructive" });
    if (r.code === "NO_PASSWORD") onSetPassword();
  };

  const unknown = failed ? "Couldn't check just now" : "Checking…";

  return (
    <div className="divide-y divide-border rounded-xl border border-border" data-testid="sign-in-methods">
      <MethodRow icon={<Mail className="size-[18px]" aria-hidden />} title="Email" status={email}>
        <Button variant="outline" size="sm" className={ROW_BUTTON} aria-label="Change email" onClick={onChangeEmail}>
          Change
        </Button>
      </MethodRow>

      {!emailOnly && (
        <MethodRow
          icon={<Key className="size-[18px]" aria-hidden />}
          title={
            <>
              Password
              {passwordRequired && (
                <Badge variant="destructive" className="px-1.5 py-0 text-[10px]">
                  Required
                </Badge>
              )}
            </>
          }
          status={!methods ? unknown : methods.password ? "Set" : "No password yet"}
        >
          <Button
            variant="outline"
            size="sm"
            className={ROW_BUTTON}
            aria-label={methods?.password === false ? "Set a password" : "Change password"}
            onClick={onSetPassword}
          >
            {methods?.password === false ? "Set" : "Change"}
          </Button>
        </MethodRow>
      )}

      {!emailOnly && (
        <MethodRow
          icon={<GoogleMark className="size-[18px]" />}
          title="Google"
          status={
            !methods ? (
              unknown
            ) : inApp ? (
              "Open this page in your browser to change Google."
            ) : methods.google !== null ? (
              `Connected (${methods.google || "Google account"})`
            ) : (
              "Not connected"
            )
          }
        >
          {!methods || inApp ? null : methods.google !== null ? (
            <Button
              variant="outline"
              size="sm"
              className="shrink-0 max-sm:min-h-11 max-sm:px-4"
              aria-label="Disconnect Google"
              onClick={disconnect}
              disabled={busy !== null}
            >
              {busy === "disconnect" ? <Loader2 className="h-4 w-4 animate-spin" /> : "Disconnect"}
            </Button>
          ) : (
            <Button
              variant="outline"
              size="sm"
              className={ROW_BUTTON}
              aria-label="Connect Google"
              onClick={connect}
              disabled={busy !== null}
            >
              {busy === "connect" ? <Loader2 className="h-4 w-4 animate-spin" /> : "Connect"}
            </Button>
          )}
        </MethodRow>
      )}
    </div>
  );
}

/**
 * Back from Google (07.3–07.5): checks the new link on the server and says how
 * it went, then takes the marker out of the address. Supabase reports a Google
 * account that already belongs to someone else as an error in the address.
 */
export function GoogleLinkReturn() {
  /*
   * Every portal visit (review finding 3): the return trip above can fail to
   * reach the portal (no redirect allow-list, a closed tab), and Supabase has
   * linked the Google account by then. So whenever the dashboard loads, a
   * Google identity whose email differs from the account's is sent to the
   * server, which removes it (07.4). Only then does a call go out; an ordinary
   * visit costs one read of the signed-in user.
   */
  useEffect(() => {
    if (new URL(window.location.href).searchParams.has(RETURN_FLAG)) return; // handled below
    void (async () => {
      const { data } = await supabase.auth.getUser().catch(() => ({ data: { user: null } }));
      const user = data?.user;
      if (!user?.email) return;
      const wrong = (user.identities ?? []).some(
        (i) =>
          i.provider === "google" &&
          String((i.identity_data as { email?: string } | undefined)?.email ?? "").trim().toLowerCase() !==
            user.email!.trim().toLowerCase(),
      );
      if (!wrong) return;
      const r = await callAccountFn("account-identity-check", { action: "check_google" });
      if (r.code === "GOOGLE_EMAIL_MISMATCH") {
        toast({ title: "Google disconnected", description: r.error, variant: "destructive", duration: REFUSED_MS });
      }
    })();
  }, []);

  useEffect(() => {
    const url = new URL(window.location.href);
    const hash = new URLSearchParams(url.hash.replace(/^#/, ""));
    const errorText = url.searchParams.get("error_description") || hash.get("error_description") || "";
    if (!url.searchParams.has(RETURN_FLAG)) return;

    url.searchParams.delete(RETURN_FLAG);
    for (const k of ["error", "error_code", "error_description"]) url.searchParams.delete(k);
    // Keep a hash that is not an error: Supabase may still be reading a new
    // session from it (review finding 5).
    const keepHash = url.hash && !hash.has("error_description") ? url.hash : "";
    window.history.replaceState(null, "", url.pathname + (url.search || "") + keepHash);

    void (async () => {
      if (errorText) {
        toast({
          title: "Google not connected",
          description: /already linked|already exists|in use/i.test(errorText)
            ? "This Google account is already connected to another Drive247 account."
            : errorText.replace(/\+/g, " "),
          variant: "destructive",
        });
        return;
      }
      const r = await callAccountFn("account-identity-check", { action: "check_google" });
      if (r.ok && r.google !== null && r.google !== undefined) {
        toast({ title: "Google connected", description: "You can now sign in with Google as well." });
      } else if (!r.ok) {
        toast({ title: "Google not connected", description: r.error || "Please try again.", variant: "destructive", duration: REFUSED_MS });
      }
    })();
  }, []);
  return null;
}
