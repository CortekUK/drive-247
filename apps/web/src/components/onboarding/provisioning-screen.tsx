"use client";

import { useEffect, useRef, useState } from "react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { MessageSquare, Pencil, RotateCcw, TriangleAlert, X } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { straightToDashboard } from "@/lib/portal-warm";
import { cn } from "@/lib/utils";

import { forgetOpenSignup, useOnboarding } from "./onboarding-provider";
import { TenantIdentityFields } from "./tenant-identity-fields";
import {
  SignupWaitScreen,
  SignupWash,
  SIGNUP_PRIMARY,
  SIGNUP_QUIET,
  SIGNUP_TITLE,
} from "./signup-ui";
import {
  MILESTONE_COPY,
  PROVISION_MILESTONES,
  RECOVERABLE_PROVISION_CODES,
  SIGNUP_ERROR_COPY,
} from "./onboarding-types";

/** §5 row 16 — the only honest thing to say when the money moved and the build did not. */
const PAID_FAILURE_COPY =
  "Your payment went through and your subscription is active — nothing was charged twice. We just couldn't finish building your portal. Try again, or talk to us and we'll finish it for you.";

/**
 * ONE SCREEN, THREE SHORT LINES (Neema and Ghulam, 24 Dec): the logo, and one
 * line under it that changes. It is up from the start of the trial until the
 * portal, whose own first screen is the same logo with the same last line
 * (portal logo-loader.tsx), so nothing seems to load twice. The eight step
 * screens and Bryan's offer are gone: they cost signups.
 */
const TRIAL_LINE = "Starting your free trial…";
const BUILDING_LINE = "Building your portal…";
const LAST_LINE = "Opening your portal…";

/** A breath once the portal is ready, so the trial is counted before the page changes. */
const DONE_HOLD_MS = 150;

const UNPAID_FAILURE_COPY =
  "We couldn't finish building your portal. Try again, or talk to us and we'll finish it for you.";

/**
 * Reference-counted body scroll lock.
 *
 * The naive version — capture `document.body.style.overflow` in the effect and
 * restore it in the cleanup — is wrong under React 19 StrictMode: the second
 * mount captures the value the FIRST mount already set ("hidden"), so the final
 * unmount "restores" a locked page. Counting mounts and remembering the value
 * only at the 0 -> 1 transition makes the double-invoke a no-op.
 */
let bodyLockCount = 0;
let bodyOverflowBeforeLock = "";

function lockBodyScroll(): () => void {
  if (bodyLockCount === 0) {
    bodyOverflowBeforeLock = document.body.style.overflow;
    document.body.style.overflow = "hidden";
  }
  bodyLockCount += 1;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    bodyLockCount -= 1;
    if (bodyLockCount === 0) document.body.style.overflow = bodyOverflowBeforeLock;
  };
}

export function ProvisioningScreen() {
  const { state, requestClose, retryProvision, updateBusiness, checkSlug } =
    useOnboarding();
  const { provisioning, result, business, account, payment } = state;
  const { completed, phase, failure } = provisioning;

  /**
   * The inline fix panel, replacing the old "Edit details" button that sent the
   * operator back to a business step which no longer exists.
   *
   * Every code in `RECOVERABLE_PROVISION_CODES` is about one of the three fields
   * this renders — a taken or reserved web address, a malformed one, a company
   * name that failed validation, or an unticked terms box — so the fix is
   * offered where the failure appeared rather than by unwinding a paid signup
   * back through the dialog.
   */
  const [fixing, setFixing] = useState(false);

  const succeeded = phase === "succeeded" || (state.step === "done" && result !== null);
  const failed = phase === "failed" && !succeeded;
  const line = succeeded ? LAST_LINE : state.step === "payment" ? TRIAL_LINE : BUILDING_LINE;

  /**
   * A full-screen takeover that leaves the page scrollable behind it lets the
   * user scroll away from the only UI they have.
   *
   * Radix's own scroll lock lives on `Dialog.Overlay`, which this screen does
   * not render (the content itself is opaque and covers the viewport), so the
   * lock stays hand-rolled here.
   */
  useEffect(() => lockBodyScroll(), []);

  const containerRef = useRef<HTMLDivElement>(null);

  const companyName = result?.companyName || business.companyName || "your portal";
  // The step a failed build stopped on, for its heading.
  const stuckOn = PROVISION_MILESTONES[completed.length] ?? null;

  const recoverable = failure ? RECOVERABLE_PROVISION_CODES.includes(failure.code) : false;
  const isWatchdog = Boolean(failure?.detail?.watchdog);

  const failureCopy = failure
    ? isWatchdog
      ? "This is taking longer than it should."
      : recoverable
        ? SIGNUP_ERROR_COPY[failure.code]
        : payment.paid
          ? PAID_FAILURE_COPY
          : UNPAID_FAILURE_COPY
    : "";

  const email = account?.email ?? "";
  const portalHref = result
    ? (result.portalSignInUrl
      ? straightToDashboard(result.portalSignInUrl)
      : (email
        ? `${result.portalUrl}/login?email=${encodeURIComponent(email)}`
        : `${result.portalUrl}/login`))
    : "";

  // Ready: straight into the portal. Bryan's call is offered there, in the tour.
  const finished = succeeded && result !== null;
  useEffect(() => {
    if (!finished || !portalHref) return;
    // The portal is a new address for this browser: connect while we wait.
    if (result) {
      const link = document.createElement("link");
      link.rel = "preconnect";
      link.href = result.portalUrl;
      document.head.appendChild(link);
    }
    const t = window.setTimeout(() => {
      forgetOpenSignup();
      window.location.assign(portalHref);
    }, DONE_HOLD_MS);
    // Back from the portal can bring this page back exactly as it was left, on
    // "Almost ready…" for ever: load the landing page afresh instead.
    const onShow = (e: PageTransitionEvent) => {
      if (e.persisted) window.location.reload();
    };
    window.addEventListener("pageshow", onShow);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("pageshow", onShow);
    };
  }, [finished, portalHref, result]);

  return (
    /*
      A real Radix dialog rather than a hand-rolled `role="dialog"` div.
      `aria-modal="true"` is a promise that the rest of the document is inert,
      and the only way to keep that promise is to have something actually trap
      focus and hide the background: Radix's modal Content gives us a trapped
      FocusScope plus `aria-hidden` on everything else, portalled out of the
      page. Without it the first Tab press landed on the site header behind the
      overlay — invisible, but focusable, and one Enter away from navigating
      out of a half-written tenant.
    */
    <DialogPrimitive.Root
      open
      onOpenChange={(next) => {
        // Escape and outside-dismiss both arrive here. The provider is the
        // authority on whether leaving is allowed — it refuses outright while
        // the server is mid-write.
        if (!next) requestClose();
      }}
    >
      <DialogPrimitive.Portal>
        <DialogPrimitive.Content
          ref={containerRef}
          // This screen has no description element; without the override Radix
          // points aria-describedby at an id that is never rendered.
          aria-describedby={undefined}
          // Focus the takeover itself, not its first tabbable child. On the
          // running state there IS no child to focus, and on the terminal
          // states the first one is the small "Close" icon — landing there
          // announces "Close button" instead of the dialog and its heading.
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            containerRef.current?.focus();
          }}
          onEscapeKeyDown={(e) => {
            // While work is in flight, or on the way into the portal, there is
            // deliberately no way out at all.
            if (!failed) e.preventDefault();
          }}
          // The content covers the whole viewport, so there is no "outside" to
          // click — but a stray pointer/focus event must never dismiss it.
          onInteractOutside={(e) => e.preventDefault()}
          // Hides the landing page underneath (globals.css). The first is the
          // form's own marker: carrying it too means the page behind does not
          // have to be hidden all over again, which froze a phone for a second.
          data-signup-overlay=""
          data-signup-build=""
          /*
            `items-start` + `my-auto` on the child, not `items-center`:
            `align-items: center` on a scroll container pushes overflow past the
            START edge, which no browser lets you scroll back to. Auto margins
            centre the child while there is free space and collapse to zero when
            there is not, so a tall failure panel on a small phone stays
            reachable.
          */
          className="fixed inset-0 z-[300] overflow-y-auto bg-white outline-none animate-in fade-in-0 duration-300 motion-reduce:animate-none dark:bg-[#0e0e14] [&_button:not(:disabled)]:cursor-pointer [&_a[href]]:cursor-pointer [&_[role=checkbox]:not(:disabled)]:cursor-pointer"
        >
          {/* The same wash the signup screens wear, so the hand-off is seamless. */}
          <SignupWash />

          {failed && (
            <button
              type="button"
              onClick={requestClose}
              aria-label="Close"
              className="absolute top-4 right-5 z-10 flex size-9 items-center justify-center rounded-full text-muted-foreground transition-colors duration-200 ease-out max-sm:top-2 max-sm:right-3 max-sm:size-11 hover:bg-zinc-100 hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none motion-reduce:transition-none sm:right-8 dark:hover:bg-white/10"
            >
              <X className="h-4 w-4" />
            </button>
          )}

          {failed ? (
          <div className="relative flex min-h-full w-full flex-col px-6 pt-14 sm:px-10 sm:pt-16 lg:px-12 [@media(max-height:760px)]:pt-10">
            <div className="flex flex-1 flex-col items-center justify-center pb-6 text-center">
              <DialogPrimitive.Title asChild>
                <h1 className={cn(SIGNUP_TITLE, "signup-rise mx-auto max-w-[22ch]")}>
                  {stuckOn ? `Stuck on: ${MILESTONE_COPY[stuckOn].running.toLowerCase()}` : `Building ${companyName}`}
                </h1>
              </DialogPrimitive.Title>

              {failure && (
                <div className="mx-auto mt-8 w-full max-w-[34rem] text-left animate-in fade-in-0 slide-in-from-bottom-3 duration-200 ease-out motion-reduce:animate-none">
                  <Alert variant="destructive" className="rounded-2xl">
                    <TriangleAlert />
                    <AlertTitle>We couldn&apos;t finish setting up your portal</AlertTitle>
                    <AlertDescription className="text-red-600 dark:text-red-400">
                      {failureCopy}
                    </AlertDescription>
                  </Alert>

                  <div className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-3">
                    <Button onClick={() => void retryProvision()} className={SIGNUP_PRIMARY}>
                      <RotateCcw className="h-4 w-4" />
                      Try again
                    </Button>
                    {recoverable && !fixing && (
                      <button type="button" onClick={() => setFixing(true)} className={cn(SIGNUP_QUIET, "flex items-center gap-1.5")}>
                        <Pencil className="h-3.5 w-3.5" />
                        Edit details
                      </button>
                    )}
                    <a href="mailto:support@drive-247.com" className={cn(SIGNUP_QUIET, "flex items-center gap-1.5")}>
                      <MessageSquare className="h-3.5 w-3.5" />
                      Email support
                    </a>
                  </div>

                  {recoverable && fixing && (
                    <div className="mt-10 grid grid-cols-1 gap-x-10 gap-y-6 animate-in fade-in-0 slide-in-from-bottom-3 duration-200 ease-out sm:grid-cols-2 motion-reduce:animate-none">
                      <TenantIdentityFields
                        value={business}
                        // Always editable here: this panel only renders inside
                        // the `failed` branch, so nothing is in flight.
                        busy={false}
                        // The provision's own failure is already rendered in
                        // the alert above; painting it under a field as well
                        // would say the same thing twice.
                        errors={{}}
                        onChange={updateBusiness}
                        onClearError={() => {}}
                        onCheckSlug={checkSlug}
                        autoFocusCompanyName
                      />
                      <p className="text-xs text-muted-foreground sm:col-span-2">
                        Nothing is charged again — your subscription is already
                        active.
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>

          </div>
          ) : (
            <>
              <DialogPrimitive.Title className="sr-only">Setting up your portal</DialogPrimitive.Title>
              <SignupWaitScreen label={line} />
            </>
          )}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
