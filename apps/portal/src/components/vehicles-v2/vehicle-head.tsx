"use client";

/** The top of the car page, the same on every tab: back, name, one status, the ⋯ menu, and what is wrong. */

import type { ReactNode } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowLeft, ChevronRight } from "lucide-react";
import { LIST_TONES } from "@/components/shared/list-table-v2";
import { Button } from "@/components/ui-v2/button";
import { cn } from "@/lib/utils";
import type { Fix, StatusTone } from "./vehicle-rules";

export function VehicleHead({
  name,
  plate,
  status,
  onStatus,
  menu,
}: {
  name: string;
  plate: string | null;
  status: { label: string; tone: StatusTone };
  onStatus: () => void;
  menu: ReactNode;
}) {
  return (
    <div className="flex items-start gap-2 sm:gap-3" data-tour="vehicle-head">
      <Button variant="ghost" size="icon" asChild className="-ml-2 shrink-0" data-tour="vehicle-back">
        <Link href="/vehicles" aria-label="All vehicles">
          <ArrowLeft />
        </Link>
      </Button>
      <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3 gap-y-0.5">
        <h1 className="min-w-0 text-2xl font-bold [overflow-wrap:anywhere] sm:text-3xl">{name || plate || "No name"}</h1>
        {name && plate && <span className="text-sm text-muted-foreground">{plate}</span>}
        <button
          type="button"
          data-tour="vehicle-status"
          onClick={onStatus}
          className={cn(
            "v2-phone-hit inline-flex items-center gap-0.5 whitespace-nowrap text-sm font-medium underline-offset-4 hover:underline",
            LIST_TONES[status.tone],
          )}
        >
          {status.label}
          <ChevronRight className="size-3.5" aria-hidden />
        </button>
      </div>
      {menu}
    </div>
  );
}

export type Problem = { key: string; tone: "red" | "yellow"; text: string; fix?: Fix };

const FIX_WORDS: Partial<Record<Fix, string>> = { resume: "Resume", dates: "Change", log: "Log it" };

/** Puts one problem right: opens its window, or its page. */
export function FixButton({ fix, onFix }: { fix: Fix; onFix: (fix: Fix) => void }) {
  if (fix.startsWith("/")) {
    return (
      <Button variant="outline" size="sm" asChild className="shrink-0">
        <Link href={fix}>Open</Link>
      </Button>
    );
  }
  return (
    <Button variant="outline" size="sm" className="shrink-0" onClick={() => onFix(fix)}>
      {FIX_WORDS[fix] ?? "Edit"}
    </Button>
  );
}

/** What is wrong with this car, worst first. Nothing at all for most of them. */
export function VehicleProblems({
  problems,
  canFix,
  onFix,
}: {
  problems: Problem[];
  canFix: (fix: Fix) => boolean;
  onFix: (fix: Fix) => void;
}) {
  if (!problems.length) return null;
  return (
    <ul className="space-y-2" data-tour="vehicle-problems">
      {problems.map((p) => (
        <li
          key={p.key}
          className={cn(
            "flex min-h-11 items-center gap-2.5 rounded-2xl px-4 py-1.5 text-sm font-medium",
            p.tone === "red" ? "bg-destructive/10 text-destructive" : "bg-warning-light text-warning",
          )}
        >
          <AlertTriangle className="size-4 shrink-0" aria-hidden />
          <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{p.text}</span>
          {p.fix && canFix(p.fix) && <FixButton fix={p.fix} onFix={onFix} />}
        </li>
      ))}
    </ul>
  );
}
