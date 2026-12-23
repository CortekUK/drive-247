"use client";

/**
 * Bryan's offer at the end of the signup (Ghulam, 2026-11-23):
 *
 *   build    the portal is built (provisioning-screen.tsx). A few seconds in,
 *            Bryan slides in from the right and offers the free onboarding
 *            call: "Book a call" or "Not now".
 *   call     once the portal is ready, his calendar, only for someone who said
 *            "Book a call" (call-calendar/onboarding-call-booking.tsx: the
 *            portal's own calendar, the same in both places).
 *   portal   straight in, signed in when the build minted a sign-in link.
 */

import * as React from "react";
import Image from "next/image";
import { X } from "lucide-react";

import { cn } from "@/lib/utils";

import { SIGNUP_PRIMARY, SIGNUP_QUIET } from "./signup-ui";

/** The call's length on Bryan's calendar and in the onboarding emails. */
const CALL_MINUTES = 30;

/**
 * Bryan's photo: the one the landing page's "Book a demo" card shows
 * (components/sections/book-demo-section.tsx). That file notes it is still a
 * stand-in face until his real photo goes in apps/web/public/team; swapping the
 * file there updates both. Decorative here: his name is always beside it.
 */
const BRYAN_PHOTO = "/team/bryan.jpg";

export type BryanAnswer = "yes" | "no" | null;

function firstNameOf(fullName: string): string {
  return fullName.trim().split(/\s+/)[0] ?? "";
}

export function BryanAvatar({ size = "size-11" }: { size?: string }) {
  return (
    <Image
      src={BRYAN_PHOTO}
      alt=""
      width={96}
      height={96}
      className={cn(size, "shrink-0 rounded-full object-cover ring-1 ring-foreground/10")}
    />
  );
}

// ---------------------------------------------------------------------------
// The nudge, during the build
// ---------------------------------------------------------------------------

/**
 * Bryan's card: slides in from the right edge (up from the bottom on a phone)
 * while the build runs. "Yes" means the calendar opens once the portal is
 * ready; "Not now" skips it. While the question shows there is no cross:
 * "Not now" is the way out (Ghulam, 23 Dec). Once answered, the cross puts the
 * reply away.
 */
export function BryanNudge({
  fullName,
  answer,
  onAnswer,
  onClose,
}: {
  fullName: string;
  answer: BryanAnswer;
  onAnswer(answer: "yes" | "no"): void;
  onClose(): void;
}) {
  const first = firstNameOf(fullName);
  return (
    <aside
      aria-label="A message from Bryan"
      className="signup-slide-in fixed inset-x-3 bottom-3 z-30 rounded-[24px] bg-white p-3.5 sm:rounded-[28px] sm:p-5 shadow-[0_24px_60px_-24px_rgba(30,27,75,0.35)] ring-1 ring-foreground/10 sm:inset-x-auto sm:right-8 sm:bottom-8 sm:w-[23rem] dark:bg-[#17171f] dark:ring-white/10"
    >
      {answer === null ? null : (
        <button
          type="button"
          aria-label="Close"
          onClick={onClose}
          className="absolute top-3 right-3 flex size-8 items-center justify-center rounded-full text-muted-foreground hover:bg-foreground/[0.05] hover:text-foreground"
        >
          <X className="size-4" />
        </button>
      )}

      {/* On a phone Bryan's face sits beside the message (Ghulam, 22 Dec); the name
          row is dropped so the popup stays short and the build screen's
          heading stays clear above it. */}
      <div className="absolute top-3.5 left-3.5 sm:hidden">
        <BryanAvatar size="size-10" />
      </div>
      <div className="flex items-center gap-3 max-sm:hidden">
        <BryanAvatar />
        <div>
          <p className="text-[15px] font-medium text-foreground">Bryan</p>
          <p className="text-xs text-muted-foreground">Onboarding, Drive247</p>
        </div>
      </div>

      {answer === "yes" ? (
        <p className="mt-4 text-[14px] leading-relaxed text-foreground max-sm:mt-0 max-sm:min-h-10 max-sm:pl-[3.25rem] max-sm:pr-8 max-sm:text-[13px] max-sm:leading-snug animate-in fade-in-0 duration-200">
          Great. My calendar opens as soon as your portal is ready, so you can pick a time that suits you.
        </p>
      ) : answer === "no" ? (
        <p className="mt-4 text-[14px] leading-relaxed text-foreground max-sm:mt-0 max-sm:min-h-10 max-sm:pl-[3.25rem] max-sm:pr-8 max-sm:text-[13px] max-sm:leading-snug animate-in fade-in-0 duration-200">
          No problem. You can book a call with me any time from your portal.
        </p>
      ) : (
        <>
          <p className="mt-4 text-[14px] leading-relaxed text-foreground max-sm:mt-0 max-sm:min-h-10 max-sm:pl-[3.25rem] max-sm:text-[13px] max-sm:leading-snug">
            Hi{first ? ` ${first}` : ""}, I&apos;m Bryan. Want a free {CALL_MINUTES}-minute setup call? You can also book it later from your portal.
          </p>
          <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 max-sm:mt-3 max-sm:pl-[3.25rem]">
            <button type="button" className={cn(SIGNUP_PRIMARY, "h-10 px-5 text-[14px] max-sm:h-9 max-sm:px-4 max-sm:text-[13px]")} onClick={() => onAnswer("yes")}>
              Book a call
            </button>
            <button type="button" className={SIGNUP_QUIET} onClick={() => onAnswer("no")}>
              Not now
            </button>
          </div>
        </>
      )}
    </aside>
  );
}
