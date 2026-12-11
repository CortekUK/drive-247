"use client";

import { useState } from "react";
import { Check, Copy, Loader2, Mail } from "lucide-react";

import { captureSignup } from "@/lib/analytics";
import {
  browserName,
  copyText,
  externalBrowserLink,
  phonePlatform,
  showInAddressBar,
  walletName,
  type PhonePlatform,
} from "@/lib/open-in-browser";
import { cn } from "@/lib/utils";

import { useOnboardingShell } from "./onboarding-provider";
import { SIGNUP_ENTER, SIGNUP_HIT, SIGNUP_QUIET } from "./signup-ui";

type State = "idle" | "making" | "opened" | "failed";
type EmailState = "idle" | "sending" | "sent" | "failed";

/**
 * "Pay with Apple Pay in Safari", on the card step, only inside the Facebook,
 * Instagram, Messenger or TikTok app (Neema, 2026-11-26: "We are losing
 * customers there"). Those apps open links in their own browser, where Apple
 * Pay and Google Pay never show. One tap makes a 2-hour link to this signup and
 * asks the phone to open it in Safari (Chrome on Android), where they land back
 * on this step, signed in, with the wallet button. Since 11 Dec it is a quiet
 * line at the foot of the step: the card form and "Skip for now" above it are
 * the way forward inside the app.
 *
 * Opening another browser is up to the app, so when the phone stays put the
 * panel shows how to do it from the app's own menu (which opens the address on
 * screen, so the link is put there first) and offers to copy the link.
 */
export function OpenInBrowserPanel() {
  const { inAppBrowser, makeBrowserHandoffLink, sendFinishLaterLink } = useOnboardingShell();
  // `inAppBrowser` is only set after mount (the server has no user agent), so
  // reading the platform here never differs between server and browser.
  const platform: PhonePlatform = inAppBrowser ? phonePlatform() : "other";

  const [state, setState] = useState<State>("idle");
  const [link, setLink] = useState<string | null>(null);
  const [copied, setCopied] = useState<boolean | null>(null);
  const [emailState, setEmailState] = useState<EmailState>("idle");

  const browser = browserName(platform);
  const wallet = walletName(platform);

  async function open() {
    setState("making");
    setCopied(null);
    captureSignup("browser_handoff_tapped", { app: inAppBrowser, platform });
    const made = link ?? (await makeBrowserHandoffLink());
    if (!made) {
      setState("failed");
      return;
    }
    setLink(made);
    showInAddressBar(made);
    // The menu steps show at once: someone whose phone switched to the other
    // browser never sees them, and someone whose app kept the link needs them.
    setState("opened");
    window.location.href = externalBrowserLink(made, platform);
  }

  /*
   * New Year brief (1 Dec 2026): people stopped at this step inside the
   * Facebook app after Black Friday. Some can't switch browsers at all, so they
   * can email themselves the same 7-day "finish later" link (it carries the
   * running campaign's code) and finish in Safari or on their computer.
   */
  async function emailLink() {
    setEmailState("sending");
    captureSignup("finish_later_requested", { surface: "in_app_browser", app: inAppBrowser, platform });
    setEmailState((await sendFinishLaterLink()) ? "sent" : "failed");
  }

  async function copy() {
    if (!link) return;
    setCopied(await copyText(link));
  }

  const menuSteps =
    platform === "android"
      ? `If ${browser} did not open, tap ⋮ at the top right, then Open in Chrome.`
      : `If ${browser} did not open, tap ••• at the top right, then Open in external browser.`;

  if (!inAppBrowser || platform === "other") return null;

  /*
   * Neema, 11 Dec 2026: Christina tapped the big "Open in Safari" button inside
   * the Facebook app and her signup never finished. Most Meta ad traffic is in
   * those apps, so the step is now finished where it is: the card form and
   * "Skip for now" do the work, and this is one quiet line at the foot of the
   * step for anyone who would rather use Apple Pay. Never the only way forward.
   */
  const link_ = cn(SIGNUP_HIT, "font-medium text-indigo-600 underline underline-offset-4 disabled:opacity-60 dark:text-indigo-400");
  return (
    <div className={cn("text-center text-xs leading-relaxed text-muted-foreground", SIGNUP_ENTER)} data-testid="open-in-browser">
      <p>
        Prefer {wallet}? It only works in {browser}.{" "}
        <button type="button" onClick={() => void open()} disabled={state === "making"} className={link_} data-testid="open-in-browser-button">
          {state === "making" ? <Loader2 className="inline size-3 animate-spin" aria-label="Opening" /> : `Open in ${browser}`}
        </button>
      </p>

      {state === "failed" && (
        <p className={cn("mt-1.5 text-amber-700 dark:text-amber-400", SIGNUP_ENTER)} role="status">
          We couldn&apos;t open {browser} just now. You can finish right here.
        </p>
      )}

      {state === "opened" && link && (
        <div className={cn("mt-1.5 space-y-1", SIGNUP_ENTER)}>
          <p>{menuSteps}</p>
          <button type="button" onClick={() => void copy()} className={cn(SIGNUP_QUIET, SIGNUP_HIT, "inline-flex items-center gap-1.5 text-xs underline")}>
            {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
            {copied ? `Copied. Paste it into ${browser}.` : "Copy the link instead"}
          </button>
          {copied === false && <p>Copying is blocked here. Use the menu steps above instead.</p>}
        </div>
      )}

      <p className="mt-1.5">
        {emailState === "sent" ? (
          <span className={SIGNUP_ENTER} role="status" data-testid="in-app-email-sent">
            Sent. Open the email in {browser} or on your computer to finish.
          </span>
        ) : (
          <button type="button" onClick={() => void emailLink()} disabled={emailState === "sending"} className={link_} data-testid="in-app-email-link">
            {emailState === "sending" ? <Loader2 className="inline size-3 animate-spin" aria-label="Sending" /> : <Mail className="mr-1 inline size-3" aria-hidden />}
            Email me a link to finish later
          </button>
        )}
      </p>
      {emailState === "failed" && (
        <p className="mt-1 text-amber-700 dark:text-amber-400" role="status">
          We couldn&apos;t send that just now. Please try again.
        </p>
      )}
    </div>
  );
}
