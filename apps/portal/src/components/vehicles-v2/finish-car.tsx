"use client";

/**
 * "Finish this car": what the three-step Add Vehicle left for later. Each line
 * opens the window that edits it. "Not now" and "Keep unlimited" are remembered
 * in this browser, for this car.
 */

import { useState } from "react";
import { Button } from "@/components/ui-v2/button";
import { cardCls, todayISO } from "./kit";
import type { VehicleRecord } from "./use-vehicle-record";
import { finishItems, type Fix } from "./vehicle-rules";
import type { EditKind } from "./vehicle-view";
import { cn } from "@/lib/utils";

const KEYS = { hidden: "d247:finish-car:hidden:", unlimited: "d247:finish-car:unlimited:" } as const;

const read = (key: string) => {
  try {
    return window.localStorage.getItem(key) === "1";
  } catch {
    return false;
  }
};

export function FinishCar({
  vehicle,
  canFix,
  onEdit,
}: {
  vehicle: VehicleRecord;
  canFix: (fix: Fix) => boolean;
  onEdit: (kind: EditKind) => void;
}) {
  const [hidden, setHidden] = useState(() => read(KEYS.hidden + vehicle.id));
  const [unlimited, setUnlimited] = useState(() => read(KEYS.unlimited + vehicle.id));
  const keep = (key: string, set: (v: boolean) => void) => {
    set(true);
    try {
      window.localStorage.setItem(key + vehicle.id, "1");
    } catch {
      /* it will just ask again next visit */
    }
  };

  const items = finishItems(vehicle, todayISO(), unlimited).filter((i) => canFix(i.fix));
  if (hidden || !items.length) return null;

  return (
    <section className={cn(cardCls, "bg-primary/[0.05] px-5 py-4")} data-tour="vehicle-finish" aria-label="Finish this car">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-foreground">
            Finish this car: {items.length} {items.length === 1 ? "thing" : "things"} left
          </h2>
          <p className="text-sm text-muted-foreground">You can already rent it out.</p>
        </div>
        <Button variant="ghost" size="sm" className="-mr-2 shrink-0" onClick={() => keep(KEYS.hidden, setHidden)}>
          Not now
        </Button>
      </div>
      <ul className="mt-2 divide-y divide-border">
        {items.map((i) => (
          <li key={i.key} className="flex items-center gap-3 py-2.5 max-sm:flex-wrap">
            <div className="min-w-0 flex-1 max-sm:basis-[60%]">
              <p className="text-sm font-medium text-foreground">{i.text}</p>
              <p className="text-xs text-muted-foreground">{i.why}</p>
            </div>
            {i.key === "miles" && (
              <Button variant="ghost" size="sm" className="shrink-0 max-sm:order-last max-sm:-ml-3" onClick={() => keep(KEYS.unlimited, setUnlimited)}>
                Keep unlimited
              </Button>
            )}
            <Button variant="outline" size="sm" className="shrink-0" onClick={() => onEdit(i.fix)}>
              Add
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
