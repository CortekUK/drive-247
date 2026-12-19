"use client";

/**
 * Drive247 V2, offered to a company on v1 (Ghulam, 19 Dec 2026): a strip across
 * the top of every page that cannot be closed, and a dialog with the company's
 * own v2 links. The dialog opens by itself on every sign-in and every 24 hours
 * after that, and from the strip's "View details" at any time.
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
import { ArrowRight, ArrowUpRight, Check, Copy, MessageSquareText, Palette, UserCheck, Zap } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useTenant } from "@/contexts/TenantContext";
import { useAnnouncementBlocked } from "@/hooks/use-announcement-blocked";
import { parseV2InviteSeen, seesV2Invite, v2InviteDue, v2InviteKey, v2InviteLinks, type V2InviteSeen } from "@/lib/v2-invite";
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

const REASONS = [
  { icon: Zap, title: "Bookings in two screens", text: "Your customers pick a car, then pay. That's the whole booking." },
  { icon: UserCheck, title: "Accounts that make themselves", text: "Customers get one with their first booking, and don't verify again the next time." },
  { icon: Palette, title: "A portal you'll enjoy using", text: "A clean new design in your branding, with your cars and customers already in it." },
] as const;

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
        className="fixed inset-x-0 top-0 z-[45] bg-indigo-600 text-white"
      >
        <div className="flex min-h-11 items-center justify-center gap-x-3 px-4 py-1.5 sm:gap-x-4">
          <p className="min-w-0 text-[13px] leading-snug sm:text-sm">
            <span className="font-semibold">Drive247 V2 is here.</span>{" "}
            <span className="text-white/90">
              <span className="max-sm:hidden">Simpler, better looking and already in your branding. </span>Be one of the first to try it.
            </span>
          </p>
          <button
            type="button"
            onClick={onDetails}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-white px-3.5 text-[13px] font-semibold text-indigo-700 transition-colors hover:bg-indigo-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-indigo-600"
          >
            View details
            <ArrowRight className="size-3.5 max-sm:hidden" aria-hidden />
          </button>
        </div>
      </div>
    </>
  );
}

function InviteDialog({ slug, open, onClose }: { slug: string; open: boolean; onClose: () => void }) {
  const links = v2InviteLinks(slug, typeof window === "undefined" ? "" : window.location.host);
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent
        data-testid="v2-invite-dialog"
        className="max-h-[calc(100dvh-2rem)] max-w-[620px] gap-0 overflow-y-auto rounded-2xl p-0 sm:rounded-2xl"
        // It opens by itself: never put the keyboard on a button under somebody's typing.
        onOpenAutoFocus={(event) => event.preventDefault()}
      >
        <div className="px-6 pb-4 pt-5 sm:px-7 sm:pt-6">
          <span className="inline-flex rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">
            Early access, in beta
          </span>
          <DialogTitle className="mt-2.5 text-2xl font-semibold tracking-tight">Meet Drive247 V2</DialogTitle>
          <DialogDescription className="mt-1 text-sm leading-snug">
            Our best Drive247 yet, and you&apos;re one of the first to get it. Go in and play around.
          </DialogDescription>

          <ul className="mt-3.5 space-y-2">
            {REASONS.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex gap-3 max-sm:items-center">
                <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300">
                  <Icon className="size-4" aria-hidden />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-foreground">{title}</span>
                  <span className="block text-[13px] leading-snug text-muted-foreground max-sm:hidden">{text}</span>
                </span>
              </li>
            ))}
          </ul>

          <div className="mt-4 divide-y rounded-xl border">
            <LinkRow name="Your V2 portal" what="For you and your staff" url={links.portal} />
            <LinkRow name="Your V2 website" what="For your customers" url={links.booking} />
          </div>
          <p className="mt-2 text-[13px] leading-snug text-muted-foreground">
            Use your normal email and password. V2 is your live account, so bookings and payments there are real.
          </p>

          <div className="mt-3.5 flex gap-3 rounded-xl bg-indigo-50 px-4 py-3 dark:bg-indigo-500/10">
            <MessageSquareText className="mt-0.5 size-4 shrink-0 text-indigo-600 dark:text-indigo-300" aria-hidden />
            <p className="text-[13px] leading-snug text-foreground">
              <span className="font-semibold">Your feedback shapes it.</span> In V2, click <span className="font-semibold">Feedback</span> at the top of any
              page, next to Help. We read every message and really appreciate it.
            </p>
          </div>

          <p className="mt-3 text-[13px] leading-snug text-muted-foreground">
            Your current portal and website keep working as they do today. We&apos;ll be moving everyone to V2 soon, so now is a great time to get to know it.
          </p>
        </div>

        <div className="sticky bottom-0 flex flex-col-reverse gap-2 border-t bg-background px-6 py-3 sm:flex-row sm:justify-end sm:px-7">
          <Button type="button" variant="ghost" className="hover:bg-muted hover:text-foreground" onClick={onClose}>
            Maybe later
          </Button>
          <Button asChild className="bg-indigo-600 text-white hover:bg-indigo-700 hover:text-white">
            <a href={links.portal} target="_blank" rel="noopener noreferrer" onClick={onClose}>
              Open V2 portal
              <ArrowUpRight className="ml-1.5 size-4" aria-hidden />
            </a>
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function LinkRow({ name, what, url }: { name: string; what: string; url: string }) {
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
    <div className="flex items-center gap-3 px-4 py-2.5">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-foreground">
          {name} <span className="font-normal text-muted-foreground max-sm:hidden">· {what}</span>
        </p>
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="block break-all text-[13px] text-indigo-600 hover:underline dark:text-indigo-300"
        >
          {url.replace(/^https?:\/\//, "")}
        </a>
      </div>
      <Button type="button" variant="outline" size="sm" className="h-8 shrink-0 gap-1.5 px-3 text-[13px]" onClick={copy} aria-label={`Copy the link to ${name.toLowerCase()}`}>
        {copied ? <Check className="size-3.5" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
        {copied ? "Copied" : "Copy"}
      </Button>
    </div>
  );
}
