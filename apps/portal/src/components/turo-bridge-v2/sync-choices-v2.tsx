"use client";

/**
 * "What to sync" — the company decides what Turo Sync brings in (5 Dec 2026).
 *
 * Two choices live here: Import automatically, and each Turo car on or off.
 * The third (skip one trip) sits on the trip's own row in the table.
 */
import { useMemo } from "react";
import { Switch } from "@/components/ui-v2/switch";
import { toast } from "@/hooks/use-toast";
import type { TuroBridgeRow } from "@/hooks/use-turo-bridge";
import { useSetTuroChoice, useTuroSyncSettings } from "@/hooks/use-turo-sync-choices";

type Car = { id: string; label: string; plate: string | null; trips: number; imported: number; matched: boolean };

export function SyncChoicesV2({ rows }: { rows: TuroBridgeRow[] }) {
  const settings = useTuroSyncSettings();
  const setChoice = useSetTuroChoice();

  const cars = useMemo<Car[]>(() => {
    const byId = new Map<string, Car>();
    for (const r of rows) {
      const tid = ((r as { turo_vehicle_id?: string | null }).turo_vehicle_id ?? "").trim();
      if (!tid) continue;
      const car = byId.get(tid) ?? {
        id: tid,
        label: r.vehicle_label || "Turo car",
        plate: (r as { vehicle_plate?: string | null }).vehicle_plate ?? null,
        trips: 0,
        imported: 0,
        matched: false,
      };
      car.trips += 1;
      if ((r as { sync_state?: string }).sync_state === "promoted") car.imported += 1;
      if ((r as { vehicle_map_id?: string | null }).vehicle_map_id) car.matched = true;
      byId.set(tid, car);
    }
    return [...byId.values()].sort((a, b) => a.label.localeCompare(b.label));
  }, [rows]);

  const run = (choice: Parameters<typeof setChoice.mutate>[0], done: string) =>
    setChoice.mutate(choice, {
      onSuccess: () => toast({ title: done }),
      onError: (e) => toast({ title: "Not saved", description: e instanceof Error ? e.message : String(e), variant: "destructive" }),
    });

  if (settings.isLoading) return <p className="py-6 text-center text-sm text-muted-foreground">Loading…</p>;
  const autoImport = settings.data?.autoImport ?? true;
  const carsOff = settings.data?.carsOff ?? new Set<string>();

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4 rounded-2xl border p-4">
        <div className="min-w-0 space-y-1">
          <p className="text-sm font-medium text-foreground">Import new trips automatically</p>
          <p className="text-xs leading-relaxed text-muted-foreground">
            {autoImport
              ? "On: after each sync, every trip that's ready (its car is matched and nothing clashes) becomes a Drive247 rental and blocks its dates."
              : "Off: synced trips wait here. Nothing becomes a rental until you press Import."}
          </p>
        </div>
        <Switch
          checked={autoImport}
          disabled={setChoice.isPending}
          onCheckedChange={(on) => run({ action: "set_auto_import", on }, on ? "Trips will import automatically" : "Trips will wait for you to import them")}
          aria-label="Import new trips automatically"
        />
      </div>

      <div className="space-y-2">
        <div>
          <p className="text-sm font-medium text-foreground">Your Turo cars</p>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Switch a car off and its trips are set aside: they still show here, but are never imported. Rentals already
            imported for that car stay as they are.
          </p>
        </div>
        {cars.length === 0 ? (
          <p className="rounded-2xl border py-6 text-center text-sm text-muted-foreground">No Turo cars yet. Run a sync from the extension.</p>
        ) : (
          <div className="divide-y rounded-2xl border">
            {cars.map((c) => {
              const on = !carsOff.has(c.id.toLowerCase());
              return (
                <div key={c.id} className="flex items-center justify-between gap-4 px-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm text-foreground">{c.label}</p>
                    <p className="truncate text-[11px] text-muted-foreground">
                      {[c.plate, `${c.trips} trip${c.trips === 1 ? "" : "s"}`, c.imported ? `${c.imported} imported` : null, c.matched ? null : "not matched yet"]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="text-xs text-muted-foreground">{on ? "Syncing" : "Off"}</span>
                    <Switch
                      checked={on}
                      disabled={setChoice.isPending}
                      onCheckedChange={(sync) =>
                        run({ action: "set_car", turo_vehicle_id: c.id, sync }, sync ? `${c.label} is syncing again` : `${c.label} switched off`)
                      }
                      aria-label={`Sync ${c.label}`}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
