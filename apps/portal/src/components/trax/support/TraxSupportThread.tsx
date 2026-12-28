"use client";

import { useEffect, useRef } from "react";
import { CalendarClock, CreditCard, HelpCircle, KeyRound, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { SIDEBAR_HIGHLIGHT_FOCUS, SIDEBAR_HIGHLIGHT_HOVER } from "@/components/ui-v2/sidebar";
import { TraxComposer } from "@/components/trax/trax-composer";
import { TraxGreeting, TraxMark } from "@/components/trax/trax-greeting";
import { ChatMessage } from "./ChatMessage";
import { SupportWorkspace } from "./SupportWorkspace";
import { useTraxSupportChat, useTraxSupportWorkspace } from "./trax-support-context";

/**
 * The TRAX workspace body: the conversation and, through SupportWorkspace, the
 * conversation history. The panel header (trax-panel.tsx) and the `/trax` page
 * header drive the view.
 *
 * Human support is not rendered here: the issue bar and the header open the
 * portal's Support section instead (lib/support-route.ts).
 *
 * The conversation keeps trax-thread.tsx's shape — greeting and composer
 * centred while empty, then a scrolling thread with the composer pinned — with
 * useTraxSupport behind it: verified answers, Check again, payment cards,
 * and issues. TRAX never raises support tickets. Attachments stay
 * off: the support endpoint takes text only.
 */

const SUGGESTIONS: Array<{ icon: LucideIcon; label: string; prompt: string }> = [
  /* Keys, not a car: the question is which vehicles are WITH a renter right now. */
  { icon: KeyRound, label: "Vehicles out now", prompt: "Which vehicles are out on rent right now?" },
  { icon: CalendarClock, label: "Today's pickups and returns", prompt: "What pickups and returns are scheduled for today?" },
  { icon: HelpCircle, label: "How to create a rental", prompt: "How do I create a new rental?" },
];
const PAYMENT_SUGGESTION = { icon: CreditCard, label: "Check a rental's payments", prompt: "I want to check the payments for a rental." };
const PAYMENT_QUESTION = /\b(payments?|stripe|refunds?|receipt|paid|charged?|paisa|paise|raqam)\b/i;

function prefersReducedMotion() {
  return typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

export interface TraxSupportThreadProps {
  density?: "sheet" | "page";
  autoFocus?: boolean;
  /** Open the portal's Support section (and leave TRAX). */
  onOpenSupport?: (target: { ticketId?: string }) => void;
  className?: string;
  /** Replaces the default starter prompts (a record's own surface asks about that record). */
  suggestions?: Array<{ icon: LucideIcon; label: string; prompt: string }>;
  /** Replaces the line under the greeting. */
  intro?: string;
  /**
   * A record's side tab (the rental rail, Oct 2 2026): no centred greeting —
   * a one-line Trax heading, the intro, starter prompts as small chips at the
   * top, and the composer pinned to the bottom like a chat, flat (no glow).
   */
  compact?: boolean;
  /** The Trax panel: Back from history is the panel header's arrow. */
  backInHeader?: boolean;
}

export function TraxSupportThread({ density = "page", autoFocus = false, onOpenSupport, className, suggestions: ownSuggestions, intro, compact = false, backInHeader = false }: TraxSupportThreadProps) {
  const {
    messages, isLoading, error, sendMessage, confirmAction, rejectAction, navigate, capabilities,
    checkAgain, supportRequest, recentConversations, contextKey,
  } = useTraxSupportChat();
  const { view, setView } = useTraxSupportWorkspace();
  const endRef = useRef<HTMLDivElement>(null);

  const page = density === "page";
  const empty = messages.length === 0;
  const suggestions = ownSuggestions ?? (capabilities?.finance ? [...SUGGESTIONS, PAYMENT_SUGGESTION] : SUGGESTIONS);
  const lastQuestion = messages.filter((m) => m.role === "user").at(-1)?.content ?? "";
  const status = capabilities?.finance && PAYMENT_QUESTION.test(lastQuestion)
    ? "Checking rental payments… Verifying with Stripe…"
    : capabilities?.modelReady ? "Checking guidance and authorized records…" : "Loading application guidance…";

  useEffect(() => {
    if (empty || view !== "conversation") return;
    endRef.current?.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "end" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages.length, isLoading, view]);

  const send = (text: string) => {
    if (text.trim()) void sendMessage(text);
  };

  return (
    <div data-slot="trax-support-thread" data-density={density} data-view={view} className={cn("flex min-h-0 min-w-0 flex-1 flex-col", className)}>
      <SupportWorkspace
        key={contextKey}
        request={supportRequest}
        capabilities={capabilities}
        recent={recentConversations}
        busy={isLoading}
        onOpenSupport={onOpenSupport}
        view={view}
        onView={setView}
        backInHeader={backInHeader}
      >
        <div className={cn("flex min-h-0 flex-1 flex-col", empty && "no-scrollbar overflow-y-auto")}>
          {/* 1 — the greeting, or the conversation. */}
          {empty && compact ? (
            /* On a phone the greeting is a card and each question a row of its
               own, wide enough for a thumb (Hamza, 28 Dec 2026). */
            <div className="min-h-0 flex-1 px-3.5 pt-4 max-md:px-0 max-md:pt-0">
              <div className="max-md:rounded-2xl max-md:border max-md:border-foreground/10 max-md:bg-card max-md:p-4">
              <div className="flex items-center gap-2">
                <TraxMark size="xs" />
                <p className="text-[13px] font-semibold tracking-tight">Trax</p>
              </div>
              <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted-foreground">
                {capabilities?.modelReady
                  ? intro ?? "Ask about your fleet, rentals and bookings."
                  : "Prepared application guidance. TRAX is not connected to an AI model in this environment."}
              </p>
              </div>
              <div className="mt-4 flex flex-wrap gap-1.5 max-md:mt-3 max-md:flex-col max-md:gap-2">
                {suggestions.map(({ icon: Icon, label, prompt }) => (
                  <button
                    key={label}
                    type="button"
                    disabled={isLoading}
                    onClick={() => send(prompt)}
                    className="rounded-full bg-primary/[0.07] px-2.5 py-1 text-[12px] text-primary max-md:flex max-md:w-full max-md:items-center max-md:gap-2.5 max-md:rounded-2xl max-md:border max-md:border-foreground/10 max-md:bg-card max-md:px-3.5 max-md:py-3 max-md:text-left max-md:text-sm max-md:text-foreground max-md:dark:text-foreground transition-colors duration-200 hover:bg-primary/[0.12] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 dark:text-[hsl(var(--v2-link,var(--primary)))]"
                  >
                    <Icon className="size-4 shrink-0 text-primary dark:text-[hsl(var(--chart-2))] md:hidden" aria-hidden />
                    {label}
                  </button>
                ))}
              </div>
            </div>
          ) : empty ? (
            <div className={cn("flex flex-[1_0_auto] flex-col items-center justify-end px-4", page ? "pt-12" : "pt-10")}>
              <div className={cn("w-full", page && "max-w-[720px]")}>
                <TraxGreeting density={density} />
                {/* Only state what the server actually told us. `capabilities`
                    arrives with the context reply, so when that request fails it
                    is undefined — and the old ternary read that as "no model",
                    announcing a configuration fact we had not established. The
                    error below already says what went wrong. */}
                {capabilities ? (
                  <p className={cn("mt-2 text-center text-[12px] leading-relaxed text-muted-foreground", page && "text-[13px]")}>
                    {intro && capabilities.modelReady
                      ? intro
                      : capabilities.modelReady
                      ? "Ask about your fleet, rentals and bookings. TRAX checks your own records before it answers."
                      : "Prepared application guidance. TRAX is not connected to an AI model in this environment."}
                  </p>
                ) : null}
              </div>
            </div>
          ) : (
            <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto [mask-image:linear-gradient(to_bottom,black_calc(100%-24px),transparent)]">
              <div className={cn("mx-auto flex w-full min-w-0 flex-col gap-1", page ? "max-w-[768px] px-4 py-6" : "px-3.5 py-4", compact && "max-md:px-0 max-md:pt-0")}>
                {messages.map((m) => (
                  <ChatMessage
                    key={m.id}
                    message={m}
                    onConfirmAction={confirmAction}
                    onRejectAction={rejectAction}
                    onVerifyNavigation={navigate}
                    onCheckAgain={m.id === messages.at(-1)?.id ? checkAgain : undefined}
                    isLoading={isLoading}
                  />
                ))}
                {isLoading && <p role="status" className="py-2 pl-10 text-[13px] font-medium text-muted-foreground">{status}</p>}
                <div ref={endRef} />
              </div>
            </div>
          )}

          {/* 2 — the composer, the same element in both states. */}
          <div className={cn(
            "relative shrink-0", page ? "px-4" : "px-3.5",
            compact ? "pb-4 pt-1" : empty ? (page ? "pt-7" : "pt-6") : page ? "pb-6 pt-1" : "pb-4 pt-1",
            /* Flat in compact: no halo, no lift — a thin accent rim instead. */
            compact && "max-md:px-0 [&_[data-slot=trax-composer]_.blur-xl]:hidden [&_.rounded-3xl.bg-card]:!shadow-none [&_.rounded-3xl.bg-card]:ring-1 [&_.rounded-3xl.bg-card]:ring-primary/20",
          )}>
            <div className={cn("mx-auto w-full", page && "max-w-[768px]")}>
              <TraxComposer
                density={density}
                busy={isLoading}
                capability={null}
                capabilityResolved
                autoFocus={autoFocus}
                onSend={(text) => send(text)}
              />
            </div>
          </div>

          {/* 3 — suggestions, empty state only. */}
          {empty && !compact && (
            <div className={cn("flex flex-[1_0_auto] justify-center", page ? "px-4 pb-12 pt-5" : "px-3.5 pb-8 pt-4")}>
              <div className={cn("flex h-fit w-full", page ? "max-w-[720px] flex-wrap content-start justify-center gap-2" : "flex-col items-stretch gap-1")}>
                {suggestions.map(({ icon: Icon, label, prompt }) => (
                  <button
                    key={label}
                    type="button"
                    disabled={isLoading}
                    onClick={() => send(prompt)}
                    className={cn(
                      "items-center text-muted-foreground transition-colors",
                      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50",
                      page
                        ? "inline-flex gap-1.5 rounded-full bg-card/50 px-3 py-1.5 text-[12px] backdrop-blur"
                        : "flex w-full gap-2.5 rounded-xl border border-border/40 bg-card/40 px-3 py-2.5 text-left text-[13px]",
                      SIDEBAR_HIGHLIGHT_HOVER,
                      SIDEBAR_HIGHLIGHT_FOCUS,
                    )}
                  >
                    <Icon className="size-3.5 shrink-0 text-primary dark:text-[hsl(var(--chart-2))]" aria-hidden />
                    <span className="truncate">{label}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </SupportWorkspace>
      {error && <p role="alert" className={cn("mb-3 rounded-lg bg-card/70 p-3 text-[13px]", page ? "mx-4" : "mx-3.5")}>{error}</p>}
    </div>
  );
}
