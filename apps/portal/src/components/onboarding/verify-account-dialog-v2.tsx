"use client";

/**
 * feat-001 specs 03 and 04: the portal window for an account made by the
 * 3-step signup. The person landed here straight after the card, signed in by
 * a one-time link, with no proved email and no password.
 *
 * One window, "Verify and secure your account", with both parts always in view
 * (Ghulam, 24 Dec 2026: "two parts on one screen, not two screens"):
 *
 *   1. Confirm your email: a 6-digit code, emailed when the window opens.
 *      Wrong code → tries left; "Send a new code" (60 s apart); "Wrong email?"
 *      corrects the address and sends the code there.
 *   2. Choose a password: the portal's own rule (12+, upper, lower, number),
 *      drawn by the portal's one password form, PasswordChangePanelV2.
 *
 * When it shows (spec 04): when the person saves their first vehicle or
 * customer (lib/verify-account-gate.ts), and the save goes ahead once both
 * parts are done. It can be closed there; nothing is saved then. If neither has
 * been added 72 hours after the account was made, it opens by itself, after the
 * first-run questions and the tour, and stays until it is done.
 *
 * The server does every check (signup-verify-email, signup-set-password); this
 * only draws the answers. The rules for when it shows are lib/signup-verify.ts.
 */

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { ArrowLeft, Check, Loader2 } from "lucide-react";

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
import { readAccountGate, subscribeAccountGate, type AccountGateAsk, type AccountGateFor } from "@/lib/verify-account-gate";
import { cn } from "@/lib/utils";
import {
  isEmailPending,
  isSignupVerifyOverdue,
  needsSignupVerify,
  codeWaitOnOpen,
} from "@/lib/signup-verify";

/**
 * Is any part of a tour on screen? Opening by itself, the window comes AFTER the tour (Ghulam's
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

const callSignupFn = (name: "signup-verify-email" | "signup-set-password", body: Record<string, unknown>): Promise<AccountAnswer> => callAccountFn(name, body);

/** Why the window opened, under its title. */
const WHY: Record<AccountGateFor, string> = {
  vehicle: "Two quick steps, then your vehicle is saved.",
  customer: "Two quick steps, then your customer is saved.",
  customers: "Two quick steps, then your customers are imported.",
};
/** What the last button does. */
const SAVE_LABEL: Record<AccountGateFor, string> = {
  vehicle: "Save and add vehicle",
  customer: "Save and add customer",
  customers: "Save and import",
};

/** One of the window's two parts: its number (a tick once done), its name, and what is in it while it is the one to do. */
function Part({ n, title, state, note, children }: { n: number; title: string; state: "done" | "now" | "next"; note?: string; children?: ReactNode }) {
  return (
    <section data-part={n} data-state={state} aria-current={state === "now" ? "step" : undefined}>
      <div className="flex items-center gap-3">
        <span
          aria-hidden
          className={cn(
            "flex size-7 shrink-0 items-center justify-center rounded-full text-[13px] font-medium tabular-nums",
            state === "done" && "bg-emerald-500 text-white",
            state === "now" && "bg-primary text-primary-foreground",
            state === "next" && "border border-border text-muted-foreground",
          )}
        >
          {state === "done" ? <Check className="size-4" strokeWidth={3} /> : n}
        </span>
        <div className="min-w-0">
          <h3 className={cn("text-[15px] font-medium", state === "next" ? "text-muted-foreground" : "text-foreground")}>
            {title}
            {state === "done" && <span className="sr-only"> (done)</span>}
          </h3>
          {note && <p className="text-[13px] text-muted-foreground [overflow-wrap:anywhere]">{note}</p>}
        </div>
      </div>
      {state === "now" && <div className="mt-4">{children}</div>}
    </section>
  );
}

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
  // Asked again for each save that waits (`gate`): the code's age decides whether to send one.
  const gate = useSyncExternalStore(subscribeAccountGate, readAccountGate, () => null);
  const [fresh, setFresh] = useState<{ id: string; gate: AccountGateAsk | null; pending: boolean; emailPending: boolean; codeSentAt?: string } | null>(null);
  useEffect(() => {
    if (!user) return;
    let alive = true;
    const failed = () => {
      // No answer from the server: go by the session's own copy, so a save is never left hanging.
      if (alive && gate) setFresh({ id: user.id, gate, pending: needsSignupVerify(user), emailPending: isEmailPending(user) });
    };
    void supabase.auth.getUser().then(({ data }) => {
      if (!alive) return;
      if (!data.user || data.user.id !== user.id) return failed();
      const next = { id: data.user.id, gate, pending: needsSignupVerify(data.user), emailPending: isEmailPending(data.user), codeSentAt: data.user.app_metadata?.d247_signup?.otp?.sentAt };
      setFresh(next);
      // Finished somewhere else already (a password reset, another tab): just save.
      if (!next.pending) gate?.finish(true);
      if (next.pending !== needsSignupVerify(user) || next.emailPending !== isEmailPending(user)) {
        void supabase.auth.refreshSession().catch(() => undefined);
      }
    }, failed);
    return () => {
      alive = false;
    };
  }, [user, gate]);
  const checked = !!user && fresh?.id === user.id && (!gate || fresh.gate === gate);
  const pending = checked && fresh.pending;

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

  // The boxes are off while a code is checked, which drops the cursor (and a
  // phone's keyboard). After a wrong one, put it back.
  const [wrongTries, setWrongTries] = useState(0);
  useEffect(() => {
    if (wrongTries > 0) document.getElementById("verify-code")?.focus();
  }, [wrongTries]);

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

  // Opened by a save that waits for it, over whatever form that is. Past the
  // deadline it opens by itself, once the paywall, the first-run questions, the
  // tour and the card window are out of the way (`tourSettled`), and stays.
  const ahead = suppressed || firstRunShowing || firstRunLoading || cardOpen;
  const byItself = overdue && !ahead && tourSettled;
  const open = pending && (!!gate || byItself);
  const mustFinish = overdue;

  /** The token's copy of app_metadata is stale after a change: fetch a fresh one. */
  const refresh = useCallback(async () => {
    await supabase.auth.refreshSession().catch(() => undefined);
  }, []);

  // The code goes out when the window opens (spec 03.21). One sent in the last 10
  // minutes is at the top of the inbox already, so that is used, and the wait runs before another
  // can be asked for (Ghulam, 23 Dec).
  const [sending, setSending] = useState(false);
  const sendFirst = useCallback(async () => {
    setSending(true);
    const r = await callSignupFn("signup-verify-email", { action: "resend" });
    setSending(false);
    if (r.ok) return setCooldown(60);
    // Sent a moment ago from another tab: that one is on its way.
    if (r.code === "RESEND_COOLDOWN") return setCooldown(r.retryAfterSeconds ?? 60);
    if (r.code === "ALREADY_CONFIRMED") {
      setStage("password");
      return void refresh();
    }
    setMessage({ tone: "error", text: r.error ?? "We could not send a code." });
  }, [refresh]);
  const codeReady = useRef(false);
  useEffect(() => {
    if (!open) {
      codeReady.current = false;
      setMessage(null);
      setCode("");
      return;
    }
    if (stage !== "code" || !fresh?.emailPending || codeReady.current) return;
    codeReady.current = true;
    const wait = codeWaitOnOpen(fresh.codeSentAt);
    if (wait > 0) setCooldown((v) => v || wait);
    else void sendFirst();
  }, [open, stage, fresh, sendFirst]);

  const verify = useCallback(
    async (value: string) => {
      if (value.trim().length !== 6 || busy) return;
      setBusy(true);
      setMessage(null);
      const r = await callSignupFn("signup-verify-email", { action: "verify", code: value.trim() });
      setBusy(false);
      if (r.ok) {
        setCode("");
        setMessage(null);
        setStage("password");
        await refresh();
        return;
      }
      setCode("");
      setMessage({ tone: "error", text: r.error ?? "That code is not right." });
      setWrongTries((v) => v + 1);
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
      setFresh((f) => f && { ...f, pending: false, emailPending: false });
      gate?.finish(true);
      // The window just closed with no word that it had worked (Ghulam, 21 Dec).
      toast({ title: "Password saved", description: "You can now sign in with it from any device." });
      return null;
    },
    [email, refresh, gate],
  );

  // Past the deadline: still to come, or on screen. A new-feature window opens
  // sooner than this one and was pushed away by it seconds later; it waits for
  // this mark to go (hooks/use-announcement-blocked.ts).
  const due = overdue && (checked ? pending : needsSignupVerify(user));
  const mark = due ? <span hidden data-account-setup-due="" /> : null;

  if (!pending) return mark;

  const messageLine = message && (
    <p role={message.tone === "error" ? "alert" : "status"} className={cn("text-[13px]", message.tone === "error" ? "text-destructive" : "text-muted-foreground")}>
      {message.text}
    </p>
  );

  return (
    <>
    {mark}
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !mustFinish) gate?.finish(false);
      }}
    >
      <DialogContent
        showCloseButton={!mustFinish}
        // minmax(0,1fr): the content may shrink to the window, so nothing in it
        // (code boxes, a long email) can push past the edge on a 360px phone.
        className="grid-cols-[minmax(0,1fr)] sm:max-w-md max-sm:gap-5 max-sm:px-5"
        onEscapeKeyDown={(e) => mustFinish && e.preventDefault()}
        // Only the cross and Esc close it: a stray tap outside would lose the save being waited for.
        onPointerDownOutside={(e) => e.preventDefault()}
        onInteractOutside={(e) => e.preventDefault()}
        data-testid="verify-account-dialog"
      >
        <DialogHeader className="pr-8">
          <DialogTitle className="text-xl">Verify and secure your account</DialogTitle>
          <DialogDescription>{gate ? WHY[gate.what] : "Please finish these two steps to keep using your portal."}</DialogDescription>
        </DialogHeader>
        <Part n={1} title="Confirm your email" state={stage === "password" ? "done" : "now"} note={stage === "password" ? email : undefined}>
          {stage === "email" ? (
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                void changeEmail();
              }}
            >
              <div className="space-y-1.5">
                <Label htmlFor="verify-new-email">Your correct email</Label>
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
                <p className="text-[13px] text-muted-foreground">We&apos;ll change your account to it and send the code there.</p>
              </div>
              {messageLine}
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
          ) : (
            <div className="space-y-4">
              <p className="text-[13px] text-muted-foreground">
                {sending ? "Sending a 6-digit code to" : "Enter the 6-digit code we sent to"}
                <span className="block font-medium text-foreground [overflow-wrap:anywhere]">{email}</span>
              </p>
              <CodeInput id="verify-code" className="max-w-none [&>div]:max-w-none" value={code} onChange={setCode} onComplete={(v) => void verify(v)} disabled={busy} autoFocus />
              {messageLine}
              <Button className="min-h-11 w-full" onClick={() => void verify(code)} disabled={busy || code.trim().length !== 6}>
                {busy && <Loader2 className="animate-spin" aria-hidden />}
                {busy ? "Checking…" : "Verify"}
              </Button>
              {/* Under the button's two ends: ask again on the left, fix the address on the right. */}
              <div className="-my-2 flex flex-wrap items-center justify-between gap-x-4 text-[13px]">
                <button
                  type="button"
                  onClick={() => void resend()}
                  disabled={busy || sending || cooldown > 0}
                  className="min-h-11 font-medium tabular-nums text-foreground underline-offset-2 hover:underline disabled:cursor-default disabled:text-muted-foreground disabled:no-underline"
                >
                  {sending ? "Sending…" : cooldown > 0 ? `Resend in ${cooldown}s` : "Send a new code"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStage("email");
                    setMessage(null);
                  }}
                  disabled={busy || sending}
                  className="min-h-11 font-medium text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
                >
                  Wrong email?
                </button>
              </div>
            </div>
          )}
        </Part>
        <div aria-hidden className="-my-1 h-px bg-border" />
        <Part n={2} title="Choose a password" state={stage === "password" ? "now" : "next"} note="So you can sign in from any device.">
          <PasswordChangePanelV2 required submitLabel={gate ? SAVE_LABEL[gate.what] : "Save password"} onSubmit={savePassword} onCancel={() => undefined} />
        </Part>
      </DialogContent>
    </Dialog>
    </>
  );
}
