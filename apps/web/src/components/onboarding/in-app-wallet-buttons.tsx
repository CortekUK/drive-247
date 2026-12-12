"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2 } from "lucide-react";

import { captureSignup } from "@/lib/analytics";
import { chromeLink, externalBrowserLink, phonePlatform, showInAddressBar, type PhonePlatform } from "@/lib/open-in-browser";
import { cn } from "@/lib/utils";

import { useOnboarding, useOnboardingShell } from "./onboarding-provider";
import { SIGNUP_ENTER } from "./signup-ui";
import { APPLE_LOGO } from "./wallet-marks";

type Wallet = "apple" | "google";

/**
 * The link for the other browser, made while the choice is on screen, so a tap opens it at once
 * instead of after a trip to the server (3 s in the 12 Dec recording). Kept across "Pay with card"
 * and Back; made again for another account or code, or when it nears the end of its 2 hours.
 */
let ready: { key: string; at: number; link: string } | null = null;
let making: { key: string; promise: Promise<string | null> } | null = null;
const LINK_GOOD_FOR_MS = 90 * 60 * 1000;

function readyLink(key: string): string | null {
  return ready && ready.key === key && Date.now() - ready.at < LINK_GOOD_FOR_MS ? ready.link : null;
}

function makeLink(key: string, mint: () => Promise<string | null>): Promise<string | null> {
  if (making?.key === key) return making.promise;
  const promise = mint().then((link) => {
    if (link) ready = { key, at: Date.now(), link };
    if (making?.promise === promise) making = null;
    return link;
  });
  making = { key, promise };
  return promise;
}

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
  const { state } = useOnboarding();
  const { inAppBrowser, makeBrowserHandoffLink } = useOnboardingShell();
  const platform: PhonePlatform = inAppBrowser ? phonePlatform() : "other";
  const [opening, setOpening] = useState<Wallet | null>(null);
  const [stayed, setStayed] = useState<Wallet | null>(null);
  const [failed, setFailed] = useState(false);

  const linkKey = `${state.account?.email ?? ""}|${state.payment.promo?.displayCode ?? ""}`;
  const getLink = useCallback(
    async () => readyLink(linkKey) ?? (await makeLink(linkKey, makeBrowserHandoffLink)),
    [linkKey, makeBrowserHandoffLink],
  );
  // Once the card step is ready, so the link carries the code that is on it.
  const wanted = Boolean(inAppBrowser) && platform !== "other" && Boolean(state.payment.clientSecret);
  useEffect(() => {
    if (wanted) void getLink();
  }, [wanted, getLink]);

  if (!inAppBrowser || platform === "other") return null;
  const wallets: Wallet[] = platform === "ios" ? ["apple", "google"] : ["google"];

  async function open(wallet: Wallet) {
    setOpening(wallet);
    setFailed(false);
    captureSignup("card_step_wallet_handoff", { wallet, app: inAppBrowser, platform });
    // Ready already: no wait, and the app still counts the opening as this tap.
    const link = readyLink(linkKey) ?? (await getLink());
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
      {/* One wallet per row, full width (12 Dec review). */}
      <div className="grid grid-cols-1 gap-3">
        {wallets.map((wallet) => (
          <button
            key={wallet}
            type="button"
            onClick={() => void open(wallet)}
            disabled={opening !== null}
            aria-label={wallet === "apple" ? "Pay with Apple Pay in Safari" : "Pay with Google Pay in Chrome"}
            // Apple Pay black, as Apple draws it; Google Pay white with Google's coloured G, its light
            // button (11 Dec review: the black looked like Apple's on an Android phone).
            className={cn(
              "flex h-12 items-center justify-center rounded-xl transition-[transform,opacity,background-color] duration-150 ease-out focus-visible:ring-[3px] focus-visible:ring-indigo-500/40 focus-visible:outline-none active:translate-y-px disabled:opacity-70 motion-reduce:transition-none",
              wallet === "apple"
                ? "bg-black text-white hover:opacity-90"
                : "border border-[#dadce0] bg-white text-[#3c4043] hover:bg-[#f8f9fa]",
            )}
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
              <span className="flex items-center gap-1.5 text-[20px] leading-none font-medium" aria-hidden>
                <GoogleG className="size-[20px]" />
                Pay
              </span>
            )}
          </button>
        ))}
      </div>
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

/** Google's four-colour G, as on its light Google Pay button. */
function GoogleG({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className}>
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
    </svg>
  );
}
