"use client";

/**
 * Drive247 V2, offered to a company on v1 (Ghulam, 19 Dec 2026): a strip across
 * the top of every page that cannot be closed, and a dialog of four slides, the
 * last one with the company's own v2 links. The dialog opens by itself on every
 * sign-in and every 24 hours after that, and from the strip's "View details" at
 * any time.
 *
 * Both are in DRIVE's colors, not the company's: this is us talking. The slides
 * follow the portal's standard for them (integrations/_panels/_screens.tsx): a
 * picture, a headline and a line or two, Back left, Next right, nothing scrolls.
 *
 * Who sees it and when is lib/v2-invite.ts. Nothing is written to the database:
 * the last time it was shown is kept in the browser, per person.
 *
 * The strip is `position: fixed` like the system announcement bar, and for the
 * same reason (sticky does not pin on v1). It leaves its own room with a spacer,
 * and publishes `html[data-v2-strip]` + `--v2-strip-h`, which global.css uses to
 * move the fixed sidebar, and that bar when there is one, down by its height.
 */

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, ArrowUpRight, Check, Copy } from "lucide-react";

import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { BookingArt, FeedbackArt, MeetArt, PortalArt, WebsiteArt } from "@/components/v2-invite/scenes";
import { useTenant } from "@/contexts/TenantContext";
import { useAnnouncementBlocked } from "@/hooks/use-announcement-blocked";
import { parseV2InviteSeen, seesV2Invite, v2InviteDue, v2InviteKey, v2InviteLinks, type V2InviteSeen } from "@/lib/v2-invite";
import { cn } from "@/lib/utils";
import { usePortalExperience } from "@/lib/v2-context";
import { useAuthStore } from "@/stores/auth-store";

/** Nothing else may have been on screen for this long before it opens by itself. */
const QUIET_MS = 1200;
/**
 * Closing it counts as shown, and so does having it up for this long. Opening
 * alone does not: a page that is being left opens it for a blink while the next
 * one loads, and the person would not see it again for 24 hours.
 */
const SEEN_AFTER_MS = 3000;
/** How often a tab that stays open checks whether the 24 hours are over. */
const CHECK_MS = 60_000;

const useIsomorphicLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** Drive's indigo (the v2 default), for the pictures and everything else in here that reads `--primary`. */
const DRIVE_COLORS =
  "[--primary:248_68%_51%] [--primary-foreground:0_0%_100%] dark:[--v2-link:248_90%_78%] dark:[--card:248_24%_14%] dark:[--background:248_30%_10%]";
const INK = "text-[#15122E] dark:text-white";
const SOFT_INK = "text-[#5A5674] dark:text-white/70";
const FOCUS = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#442DD7] focus-visible:ring-offset-2 dark:focus-visible:ring-[#B4A9FF] dark:focus-visible:ring-offset-[#14112A]";
const PILL = cn("inline-flex h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-5 text-sm font-semibold transition-colors duration-200 motion-reduce:transition-none", FOCUS);
const PILL_MAIN = cn(PILL, "bg-[#442DD7] text-white hover:bg-[#3721BC]");
const PILL_QUIET = cn(PILL, "px-4 text-[#442DD7] hover:bg-[#ECE8FF] dark:text-[#C9C1FF] dark:hover:bg-white/10");

const SLIDES: readonly { art: React.ComponentType<{ className?: string }> | null; title: string; text: string; note?: string }[] = [
  {
    art: MeetArt,
    title: "Meet Drive247 V2",
    text: "Our best Drive247 yet, already in your branding and with your cars and customers in it. You're one of the first to get it, so go in and play around.",
  },
  {
    art: BookingArt,
    title: "Booked in two screens",
    text: "Your customers choose a car, then pay. Their account makes itself, and the next time they book they don't verify again.",
  },
  {
    art: FeedbackArt,
    title: "Your feedback shapes it",
    text: "V2 is in beta, so tell us everything. Click Feedback at the top of any page in V2, next to Help. We read every message and really appreciate it.",
  },
  {
    art: null,
    title: "Your V2 is ready",
    text: "Same email and password as today. It's your live account, so bookings and payments there are real.",
    note: "Your current portal keeps working. There's no rush, and we'll tell you well before anything changes.",
  },
];
const LAST = SLIDES.length - 1;

export function V2Invite({ showGate, suppressed = false }: {
  /** The subscription paywall is up: it owns the screen. */
  showGate: boolean;
  /** A payment is due, or this is the page to pay on: the dialog does not open by itself. */
  suppressed?: boolean;
}) {
  const { tenant } = useTenant();
  const { onV2 } = usePortalExperience();
  const appUserId = useAuthStore((s) => s.appUser?.id ?? null);
  if (!tenant?.slug || !appUserId || !seesV2Invite(tenant.slug, onV2)) return null;
  return <Invite slug={tenant.slug} storeKey={v2InviteKey(tenant.id, appUserId)} showGate={showGate} suppressed={suppressed} />;
}

function Invite({ slug, storeKey, showGate, suppressed }: { slug: string; storeKey: string; showGate: boolean; suppressed: boolean }) {
  const signIn = useAuthStore((s) => s.user?.last_sign_in_at ?? null);
  const [open, setOpen] = useState(false);
  const { system: busy } = useAnnouncementBlocked({ showGate, ownDialogOpen: open });

  // The same record for this page alone, for a browser that cannot keep it:
  // without it, the dialog would come straight back after every close.
  const here = useRef<V2InviteSeen | null>(null);
  const markSeen = useCallback(() => {
    here.current = { at: Date.now(), signIn };
    try {
      window.localStorage.setItem(storeKey, JSON.stringify(here.current));
    } catch {
      // Private window: it opens again on the next page load.
    }
  }, [storeKey, signIn]);

  const visible = open && !showGate;
  useEffect(() => {
    if (!visible) return;
    const timer = window.setTimeout(markSeen, SEEN_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [visible, markSeen]);

  const close = () => {
    markSeen();
    setOpen(false);
  };

  const waiting = open || busy || suppressed || showGate;
  useEffect(() => {
    if (waiting) return;
    const check = () => {
      let raw: string | null = null;
      try {
        raw = window.localStorage.getItem(storeKey);
      } catch {
        raw = null;
      }
      const seen = parseV2InviteSeen(raw) ?? here.current;
      if (document.visibilityState === "visible" && v2InviteDue(seen, signIn, Date.now())) setOpen(true);
    };
    const first = window.setTimeout(check, QUIET_MS);
    const every = window.setInterval(check, CHECK_MS);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(every);
    };
  }, [waiting, storeKey, signIn]);

  return (
    <>
      <Strip onDetails={() => setOpen(true)} />
      <InviteDialog slug={slug} open={visible} onClose={close} />
    </>
  );
}

function Strip({ onDetails }: { onDetails: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(0);

  useIsomorphicLayoutEffect(() => {
    const root = document.documentElement;
    const el = ref.current;
    if (!el) return;
    const publish = () => {
      const measured = Math.ceil(el.getBoundingClientRect().height);
      setHeight(measured);
      root.setAttribute("data-v2-strip", "");
      root.style.setProperty("--v2-strip-h", `${measured}px`);
    };
    publish();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(publish);
    observer?.observe(el);
    return () => {
      observer?.disconnect();
      root.removeAttribute("data-v2-strip");
      root.style.removeProperty("--v2-strip-h");
    };
  }, []);

  return (
    <>
      <div aria-hidden="true" style={{ height }} />
      <div
        ref={ref}
        role="region"
        aria-label="Drive247 V2"
        data-v2-strip-root=""
        className="fixed inset-x-0 top-0 z-[45] border-b border-[#D3CBFF] bg-[#E6E1FF] text-[#2B1C96] dark:border-[#3B3270] dark:bg-[#262048] dark:text-[#D9D3FF]"
      >
        <p className="flex min-h-10 flex-wrap items-center justify-center gap-x-2.5 px-4 py-2 text-center text-[13px] leading-snug sm:text-sm">
          <span>
            <span className="font-semibold">Drive247 V2 is here</span>
            <span className="max-sm:hidden">, already in your branding. Be one of the first to try it.</span>
          </span>
          <button
            type="button"
            onClick={onDetails}
            className={cn("rounded-sm font-semibold text-[#442DD7] underline decoration-[#442DD7]/50 underline-offset-4 transition-colors duration-200 hover:decoration-[#442DD7] motion-reduce:transition-none dark:text-[#B4A9FF] dark:decoration-[#B4A9FF]/60", FOCUS)}
          >
            View details
          </button>
        </p>
      </div>
    </>
  );
}

function InviteDialog({ slug, open, onClose }: { slug: string; open: boolean; onClose: () => void }) {
  const links = v2InviteLinks(slug, typeof window === "undefined" ? "" : window.location.host);
  const [at, setAt] = useState(0);
  const [turn, setTurn] = useState<1 | -1>(1);
  const nextRef = useRef<HTMLButtonElement>(null);
  const lastRef = useRef<HTMLAnchorElement>(null);
  const moved = useRef(false);

  // Every opening starts on the first slide.
  useEffect(() => {
    if (!open) return;
    setAt(0);
    setTurn(1);
  }, [open]);

  const go = (to: number) => {
    const next = Math.max(0, Math.min(LAST, to));
    if (next === at) return;
    moved.current = true;
    setTurn(next > at ? 1 : -1);
    setAt(next);
  };
  // Next and Back come and go with the slide; keep the keyboard on the way forward.
  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    if (document.activeElement === document.body || !document.activeElement?.isConnected) (at === LAST ? lastRef : nextRef).current?.focus();
  }, [at]);

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.key === "ArrowRight") go(at + 1);
    else if (event.key === "ArrowLeft") go(at - 1);
  };

  const slide = SLIDES[at];
  const Art = slide.art;
  const enter = cn(
    "animate-in fade-in-0 duration-200 ease-out motion-reduce:animate-none",
    turn === 1 ? "slide-in-from-right-3" : "slide-in-from-left-3",
  );

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent
        data-testid="v2-invite-dialog"
        className={cn(
          "max-w-[600px] gap-0 overflow-hidden rounded-3xl border-0 bg-white p-0 outline-none focus:outline-none focus-visible:outline-none sm:rounded-3xl dark:bg-[#14112A]",
          DRIVE_COLORS,
          INK,
        )}
        // It opens by itself: never put the keyboard on a button under somebody's typing.
        onOpenAutoFocus={(event) => event.preventDefault()}
        onKeyDown={onKeyDown}
      >
        {/* The stage: Drive's wash, our name, and the picture. */}
        <div className="relative overflow-hidden bg-[#ECE8FF] dark:bg-[#1E1840]">
          <div aria-hidden className="absolute inset-0 bg-[radial-gradient(70%_90%_at_85%_0%,#CFC5FF_0%,transparent_70%),radial-gradient(60%_80%_at_0%_100%,#DCD5FF_0%,transparent_70%)] dark:bg-[radial-gradient(70%_90%_at_85%_0%,#3B2FA0_0%,transparent_70%)]" />
          <div className="relative flex items-center gap-2.5 px-6 pt-5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/drive247-logo-light.png" alt="Drive247" className="h-5 w-auto dark:hidden" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/drive247-logo-dark.png" alt="Drive247" className="hidden h-5 w-auto dark:block" />
            <span className="rounded-full bg-[#442DD7] px-2 py-0.5 text-[11px] font-semibold text-white">V2 beta</span>
          </div>
          <div key={at} className={cn("relative grid h-[216px] place-items-center px-5 pb-4 pt-2 sm:h-[262px] sm:px-6", enter)}>
            {Art ? (
              <Art className="max-w-[440px] max-sm:max-w-[330px]" />
            ) : (
              <div className="grid w-full gap-2 sm:grid-cols-2 sm:gap-3">
                <LinkCard art={PortalArt} name="Your V2 portal" what="For you and your staff" url={links.portal} />
                <LinkCard art={WebsiteArt} name="Your V2 website" what="For your customers" url={links.booking} />
              </div>
            )}
          </div>
        </div>

        {/* Every slide's words are laid out in one cell, unseen, so the dialog keeps one height. */}
        <div className="grid px-6 pt-5 text-center sm:px-10">
          {SLIDES.map((s) => (
            <div key={s.title} aria-hidden className="invisible col-start-1 row-start-1">
              <Words title={s.title} text={s.text} note={s.note} />
            </div>
          ))}
          <div key={at} className={cn("col-start-1 row-start-1", enter)}>
            <DialogTitle className={cn("text-[22px] font-semibold leading-tight tracking-tight", INK)}>{slide.title}</DialogTitle>
            <DialogDescription className={cn("mt-2 text-sm leading-relaxed [text-wrap:balance]", SOFT_INK)}>{slide.text}</DialogDescription>
            {slide.note && <p className={cn("mt-1.5 text-[13px] leading-relaxed [text-wrap:balance]", SOFT_INK)}>{slide.note}</p>}
          </div>
        </div>
        <p className="sr-only" aria-live="polite">{`Slide ${at + 1} of ${SLIDES.length}`}</p>

        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 px-5 pb-5 pt-4 sm:px-6">
          <div className="justify-self-start">
            {at === 0 ? (
              <button type="button" onClick={() => go(LAST)} className={cn(PILL_QUIET, "max-sm:px-2.5 max-sm:text-[13px]")}>
                <span>
                  Skip to <span className="max-sm:hidden">my </span>links
                </span>
              </button>
            ) : (
              <button type="button" onClick={() => go(at - 1)} className={PILL_QUIET}>
                <ArrowLeft className="size-4" aria-hidden />
                Back
              </button>
            )}
          </div>
          <div className="flex items-center">
            {SLIDES.map((s, i) => (
              <button
                key={s.title}
                type="button"
                onClick={() => go(i)}
                aria-label={`Slide ${i + 1}: ${s.title}`}
                aria-current={i === at || undefined}
                className={cn("grid h-6 place-items-center rounded-full px-1", FOCUS)}
              >
                <span className={cn("block h-1.5 rounded-full transition-[width,background-color] duration-200 motion-reduce:transition-none", i === at ? "w-5 bg-[#442DD7] dark:bg-[#B4A9FF]" : "w-1.5 bg-[#CFC8F5] dark:bg-white/25")} />
              </button>
            ))}
          </div>
          <div className="justify-self-end">
            {at === LAST ? (
              <a ref={lastRef} href={links.portal} target="_blank" rel="noopener noreferrer" onClick={onClose} className={cn(PILL_MAIN, "max-sm:px-4")}>
                Open V2
                <span className="max-sm:hidden">portal</span>
                <ArrowUpRight className="size-4" aria-hidden />
              </a>
            ) : (
              <button ref={nextRef} type="button" onClick={() => go(at + 1)} className={PILL_MAIN}>
                Next
                <ArrowRight className="size-4" aria-hidden />
              </button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Words({ title, text, note }: { title: string; text: string; note?: string }) {
  return (
    <>
      <p className="text-[22px] font-semibold leading-tight tracking-tight">{title}</p>
      <p className="mt-2 text-sm leading-relaxed [text-wrap:balance]">{text}</p>
      {note && <p className="mt-1.5 text-[13px] leading-relaxed [text-wrap:balance]">{note}</p>}
    </>
  );
}

/** One of the two addresses: what it is, the address itself, and Copy. */
function LinkCard({ art: Art, name, what, url }: { art: React.ComponentType<{ className?: string }>; name: string; what: string; url: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);
  const copy = () => {
    void navigator.clipboard?.writeText(url).then(() => setCopied(true), () => {});
  };
  return (
    <div className="flex min-w-0 items-center gap-3 rounded-2xl bg-white py-2.5 pl-4 pr-3 sm:flex-col sm:items-stretch sm:gap-2 sm:p-4 dark:bg-[#2A2352]">
      <Art className="shrink-0 max-sm:hidden sm:w-[104px]" />
      <div className="min-w-0 flex-1 sm:text-center">
        <p className={cn("text-sm font-semibold", INK)}>{name}</p>
        <p className={cn("text-xs max-sm:hidden", SOFT_INK)}>{what}</p>
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className={cn("mt-0.5 block rounded-sm text-[12px] font-medium leading-snug text-[#442DD7] [overflow-wrap:anywhere] hover:underline dark:text-[#C9C1FF]", FOCUS)}
        >
          {url.replace(/^https?:\/\//, "")}
        </a>
      </div>
      <button
        type="button"
        onClick={copy}
        aria-label={`Copy the link to ${name.toLowerCase()}`}
        className={cn("inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-full bg-[#ECE8FF] text-[13px] max-sm:w-8 sm:px-3.5 font-semibold text-[#442DD7] transition-colors duration-200 hover:bg-[#DDD6FF] motion-reduce:transition-none sm:self-center dark:bg-white/10 dark:text-[#D9D3FF] dark:hover:bg-white/15", FOCUS)}
      >
        {copied ? <Check className="size-3.5" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
        <span className="max-sm:sr-only">{copied ? "Copied" : "Copy"}</span>
      </button>
    </div>
  );
}
