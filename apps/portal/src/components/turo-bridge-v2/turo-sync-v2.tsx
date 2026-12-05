"use client";

/**
 * Turo Sync — the v2 screen (Ghulam, Oct 2 2026: "make the UI of it good and
 * minimal, just like the rest of the application").
 *
 * The same page as the rentals list in shape: a title with ONE primary action
 * on the right, a single row of quiet figures, one attention strip only when a
 * decision is waiting, and one table. Everything else the old five-tab screen
 * held — matching a Turo car, the import plan, possible cancellations and the
 * sync log — opens in a dialog, using the EXISTING screens from
 * `components/turo-bridge/` untouched. So nothing the operator could do before
 * is gone; it is just no longer all on the page at once.
 *
 * Reads exactly what the old screen read (`useTuroStagedReservations`, one
 * shared query, RLS-scoped and tenant-filtered) and writes nothing itself:
 * every write still happens inside the reused screens, confirmed there.
 *
 * `/turo-bridge` is gated by V2_AREAS.turo: the companies that sync Turo.
 */

import { useMemo, useState } from "react";
import Link from "next/link";
import { formatDistanceToNow } from "date-fns";
import { ArrowRight, DownloadCloud, History, RefreshCw, SlidersHorizontal } from "lucide-react";
import { CoupeIcon } from "@/components/icons/coupe-icon";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui-v2/button";
import { Card, CardContent } from "@/components/ui-v2/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui-v2/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui-v2/table";
import { HEADER_ACTIONS_V2, HEADER_PRIMARY_V2, HeaderIconButton } from "@/components/shared/header-icon-button-v2";
import { HeroChart, HeroRow, type HeroMetric } from "@/components/shared/hero-chart-v2";
import { AutoSkeleton } from "@/components/skeleton-v2/auto-skeleton";
import { useSkeletonLoading } from "@/hooks/use-skeleton-loading";
import { useTenant } from "@/contexts/TenantContext";
import { describeSyncFreshness, useTuroStagedReservations, type TuroBridgeRow } from "@/hooks/use-turo-bridge";
import { useTuroVehicleMapQueue } from "@/hooks/use-turo-vehicle-map";
import { MatchCarsV2 } from "@/components/turo-bridge-v2/match-cars-v2";
import { PromotionReviewScreen } from "@/components/turo-bridge/promotion-review";
import { CancellationScreen } from "@/components/turo-bridge/cancellation-candidates";
import { SyncHistoryScreen } from "@/components/turo-bridge/sync-history";
import { SyncChoicesV2 } from "@/components/turo-bridge-v2/sync-choices-v2";
import { useSetTuroChoice, useTuroLastFinishedSync, useTuroSyncSettings } from "@/hooks/use-turo-sync-choices";
import { toast } from "@/hooks/use-toast";

type Panel = "match" | "import" | "cancel" | "history" | "choices" | null;
type Filter = "all" | "ready" | "car" | "look" | "gone" | "skipped" | "past";

/** The extension on the Chrome Web Store. */
const EXTENSION_URL = "https://chromewebstore.google.com/detail/drive247-turo-bridge-poc/fookpplgkejjomgledninkhedjpajkci";

/** `5 Oct`, or `5 Oct 2027` outside this year — the rentals list's own format.
 *  starts_at/ends_at hold the trip's LOCAL wall time (the host's Turo time
 *  zone) stored as if it were UTC, which is also what Import writes onto the
 *  rental. So they are shown in UTC: shifting them into the viewer's zone moved
 *  evening trips to the next day (seen in ray1 testing, 5 Dec 2026). */
function fmtDay(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  const sameYear = d.getUTCFullYear() === new Date().getFullYear();
  return d.toLocaleDateString("en-GB", { timeZone: "UTC", day: "numeric", month: "short", ...(sameYear ? {} : { year: "numeric" }) });
}

/** `9:00 PM`, in the trip's own local time (see fmtDay). */
function fmtTime(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleTimeString("en-US", { timeZone: "UTC", hour: "numeric", minute: "2-digit" });
}

function fmtMoney(n: number | null | undefined, currency: string): string {
  if (n == null) return "—";
  try {
    return new Intl.NumberFormat(undefined, { style: "currency", currency }).format(Number(n));
  } catch {
    return `${Number(n).toFixed(2)} ${currency}`;
  }
}

/** One word per row, coloured text only (the design system's status rule). */
function rowStatus(r: TuroBridgeRow, now: number): { label: string; tone: string } {
  const state = (r as { sync_state?: string }).sync_state;
  const presence = (r as { presence_state?: string }).presence_state;
  if (presence === "MISSING" || state === "cancellation_candidate") return { label: "Gone from Turo", tone: "text-destructive" };
  if (state === "promoted") return { label: "Imported", tone: "text-success" };
  if (state === "ignored") {
    const why = (r as { state_reason?: string | null }).state_reason;
    return { label: why === "car not synced" ? "Car not synced" : "Skipped", tone: "text-muted-foreground" };
  }
  if (state === "conflict") return { label: "Needs a look", tone: "text-warning" };
  if (state === "pending_match") return { label: "Needs a car", tone: "text-warning" };
  const ended = r.ends_at ? new Date(r.ends_at).getTime() < now : false;
  if (ended) return { label: "Finished", tone: "text-muted-foreground" };
  return { label: "Ready to import", tone: "text-primary dark:text-[hsl(var(--v2-link,var(--primary)))]" };
}

export function TuroSyncV2({ resolving = false }: { resolving?: boolean }) {
  const { tenant } = useTenant();
  const currency = tenant?.currency_code || "USD";
  const reservations = useTuroStagedReservations();
  const mapQueue = useTuroVehicleMapQueue();
  const [panel, setPanel] = useState<Panel>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const settings = useTuroSyncSettings();
  const setChoice = useSetTuroChoice();
  const autoImport = settings.data?.autoImport ?? true;
  const skipTrip = (rowId: string, skip: boolean) =>
    setChoice.mutate(
      { action: "set_trip", reservation_row_id: rowId, skip },
      {
        onSuccess: () => toast({ title: skip ? "Trip skipped. It won't be imported." : "Trip put back" }),
        onError: (e) => toast({ title: "Not saved", description: e instanceof Error ? e.message : String(e), variant: "destructive" }),
      },
    );

  const rows = reservations.allRows;
  const counts = reservations.counts;
  const [now] = useState(() => Date.now());

  const freshness = useMemo(() => describeSyncFreshness(rows), [rows]);
  const upcoming = useMemo(() => rows.filter((r) => r.starts_at && new Date(r.starts_at).getTime() > now).length, [rows, now]);
  // Ready = staged AND still to come: a finished Turo trip is history, not a booking to import.
  const readyCount = useMemo(() => rows.filter((r) => rowStatus(r, now).label === "Ready to import").length, [rows, now]);
  // What Import will actually take: the server's plan covers every staged trip,
  // finished ones included (they come in as closed rentals, for the record).
  const importable = counts.byState.staged ?? 0;
  const needCar = counts.byState.pending_match ?? 0;
  const lookCount = counts.byState.conflict ?? 0;
  // "Gone from Turo": a trip Turo stopped showing, whether or not the
  // three-read evidence has made it a cancellation candidate yet. An imported
  // one still holds its car's dates here until the operator cancels the rental.
  const goneRows = useMemo(() => rows.filter((r) => rowStatus(r, now).label === "Gone from Turo"), [rows, now]);
  const gone = goneRows.length;
  const goneImported = goneRows.filter((r) => !!(r as { promoted_rental_id?: string | null }).promoted_rental_id).length;
  const candidates = counts.byState.cancellation_candidate ?? 0;
  // Turo listings with no id can't be matched from the dialog, so they are not "cars to match".
  const carsToMatch = mapQueue.entries.filter((e) => !e.unmappable).length;

  const visible = useMemo(() => {
    // Still to come first (soonest first), then finished trips (latest first).
    const end = (r: TuroBridgeRow) => (r.ends_at ? new Date(r.ends_at).getTime() : 0);
    const sorted = [...rows].sort((a, b) => {
      const aDone = end(a) < now;
      const bDone = end(b) < now;
      if (aDone !== bDone) return aDone ? 1 : -1;
      return aDone ? (b.starts_at ?? "").localeCompare(a.starts_at ?? "") : (a.starts_at ?? "").localeCompare(b.starts_at ?? "");
    });
    return sorted.filter((r) => {
      const st = rowStatus(r, now).label;
      if (filter === "ready") return st === "Ready to import";
      if (filter === "car") return st === "Needs a car";
      if (filter === "look") return st === "Needs a look";
      if (filter === "gone") return st === "Gone from Turo";
      if (filter === "skipped") return st === "Skipped" || st === "Car not synced";
      if (filter === "past") return st === "Finished";
      return true;
    });
  }, [rows, filter, now]);

  // One simple graph (the hero pattern): what Turo trips were worth, by the
  // day they started — trips still to come are not history yet, so they land
  // on the graph the day they begin. Counted from the rows on this page.
  const metrics = useMemo<HeroMetric[]>(() => {
    const started = rows.filter((r) => r.starts_at && new Date(r.starts_at).getTime() <= now);
    return [
      {
        key: "turo-earnings",
        label: "Turo trip value",
        kind: "flow",
        description: "What your Turo trips were booked for, on the day each one started. Turo's totals, not money paid out to you.",
        format: (v) => fmtMoney(v, currency),
        events: started.map((r) => ({ at: new Date(r.starts_at as string), amount: Number(r.total_amount) || 0 })),
      },
      {
        key: "turo-trips",
        label: "Turo trips",
        kind: "flow",
        description: "Turo trips, on the day each one started.",
        format: (v) => v.toLocaleString(),
        events: started.map((r) => ({ at: new Date(r.starts_at as string), amount: 1 })),
      },
    ];
  }, [rows, now, currency]);

  const isLoading = useSkeletonLoading(resolving || reservations.isLoading);
  const lastFinished = useTuroLastFinishedSync().data ?? null;
  const lastSyncAt = [freshness.lastSyncedAt, lastFinished]
    .filter(Boolean)
    .sort((a, b) => new Date(b as string).getTime() - new Date(a as string).getTime())[0] as string | undefined;
  const lastSync = lastSyncAt
    ? `Synced ${formatDistanceToNow(new Date(lastSyncAt), { addSuffix: true })}`
    : "Not synced yet";

  // The one card beside the chart: the most urgent thing first. A trip gone
  // from Turo can still be holding a car's dates, so it outranks matching.
  const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);
  const hero: { title: string; body: string; action?: { label: string; onClick: () => void } } = gone
    ? {
        title: `${gone} trip${plural(gone, "", "s")} gone from Turo`,
        body: goneImported
          ? `${goneImported} of them ${plural(goneImported, "is an imported rental that still holds", "are imported rentals that still hold")} the car's dates. If Turo cancelled ${plural(goneImported, "it", "them")}, cancel the rental here too.`
          : "Turo stopped showing them. Check on Turo whether they were cancelled.",
        action: candidates ? { label: "Review", onClick: () => setPanel("cancel") } : { label: "Show them", onClick: () => setFilter("gone") },
      }
    : carsToMatch
      ? {
          title: `${carsToMatch} Turo car${plural(carsToMatch, "", "s")} to match`,
          body: `${needCar} trip${plural(needCar, " is", "s are")} waiting until you say which of your cars ${plural(carsToMatch, "it is", "they are")}.`,
          action: { label: "Match cars", onClick: () => setPanel("match") },
        }
      : lookCount
        ? {
            title: `${lookCount} trip${plural(lookCount, "", "s")} need${plural(lookCount, "s", "")} a look`,
            body: "They clash with something already booked on that car, so they were not imported. The reason is on each row.",
            action: { label: "Show them", onClick: () => setFilter("look") },
          }
        : importable
          ? {
              title: `${importable} trip${plural(importable, "", "s")} ready`,
              body: "Import them and they become ordinary Drive247 rentals that block the car's dates.",
              action: { label: "Import", onClick: () => setPanel("import") },
            }
          : needCar
            ? {
                title: `${needCar} trip${plural(needCar, "", "s")} without a car`,
                body: "Turo did not say which car these are on, so they can't be matched. Check them on Turo.",
              }
            : rows.length === 0
              ? {
                  title: "Not synced yet",
                  body: "Open the Turo Bridge extension and press Sync. Your Turo trips will show here.",
                }
              : {
                  title: "All caught up",
                  body: `${upcoming} upcoming Turo trip${plural(upcoming, "", "s")}, all imported or handled.`,
                };

  const FILTERS: [Filter, string, number][] = [
    ["all", "All", rows.length],
    ["ready", "Ready", readyCount],
    ["car", "Needs a car", needCar],
    ["look", "Needs a look", lookCount],
    ["gone", "Gone from Turo", gone],
    ["skipped", "Skipped", counts.byState.ignored ?? 0],
    ["past", "Finished", rows.filter((r) => rowStatus(r, now).label === "Finished").length],
  ];

  return (
    <div className="container mx-auto space-y-6 p-4 md:p-6">
      {/* Header — the rentals list's: title left, one cluster right. */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold sm:text-3xl">Turo Sync</h1>
          <p className="text-sm text-muted-foreground sm:text-base">Your Turo trips, read by the Turo Bridge extension.</p>
        </div>
        <div className={cn("flex shrink-0 items-center gap-2", HEADER_ACTIONS_V2)}>
          <span className="hidden text-xs text-muted-foreground md:inline">{lastSync}</span>
          <HeaderIconButton label="Refresh" onClick={() => reservations.refetch()}>
            <RefreshCw className={cn("size-4", reservations.isFetching && "animate-spin")} />
          </HeaderIconButton>
          <HeaderIconButton label="What to sync" onClick={() => setPanel("choices")}>
            <SlidersHorizontal className="size-4" />
          </HeaderIconButton>
          <HeaderIconButton label="Sync history" onClick={() => setPanel("history")}>
            <History className="size-4" />
          </HeaderIconButton>
          <Button
            onClick={() => setPanel("import")}
            disabled={importable === 0}
            className={cn("bg-gradient-primary text-white shadow-md transition-all duration-200 hover:opacity-90 hover:shadow-lg", HEADER_PRIMARY_V2)}
          >
            <DownloadCloud className="h-4 w-4" />
            {importable ? `Import ${importable} trip${importable === 1 ? "" : "s"}` : "Nothing to import"}
          </Button>
        </div>
      </div>

      <AutoSkeleton loading={isLoading} className="space-y-6">
        {/* The hero row — the Rentals / Vehicles / Customers pattern: one
            simple graph over three quarters of the row, one card beside it. */}
        <HeroRow
          chart={<HeroChart metrics={metrics} anchor="turo-chart" />}
          card={
            <div className="flex min-h-[180px] flex-col justify-between rounded-2xl border border-primary/15 bg-gradient-to-b from-primary/[0.07] to-primary/[0.02] p-5 dark:border-[hsl(var(--v2-link,var(--primary))_/_0.2)]">
              <div className="space-y-1.5">
                <p className="text-lg font-medium leading-snug text-foreground">
                  {hero.title}
                </p>
                <p className="text-xs leading-relaxed text-muted-foreground">{hero.body}</p>
              </div>
              {hero.action && (
                <Button variant="outline" size="sm" className="mt-4 w-fit rounded-full" onClick={hero.action.onClick}>
                  {hero.action.label}
                  <ArrowRight className="size-3.5" />
                </Button>
              )}
            </div>
          }
        />

        {/* Filters — small chips, counts beside them. */}
        <div className="flex flex-wrap items-center gap-1.5">
          {FILTERS.filter(([key, , n]) => n > 0 || key === "all" || key === filter).map(([key, label, n]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              aria-pressed={filter === key}
              className={cn(
                "rounded-full border px-3 py-1 text-xs transition-colors duration-200 motion-reduce:transition-none",
                filter === key
                  ? "border-primary/40 bg-primary/10 font-medium text-primary dark:text-[hsl(var(--v2-link,var(--primary)))]"
                  : "border-border text-muted-foreground hover:text-foreground",
              )}
            >
              {label} <span className="tabular-nums opacity-70">{n}</span>
            </button>
          ))}
        </div>

        {/* The trips — the rentals table's shape. */}
        <Card>
          <CardContent className="p-0 [&>[data-slot=table-container]]:overflow-visible">
            <Table className="min-w-[720px] table-fixed">
              <TableHeader className="bg-card/95">
                <TableRow className="border-b hover:bg-transparent">
                  {[
                    ["Guest", "w-[24%]"],
                    ["Car", "w-[26%]"],
                    ["Dates", "w-[22%]"],
                    ["Total", "w-[12%] text-right"],
                    ["Status", "w-[16%]"],
                  ].map(([h, w]) => (
                    <TableHead key={h} className={cn("h-10 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground", w)}>
                      {h}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {visible.map((r) => {
                  const st = rowStatus(r, now);
                  const plate = (r as { vehicle_plate?: string | null }).vehicle_plate;
                  const nights =
                    r.starts_at && r.ends_at
                      ? Math.max(1, Math.round((new Date(r.ends_at).getTime() - new Date(r.starts_at).getTime()) / 86_400_000))
                      : null;
                  return (
                    <TableRow key={r.id} className={st.label === "Needs a car" ? "cursor-pointer" : undefined} onClick={st.label === "Needs a car" ? () => setPanel("match") : undefined}>
                      <TableCell className="py-3">
                        <span className="block truncate font-medium text-foreground">{r.guest_name || "Turo guest"}</span>
                        <span className="block truncate text-[11px] tabular-nums text-muted-foreground">{r.reservation_id}</span>
                      </TableCell>
                      <TableCell className="py-3">
                        <span className="block truncate text-foreground">{r.vehicle_label || "Turo car"}</span>
                        <span className="block truncate font-mono text-[11px] text-muted-foreground">{plate || "Not matched"}</span>
                      </TableCell>
                      <TableCell className="py-3 tabular-nums">
                        <span className="text-foreground">
                          {fmtDay(r.starts_at)} → {fmtDay(r.ends_at)}
                        </span>
                        {(nights || fmtTime(r.starts_at)) && (
                          <span className="block text-[11px] text-muted-foreground">
                            {[
                              fmtTime(r.starts_at) && fmtTime(r.ends_at) ? `${fmtTime(r.starts_at)} → ${fmtTime(r.ends_at)}` : null,
                              nights ? `${nights} day${nights === 1 ? "" : "s"}` : null,
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="py-3 text-right tabular-nums text-foreground">{fmtMoney(r.total_amount == null ? null : Number(r.total_amount), r.currency || currency)}</TableCell>
                      <TableCell className={cn("py-3 text-sm font-medium", st.tone)}>
                        {st.label}
                        {st.label === "Needs a look" && (r as { state_reason?: string | null }).state_reason && (
                          <span className="block truncate text-[11px] font-normal text-muted-foreground" title={(r as { state_reason?: string | null }).state_reason ?? undefined}>
                            {(r as { state_reason?: string | null }).state_reason}
                          </span>
                        )}
                        {(r as { promoted_rental_id?: string | null }).promoted_rental_id && (st.label === "Imported" || st.label === "Gone from Turo" || st.label === "Needs a look") && (
                          <Link
                            href={`/rentals/${(r as { promoted_rental_id?: string | null }).promoted_rental_id}`}
                            onClick={(e) => e.stopPropagation()}
                            className="block text-[11px] font-normal text-primary underline-offset-2 hover:underline dark:text-[hsl(var(--v2-link,var(--primary)))]"
                          >
                            {st.label === "Gone from Turo" ? "Open rental to cancel" : "Open rental"}
                          </Link>
                        )}
                        {(st.label === "Ready to import" || st.label === "Needs a car" || st.label === "Needs a look" || st.label === "Finished") &&
                          (r as { sync_state?: string }).sync_state !== "promoted" &&
                          (r as { sync_state?: string }).sync_state !== "cancellation_candidate" &&
                          // An imported trip Turo moved or re-dated onto a clash is fixed on its rental, not skipped.
                          !(r as { promoted_rental_id?: string | null }).promoted_rental_id && (
                            <button
                              type="button"
                              disabled={setChoice.isPending}
                              onClick={(e) => {
                                e.stopPropagation();
                                skipTrip(r.id, true);
                              }}
                              className="block text-[11px] font-normal text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
                            >
                              Skip this trip
                            </button>
                          )}
                        {st.label === "Skipped" && (
                          <button
                            type="button"
                            disabled={setChoice.isPending}
                            onClick={(e) => {
                              e.stopPropagation();
                              skipTrip(r.id, false);
                            }}
                            className="block text-[11px] font-normal text-primary underline-offset-2 hover:underline dark:text-[hsl(var(--v2-link,var(--primary)))]"
                          >
                            Put back
                          </button>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
                {visible.length === 0 && (
                  <TableRow className="hover:bg-transparent">
                    <TableCell colSpan={5} className="py-10 text-center text-sm text-muted-foreground">
                      {rows.length === 0 ? (
                        <>
                          No Turo trips yet. Add the{" "}
                          <a href={EXTENSION_URL} target="_blank" rel="noreferrer" className="text-primary underline-offset-2 hover:underline">
                            Drive247 Turo Bridge extension
                          </a>{" "}
                          to Chrome, sign in to it with your Drive247 login, and press Sync.
                        </>
                      ) : (
                        "Nothing here."
                      )}
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
        <p className="px-1 text-sm text-muted-foreground">
          {autoImport
            ? "Import automatically is on: after each sync, ready trips become Drive247 rentals and block their dates. Change it in What to sync."
            : "Import automatically is off: synced trips wait here until you import them. Only imported trips block dates."}
        </p>
      </AutoSkeleton>

      {/* Each decision in its own dialog — the existing screens, untouched. */}
      <Dialog open={panel !== null} onOpenChange={(o) => !o && setPanel(null)}>
        <DialogContent className={cn("no-scrollbar max-h-[88vh] overflow-y-auto p-6", panel === "match" || panel === "choices" ? "sm:max-w-2xl" : "sm:max-w-5xl")}>
          <DialogHeader>
            <DialogTitle>
              {panel === "match" ? "Match your Turo cars" : panel === "import" ? "Import trips" : panel === "cancel" ? "Possibly cancelled" : panel === "choices" ? "What to sync" : "Sync history"}
            </DialogTitle>
            <DialogDescription>
              {panel === "match"
                ? "Tell me which of your cars each Turo listing is, once — every trip on it then flows through."
                : panel === "import"
                  ? "Build the plan to see exactly what will be created. Nothing is written until you approve it."
                  : panel === "cancel"
                    ? "Trips that stopped showing on Turo. Nothing is released until you decide."
                    : panel === "choices"
                      ? "Choose what Turo Sync brings in. You can change these at any time."
                      : "Every time the extension read your Turo account."}
            </DialogDescription>
          </DialogHeader>
          {panel === "match" && <MatchCarsV2 />}
          {panel === "import" && (
            <PromotionReviewScreen stagedCount={importable} needsVehicleCount={carsToMatch} onGoToMapping={() => setPanel("match")} />
          )}
          {panel === "cancel" && <CancellationScreen />}
          {panel === "history" && <SyncHistoryScreen />}
          {panel === "choices" && <SyncChoicesV2 rows={rows} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}
