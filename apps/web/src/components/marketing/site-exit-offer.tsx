"use client";

/**
 * feat-012 · The exit offer on the main website pages (Bryan's document, item 5).
 *
 * A softer version for cold visitors: "Start your free trial. 20% off your first 3 months", with the
 * same code as the signup's card-step offer, so tracking stays in one place. Shown once per visitor,
 * whichever page they are on (the same "seen" mark as the signup's offer), and never to someone who
 * already has a code, is signed in, or has the signup open.
 *
 * When: on a laptop, the mouse leaving the top of the window after 8 seconds on the page (the usual
 * exit intent). Phones have no reliable exit signal outside the signup, so they are not interrupted.
 * Accepting keeps the code in the referral cookie and opens the signup; the card step applies it.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";

import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { captureSignup } from "@/lib/analytics";
import { openSignup } from "@/lib/open-signup";
import { readReferralCodeFromDocument, writeReferralCodeInDocument } from "@/lib/referral-cookie";
import { useCurrentOffer } from "@/lib/use-current-offer";
import { EXIT_OFFER_CODE, isExitIntent, isPhoneLike, readExitOfferSeen, writeExitOfferSeen } from "@/components/onboarding/exit-offer";

const MIN_TIME_ON_PAGE_MS = 8_000;
const SIGNUP_OPEN_KEY = "d247.signup.openPlan";

/** Signed in to Drive247 in this browser (a Supabase session is saved): they have an account already. */
function hasSession(): boolean {
  try {
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i) ?? "";
      if (k.startsWith("sb-") && k.endsWith("-auth-token")) return true;
    }
  } catch {
    /* storage blocked */
  }
  return false;
}

function signupOpen(): boolean {
  try {
    return Boolean(window.sessionStorage.getItem(SIGNUP_OPEN_KEY));
  } catch {
    return false;
  }
}

export function SiteExitOffer() {
  const pathname = usePathname();
  const offer = useCurrentOffer();
  const [open, setOpen] = useState(false);
  const arrivedAt = useRef(Date.now());
  const code = offer.leaveOfferCode ?? EXIT_OFFER_CODE;
  const terms = offer.leaveOffer ? `${offer.leaveOffer.discountText} ${offer.leaveOffer.durationText}` : "20% off your first 3 months";
  const props = useCallback(() => ({ surface: "site", page: pathname ?? "/", code }), [pathname, code]);

  useEffect(() => {
    arrivedAt.current = Date.now();
  }, [pathname]);

  useEffect(() => {
    // A running campaign already puts its code on every signup: nothing to offer.
    if (offer.campaign) return;
    if (isPhoneLike(window)) return;
    const onLeave = (e: MouseEvent) => {
      if (!isExitIntent({ clientY: e.clientY, relatedTarget: e.relatedTarget })) return;
      if (Date.now() - arrivedAt.current < MIN_TIME_ON_PAGE_MS) return;
      if (readExitOfferSeen() || readReferralCodeFromDocument() || hasSession() || signupOpen()) return;
      writeExitOfferSeen();
      setOpen(true);
      captureSignup("exit_offer_shown", { ...props(), trigger: "exit_intent" });
    };
    document.addEventListener("mouseout", onLeave);
    return () => document.removeEventListener("mouseout", onLeave);
  }, [offer.campaign, props]);

  const accept = () => {
    captureSignup("exit_offer_accepted", props());
    writeReferralCodeInDocument(code);
    setOpen(false);
    openSignup();
  };
  const dismiss = () => {
    captureSignup("exit_offer_dismissed", props());
    setOpen(false);
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) dismiss(); }}>
      <DialogContent className="max-w-md text-center">
        <DialogTitle className="text-2xl font-semibold tracking-tight">Start your free trial</DialogTitle>
        <DialogDescription className="text-base">
          Try Drive247 free, and get <strong>{terms}</strong> when you sign up today. No commitment.
        </DialogDescription>
        <div className="mt-2 flex flex-col gap-2">
          <Button size="lg" onClick={accept}>Start my free trial</Button>
          <Button size="lg" variant="ghost" onClick={dismiss}>No thanks</Button>
        </div>
        <p className="text-xs text-muted-foreground">Code {code} is applied for you at the card step.</p>
      </DialogContent>
    </Dialog>
  );
}
