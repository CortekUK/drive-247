"use client";

import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui-v2/hover-card";
import { SOURCE_LABEL } from "./brand-marks";
import { LOST_REASONS, type GrowthCounts } from "./use-growth-board";

/**
 * The numbers above the board (spec 06.12-06.16): New leads, Booked, Booked
 * rate, Lost — the last 7 days, test leads excluded. A quiet row of words, not
 * cards or charts. Hovering shows the split by source, or (Lost) by reason.
 */

const SOURCE_ORDER: ("meta" | "google" | "by_hand")[] = ["meta", "google", "by_hand"];

function SourceSplit({ split }: { split: Record<string, number> | null }) {
  const rows = SOURCE_ORDER.map((s) => [SOURCE_LABEL[s], split?.[s] ?? 0] as const);
  return (
    <dl className="grid gap-1.5">
      {rows.map(([label, n]) => (
        <div key={label} className="flex items-center justify-between gap-6 text-sm">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="tabular-nums font-medium">{n}</dd>
        </div>
      ))}
    </dl>
  );
}

function ReasonSplit({ split }: { split: Record<string, number> | null }) {
  return (
    <dl className="grid gap-1.5">
      {LOST_REASONS.map((r) => (
        <div key={r.value} className="flex items-center justify-between gap-6 text-sm">
          <dt className="text-muted-foreground">{r.label}</dt>
          <dd className="tabular-nums font-medium">{split?.[r.value] ?? 0}</dd>
        </div>
      ))}
    </dl>
  );
}

function Metric({
  label,
  value,
  children,
}: {
  label: string;
  value: string;
  children?: React.ReactNode;
}) {
  const body = (
    <span className="inline-flex items-baseline gap-1.5">
      <span className="text-lg font-semibold tabular-nums leading-none text-foreground">{value}</span>
      <span className="text-[13px] text-muted-foreground">{label}</span>
    </span>
  );
  if (!children) return body;
  return (
    <HoverCard openDelay={120} closeDelay={60}>
      <HoverCardTrigger asChild>
        <button type="button" className="rounded-md outline-none hover:opacity-80 focus-visible:ring-2 focus-visible:ring-primary/40">
          {body}
        </button>
      </HoverCardTrigger>
      <HoverCardContent align="start" className="w-48">
        {children}
      </HoverCardContent>
    </HoverCard>
  );
}

export function NumbersRow({ counts }: { counts: GrowthCounts | null }) {
  const n = counts?.new_leads ?? 0;
  const booked = counts?.booked ?? 0;
  const lost = counts?.lost ?? 0;
  const rate = counts?.booked_rate;

  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
      <Metric label="new leads · 7 days" value={String(n)}>
        <SourceSplit split={counts?.new_by_source ?? null} />
      </Metric>
      <span aria-hidden className="h-4 w-px bg-foreground/10" />
      <Metric label="booked" value={String(booked)}>
        <SourceSplit split={counts?.booked_by_source ?? null} />
      </Metric>
      <span aria-hidden className="h-4 w-px bg-foreground/10" />
      <Metric label="booked rate" value={rate == null ? "–" : `${rate}%`}>
        <SourceSplit split={counts?.booked_by_source ?? null} />
      </Metric>
      <span aria-hidden className="h-4 w-px bg-foreground/10" />
      <Metric label="lost" value={String(lost)}>
        <ReasonSplit split={counts?.lost_by_reason ?? null} />
      </Metric>
    </div>
  );
}
