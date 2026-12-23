"use client";

/**
 * feat-001 specs 03 and 04: the portal window for an account made by the
 * 3-step signup. The person landed here straight after the card, signed in by
 * a one-time link, with no proved email and no password.
 *
 *   1. "Check your email": the 6-digit code signup-begin emailed. Wrong code →
 *      tries left; "Send a new code" (60 s apart); "Wrong email?" corrects the
 *      address and sends the code there.
 *   2. "Choose a password": the portal's own rule (12+, upper, lower, number), drawn by
 *      the portal's one password form, PasswordChangePanelV2.
 *
 * When it shows (spec 04): on every visit while a flag is set, after the
 * first-run questions. The email code can't be skipped: there is no "Not now",
 * close button, Esc or outside click until the email is proved (Haris,
 * 2 Dec 2026: "it must have to verify its email"). The password can still be
 * left for later until 72 hours after the account was made; after that it
 * stays until it is done too.
 *
 * The server does every check (signup-verify-email, signup-set-password); this
 * only draws the answers. The rules for when it shows are lib/signup-verify.ts.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { ArrowLeft, Loader2, Mail } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { callAccountFn, type AccountAnswer } from "@/lib/account-functions";
import { useAuth } from "@/stores/auth-store";
import { toast } from "@/hooks/use-toast";
import { useAddCardOpen } from "@/lib/add-card-open";
import { useFirstRunWizard } from "@/hooks/use-first-run-wizard";
import { useFirstRentalTourEligible } from "@/hooks/use-first-rental-tour";
import { hasSeenTour, readTourProgress } from "@/lib/first-rental-tour";
import { isTourSyncReady } from "@/lib/tour-sync";
import { useSystemAnnouncementPriority } from "@/lib/announcements/system-priority";
import { usePortalExperience } from "@/lib/v2-context";
import { Button } from "@/components/ui-v2/button";
import { CodeInput } from "@/components/ui-v2/code-input";
import { Input } from "@/components/ui-v2/input";
import { Label } from "@/components/ui-v2/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui-v2/dialog";
import { PasswordChangePanelV2 } from "@/components/shared/layout/password-change-panel-v2";
import {
  isEmailPending,
  isSignupVerifyOverdue,
  needsSignupVerify,
  timeLeftText,
  codeWaitOnOpen,
} from "@/lib/signup-verify";

/**
 * Is any part of a tour on screen? The window comes AFTER the tour (Ghulam's
 * guide), and the tours are not ours to change, so this reads the marks the
 * first-rental tour already puts on its cards, prompt and transit, and waits
 * while any is present. (The 7-card quick tour being built elsewhere should add
 * its mark here when the branches meet.)
 */
const TOUR_SELECTOR = "[data-first-rental-tour],[data-tour-prompt],[data-tour-transit]";

/**
 * How long the screen must stay free of the tour before this window opens.
 * The tour's first card comes AUTOSTART_DELAY_MS (0.7 s) after the dashboard,
 * plus the welcome confetti (ARRIVAL_CONFETTI_MS, 2.6 s) for someone straight
 * out of the first-run questions. Opening at the first quiet moment put the
 * code box up before the tour's first card and again in the gap after every
 * "Next" (Haris, 6 Dec 2026: "when I click next it also appears and tour also").
 */
const TOUR_QUIET_MS = 4_000;

/**
 * Is the tour on screen, or still to come? Hamza, 22 Dec: the window opened
 * first, the tour then started over it, and the window came back afterwards.
 * Watching the screen alone can't tell that a tour is on its way: its saved
 * state is read from the database first, which can take longer than
 * TOUR_QUIET_MS. So the saved state decides: until it has been read, until the
 * tour has started once, and while a run is unfinished (finishing or closing
 * it clears the record), the tour goes first.
 *
 * `comes` is false where the tour is not going to start by itself, so nobody
 * waits for a tour that never arrives.
 */
function useTourBusy(appUserId: string | null, comes: boolean): boolean {
  const [busy, setBusy] = useState(true);
  useEffect(() => {
    if (typeof document === "undefined") return;
    const check = () => {
      const onScreen = !!document.querySelector(TOUR_SELECTOR);
      const toCome = comes && (!isTourSyncReady() || !hasSeenTour(appUserId) || !!readTourProgress(appUserId));
      setBusy(onScreen || toCome);
    };
    check();
    const observer = new MutationObserver(check);
    observer.observe(document.body, { childList: true, subtree: true });
    // The saved state can change with nothing changing on screen.
    const timer = setInterval(check, 1_000);
    return () => {
      observer.disconnect();
      clearInterval(timer);
    };
  }, [appUserId, comes]);
  return busy;
}

/** True once `blocked` has stayed false for `ms` without a break. */
function useQuietFor(blocked: boolean, ms: number): boolean {
  const [quiet, setQuiet] = useState(false);
  useEffect(() => {
    if (blocked) {
      setQuiet(false);
      return;
    }
    if (ms <= 0) {
      setQuiet(true);
      return;
    }
    const t = setTimeout(() => setQuiet(true), ms);
    return () => clearTimeout(t);
  }, [blocked, ms]);
  return quiet;
}

type Answer = AccountAnswer;
const callSignupFn = (name: "signup-verify-email" | "signup-set-password", body: Record<string, unknown>) => callAccountFn(name, body);

export function VerifyAccountDialogV2({ suppressed = false }: { suppressed?: boolean }) {
  const { user, appUser } = useAuth();
  const { shouldShow: firstRunShowing, isLoading: firstRunLoading } = useFirstRunWizard();
  const overdue = !!user?.created_at && isSignupVerifyOverdue(user.created_at);
  // A company the tour never runs for waits for nothing.
  const tourEligible = useFirstRentalTourEligible();
  const { v2Link } = usePortalExperience();
  // The tour starts on the dashboard. After the deadline the window waits for
  // it there only, so staying on another page does not keep the window away.
  const onDashboard = usePathname() === "/";
  const tourBusy = useTourBusy(appUser?.id ?? null, tourEligible && !v2Link && (onDashboard || !overdue));
  // A system notice someone is reading is not covered: this opens after it.
  const noticeOpen = useSystemAnnouncementPriority() === "open";
  // Nor is the card window: two windows at once left the card form dead.
  const cardOpen = useAddCardOpen();
  const tourSettled = useQuietFor(
    suppressed || firstRunShowing || firstRunLoading || noticeOpen || cardOpen || (tourEligible && tourBusy),
    tourEligible ? TOUR_QUIET_MS : 0,
  );

  // Hamza, 22 Dec: the saved session's copy of the flags can be old (a password
  // reset on the landing site confirms the email after this browser signed in),
  // which flashed the window open and shut. Ask the server first, and only open
  // the window on what it says; refresh the session when the two differ.
  const [fresh, setFresh] = useState<{ id: string; pending: boolean; emailPending: boolean; codeSentAt?: string } | null>(null);
  useEffect(() => {
    if (!user) return;
    let alive = true;
    void supabase.auth.getUser().then(({ data }) => {
      if (!alive || !data.user || data.user.id !== user.id) return;
      const next = { id: data.user.id, pending: needsSignupVerify(data.user), emailPending: isEmailPending(data.user), codeSentAt: data.user.app_metadata?.d247_signup?.otp?.sentAt };
      setFresh(next);
      if (next.pending !== needsSignupVerify(user) || next.emailPending !== isEmailPending(user)) {
        void supabase.auth.refreshSession().catch(() => undefined);
      }
    });
    return () => {
      alive = false;
    };
  }, [user]);
  const checked = !!user && fresh?.id === user.id;
  const pending = checked && fresh.pending;
  const left = user?.created_at ? timeLeftText(user.created_at) : null;

  const [dismissed, setDismissed] = useState(false);
  const [stage, setStage] = useState<"code" | "email" | "password">("code");
  const [email, setEmail] = useState<string>(user?.email ?? "");
  // The window can mount before the session has loaded, which left "We sent a
  // 6-digit code to ." with no address. Fill it in once the user arrives.
  useEffect(() => {
    if (!email && user?.email) setEmail(user.email);
  }, [email, user?.email]);
  const [code, setCode] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "error" | "info"; text: string } | null>(null);
  const [cooldown, setCooldown] = useState(0);

  // Where the window starts: the code, unless the email is already proved.
  useEffect(() => {
    if (user?.email) setEmail(user.email);
    if (checked && !fresh.emailPending) setStage("password");
  }, [user, checked, fresh]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((v) => v - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  // Every visit: a page load or a new sign-in opens it again (spec 04.3).
  // After the first-run questions and the tour (spec 04.1).
  // The email part can never be closed; the password part only once overdue.
  const mustFinish = overdue || stage !== "password";
  // `tourSettled` waits for the paywall, the first-run questions and the tour.
  const ahead = suppressed || firstRunShowing || firstRunLoading || cardOpen;
  const open = pending && !ahead && tourSettled && (!dismissed || mustFinish);

  // The first time the code shows, the wait runs before a new one can be asked
  // for, so nobody keeps pressing it while the email is on its way (Ghulam, 23 Dec).
  const waitedOnce = useRef(false);
  useEffect(() => {
    if (!open || stage !== "code" || waitedOnce.current) return;
    waitedOnce.current = true;
    setCooldown((v) => v || codeWaitOnOpen(fresh?.codeSentAt));
  }, [open, stage, fresh]);

  /** The token's copy of app_metadata is stale after a change: fetch a fresh one. */
  const refresh = useCallback(async () => {
    await supabase.auth.refreshSession().catch(() => undefined);
  }, []);

  const verify = useCallback(
    async (value: string) => {
      if (value.trim().length !== 6 || busy) return;
      setBusy(true);
      setMessage(null);
      const r = await callSignupFn("signup-verify-email", { action: "verify", code: value.trim() });
      setBusy(false);
      if (r.ok) {
        setCode("");
        setStage("password");
        await refresh();
        return;
      }
      setCode("");
      setMessage({ tone: "error", text: r.error ?? "That code is not right." });
    },
    [busy, refresh],
  );

  const resend = useCallback(async () => {
    setBusy(true);
    setMessage(null);
    const r = await callSignupFn("signup-verify-email", { action: "resend" });
    setBusy(false);
    if (r.ok) {
      setCooldown(60);
      setMessage({ tone: "info", text: `A new code is on its way to ${email}.` });
    } else {
      if (r.retryAfterSeconds) setCooldown(r.retryAfterSeconds);
      setMessage({ tone: "error", text: r.error ?? "We could not send a code." });
    }
  }, [email]);

  const changeEmail = useCallback(async () => {
    setBusy(true);
    setMessage(null);
    const r = await callSignupFn("signup-verify-email", { action: "change_email", newEmail });
    setBusy(false);
    if (r.ok && r.email) {
      setEmail(r.email);
      setNewEmail("");
      setStage("code");
      setCooldown(r.delivered === false ? 0 : 60);
      setMessage(
        r.delivered === false
          ? { tone: "error", text: `Your email is now ${r.email}, but the code didn't send. Tap "Send a new code".` }
          : { tone: "info", text: `Done. The code is on its way to ${r.email}.` },
      );
      await refresh();
      return;
    }
    if (r.retryAfterSeconds) setCooldown(r.retryAfterSeconds);
    setMessage({ tone: "error", text: r.error ?? "We could not change your email." });
  }, [newEmail, refresh]);

  const savePassword = useCallback(
    async (password: string) => {
      const r = await callSignupFn("signup-set-password", { password });
      if (!r.ok) return r.error ?? "We could not save your password.";
      // Supabase ends the account's sessions when its password changes (found
      // testing step 5: the person was sent to /login). Sign straight back in
      // with the password they just chose, so they stay where they are; this
      // is also when the phone offers to save it.
      const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
      if (signInError) await refresh();
      setDismissed(true);
      // The window just closed with no word that it had worked (Ghulam, 21 Dec).
      toast({ title: "Password saved", description: "You can now sign in with it from any device." });
      return null;
    },
    [email, refresh],
  );

  const deadlineLine = useMemo(() => {
    if (overdue) return "Please finish this to keep using your portal.";
    return left ? `${left} to finish this.` : null;
  }, [left, overdue]);

  // Still to come, or on screen. A new-feature window opens sooner than this one
  // and was pushed away by it seconds later; it waits for this mark to go
  // (hooks/use-announcement-blocked.ts). Gone once done, or closed for this visit.
  const due = (checked ? pending : needsSignupVerify(user)) && (!dismissed || mustFinish);
  const mark = due ? <span hidden data-account-setup-due="" /> : null;

  if (!pending) return mark;

  return (
    <>
    {mark}
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !mustFinish) setDismissed(true);
      }}
    >
      <DialogContent
        showCloseButton={!mustFinish}
        // minmax(0,1fr): the content may shrink to the window, so nothing in it
        // (code boxes, a long email) can push past the edge on a 360px phone.
        className="grid-cols-[minmax(0,1fr)] sm:max-w-md max-sm:px-5"
        onEscapeKeyDown={(e) => mustFinish && e.preventDefault()}
        onPointerDownOutside={(e) => mustFinish && e.preventDefault()}
        onInteractOutside={(e) => mustFinish && e.preventDefault()}
        data-testid="verify-account-dialog"
      >
        {stage === "password" ? (
          <>
            <DialogHeader>
              <DialogTitle className="text-xl">Choose a password</DialogTitle>
              <DialogDescription>
                So you can sign in from any device. {deadlineLine}
              </DialogDescription>
            </DialogHeader>
            <PasswordChangePanelV2
              required={overdue}
              onSubmit={savePassword}
              onCancel={() => !overdue && setDismissed(true)}
            />
          </>
        ) : stage === "email" ? (
          <>
            <DialogHeader>
              <DialogTitle className="text-xl">Fix your email</DialogTitle>
              <DialogDescription>
                We&apos;ll change your account to this address and send the code there.
              </DialogDescription>
            </DialogHeader>
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                void changeEmail();
              }}
            >
              <div className="space-y-1.5">
                <Label htmlFor="verify-new-email">Your email</Label>
                <Input
                  id="verify-new-email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="you@yourcompany.com"
                  autoFocus
                />
              </div>
              {message && (
                <p role={message.tone === "error" ? "alert" : "status"} className={message.tone === "error" ? "text-[13px] text-destructive" : "text-[13px] text-muted-foreground"}>
                  {message.text}
                </p>
              )}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setStage("code");
                    setMessage(null);
                  }}
                  disabled={busy}
                  className="inline-flex min-h-11 items-center gap-1.5 text-[13px] font-medium text-muted-foreground hover:text-foreground"
                >
                  <ArrowLeft aria-hidden className="size-3.5" />
                  Back
                </button>
                <Button type="submit" className="min-h-11" disabled={busy || !newEmail.trim() || cooldown > 0}>
                  {busy && <Loader2 className="animate-spin" aria-hidden />}
                  {cooldown > 0 ? `Wait ${cooldown}s` : busy ? "Saving…" : "Send the code here"}
                </Button>
              </div>
            </form>
          </>
        ) : (
          <>
            <DialogHeader className="items-center gap-2 text-center">
              <span aria-hidden className="mb-1 flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary">
                <Mail className="size-5" />
              </span>
              <DialogTitle className="text-xl">Check your email</DialogTitle>
              <DialogDescription>
                Enter the 6-digit code we sent to
                <span className="block font-medium text-foreground [overflow-wrap:anywhere]">{email}</span>
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-5">
              <CodeInput id="verify-code" className="mx-auto" value={code} onChange={setCode} onComplete={(v) => void verify(v)} disabled={busy} autoFocus />
              {message && (
                <p role={message.tone === "error" ? "alert" : "status"} className={message.tone === "error" ? "text-center text-[13px] text-destructive" : "text-center text-[13px] text-muted-foreground"}>
                  {message.text}
                </p>
              )}
              <Button className="min-h-11 w-full" onClick={() => void verify(code)} disabled={busy || code.trim().length !== 6}>
                {busy && <Loader2 className="animate-spin" aria-hidden />}
                {busy ? "Checking…" : "Verify"}
              </Button>
              {/* Under the button's two ends: ask again on the left, fix the address on the right. */}
              <div className="-my-2 flex flex-wrap items-center justify-between gap-x-4 text-[13px]">
                <button
                  type="button"
                  onClick={() => void resend()}
                  disabled={busy || cooldown > 0}
                  className="min-h-11 font-medium tabular-nums text-foreground underline-offset-2 hover:underline disabled:cursor-default disabled:text-muted-foreground disabled:no-underline"
                >
                  {cooldown > 0 ? `Send a new code in ${cooldown}s` : "Send a new code"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStage("email");
                    setMessage(null);
                  }}
                  disabled={busy}
                  className="min-h-11 font-medium text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
                >
                  Wrong email?
                </button>
              </div>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
    </>
  );
}
