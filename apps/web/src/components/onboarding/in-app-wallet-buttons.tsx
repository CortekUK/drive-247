"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";

import { captureSignup } from "@/lib/analytics";
import { chromeLink, externalBrowserLink, phonePlatform, showInAddressBar, type PhonePlatform } from "@/lib/open-in-browser";
import { cn } from "@/lib/utils";

import { useOnboardingShell } from "./onboarding-provider";
import { SIGNUP_ENTER } from "./signup-ui";
import { APPLE_LOGO, GOOGLE_PAY_MARK } from "./wallet-marks";

type Wallet = "apple" | "google";

/**
 * Apple Pay and Google Pay on the card step inside the Facebook / Instagram app (Ghulam, 11 Dec
 * 2026). Those apps' browsers never show a wallet, so these look like the wallet buttons people
 * know, and a tap opens this same signup in the browser that has the wallet: Apple Pay in Safari,
 * Google Pay in Chrome. They land back on the card step, signed in, where the real button is.
 *
 * Apple Pay only exists on an iPhone, so Android shows Google Pay alone. Opening another browser
 * is up to the app; when the phone stays put, one line says how to do it from the app's menu.
 */
export function InAppWalletButtons() {
  const { inAppBrowser, makeBrowserHandoffLink } = useOnboardingShell();
  const platform: PhonePlatform = inAppBrowser ? phonePlatform() : "other";
  const [opening, setOpening] = useState<Wallet | null>(null);
  const [stayed, setStayed] = useState<Wallet | null>(null);
  const [failed, setFailed] = useState(false);

  if (!inAppBrowser || platform === "other") return null;
  const wallets: Wallet[] = platform === "ios" ? ["apple", "google"] : ["google"];

  async function open(wallet: Wallet) {
    setOpening(wallet);
    setFailed(false);
    captureSignup("card_step_wallet_handoff", { wallet, app: inAppBrowser, platform });
    const link = await makeBrowserHandoffLink();
    setOpening(null);
    if (!link) {
      setFailed(true);
      return;
    }
    showInAddressBar(link);
    setStayed(wallet);
    window.location.assign(wallet === "apple" ? externalBrowserLink(link, "ios") : chromeLink(link, platform));
  }

  const browser = (wallet: Wallet) => (wallet === "apple" ? "Safari" : "Chrome");
  const menu =
    platform === "android" ? "tap ⋮ at the top right, then Open in Chrome" : "tap ••• at the top right, then Open in external browser";

  return (
    <div data-testid="in-app-wallets">
      <div className={cn("grid gap-3", wallets.length > 1 ? "grid-cols-2" : "grid-cols-1")}>
        {wallets.map((wallet) => (
          <button
            key={wallet}
            type="button"
            onClick={() => void open(wallet)}
            disabled={opening !== null}
            aria-label={wallet === "apple" ? "Pay with Apple Pay in Safari" : "Pay with Google Pay in Chrome"}
            className="flex h-12 items-center justify-center rounded-xl bg-black text-white transition-[transform,opacity] duration-150 ease-out hover:opacity-90 focus-visible:ring-[3px] focus-visible:ring-indigo-500/40 focus-visible:outline-none active:translate-y-px disabled:opacity-70 motion-reduce:transition-none dark:bg-white dark:text-black"
            data-testid={`wallet-${wallet}`}
          >
            {opening === wallet ? (
              <Loader2 className="size-5 animate-spin" aria-hidden />
            ) : wallet === "apple" ? (
              <span className="flex items-center gap-[3px] text-[21px] leading-none font-medium tracking-tight" aria-hidden>
                <svg viewBox="0 0 24 24" className="-mt-1 size-[21px]" fill="currentColor">
                  <path d={APPLE_LOGO} />
                </svg>
                Pay
              </span>
            ) : (
              <svg viewBox="0 0 24 24" className="h-11 w-11" fill="currentColor" aria-hidden>
                <path d={GOOGLE_PAY_MARK} />
              </svg>
            )}
          </button>
        ))}
      </div>
      {!stayed && !failed && (
        <p className="mt-2 text-center text-[11px] text-muted-foreground" data-testid="wallet-caption">
          {wallets.length > 1 ? "Apple Pay opens Safari · Google Pay opens Chrome" : "Google Pay opens Chrome"}
        </p>
      )}
      {stayed && (
        <p className={cn("mt-2 text-center text-xs leading-relaxed text-muted-foreground", SIGNUP_ENTER)} role="status">
          If {browser(stayed)} did not open, {menu}.
        </p>
      )}
      {failed && (
        <p className={cn("mt-2 text-center text-xs leading-relaxed text-amber-700 dark:text-amber-400", SIGNUP_ENTER)} role="status">
          That didn&apos;t open just now. You can pay by card right here.
        </p>
      )}
    </div>
  );
}
