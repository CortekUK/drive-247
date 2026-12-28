"use client";

/** The windows that open from the car page's address: Status, Activity, Block dates, Pause and Retire. */

import { useState } from "react";
import { Banknote, FileText, History, Plus, Receipt, Wrench } from "lucide-react";
import { SteeringWheel } from "@/components/ui/steering-wheel";
import { Button } from "@/components/ui-v2/button";
import type { BlockedDate } from "@/hooks/use-blocked-dates";
import type { VehicleEvent } from "@/hooks/use-vehicle-events";
import { CarWindow, WindowBody, WindowForm } from "./car-window";
import { AffixInput, Aside, Field, NumberInput, TextInput, fmtDate, fmtDateTime, textareaCls, todayISO, useFmt } from "./kit";
import type { VehicleRecord } from "./use-vehicle-record";
import { FixButton } from "./vehicle-head";
import { blockDraftProblem, type Fix, type OffSiteReason } from "./vehicle-rules";
import type { VehicleWindow } from "./vehicle-view";

export type Retirement = {
  disposal_date: string;
  sale_proceeds: number;
  disposal_buyer?: string;
  disposal_notes?: string;
};

export function VehicleWindows({
  open,
  onClose,
  openWindow,
  vehicle,
  canEdit,
  status,
  reasons,
  canFix,
  onFix,
  events,
  eventsLoading,
  blockedDates,
  onBlock,
  onPause,
  onResume,
  openRental,
  onRetire,
  isRetiring,
}: {
  open: VehicleWindow | null;
  onClose: () => void;
  openWindow: (w: VehicleWindow) => void;
  vehicle: VehicleRecord;
  canEdit: boolean;
  status: string;
  reasons: OffSiteReason[];
  canFix: (fix: Fix) => boolean;
  onFix: (fix: Fix) => void;
  events: VehicleEvent[];
  eventsLoading: boolean;
  blockedDates: BlockedDate[];
  onBlock: (from: string, to: string, reason: string) => void;
  onPause: (reason: string) => void;
  onResume: () => void;
  /** Why it can't be retired yet: out with a customer, booked ahead, or nothing in the way. */
  openRental: "out" | "booked" | null;
  onRetire: (r: Retirement) => void;
  isRetiring: boolean;
}) {
  const retired = !!vehicle.is_disposed;
  return (
    <>
      <CarWindow open={open === "status"} onClose={onClose} title={status} tour="vehicle-status-window">
        <WindowBody>
          {reasons.length === 0 ? (
            <p className="text-sm text-muted-foreground">{SAYS[status] ?? SAYS.Available}</p>
          ) : retired ? (
            <p className="text-sm text-muted-foreground">
              It left your fleet{vehicle.disposal_date ? ` on ${fmtDate(vehicle.disposal_date)}` : ""}. Customers can&rsquo;t see it or
              book it.
            </p>
          ) : (
            <>
              <p className="text-sm text-muted-foreground">Customers can&rsquo;t see it on your website because:</p>
              <ul className="divide-y divide-foreground/5">
                {reasons.map((r) => (
                  <li key={r.key} className="flex items-center justify-between gap-3 py-3 text-sm">
                    <span className="min-w-0 [overflow-wrap:anywhere]">{r.text}</span>
                    {r.fix && canFix(r.fix) && <FixButton fix={r.fix} onFix={onFix} />}
                  </li>
                ))}
              </ul>
            </>
          )}
          {canEdit && !retired && !vehicle.is_paused && (
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs text-muted-foreground">Pause takes it off your website. Nothing is deleted.</p>
              <Button variant="outline" size="sm" className="shrink-0" onClick={() => openWindow("pause")}>
                Pause
              </Button>
            </div>
          )}
        </WindowBody>
      </CarWindow>

      <CarWindow open={open === "activity"} onClose={onClose} title="Activity" tour="vehicle-activity-window">
        <WindowBody>
          <Activity events={events} loading={eventsLoading} />
        </WindowBody>
      </CarWindow>

      <CarWindow
        open={open === "block" && canEdit && !retired}
        onClose={onClose}
        title="Block dates"
        note="Customers can't book this car on these days. It stays on your website."
        tour="vehicle-block-window"
      >
        <BlockForm existing={blockedDates} onBlock={onBlock} onClose={onClose} />
      </CarWindow>

      <CarWindow
        open={open === "pause" && canEdit && !retired}
        onClose={onClose}
        title={vehicle.is_paused ? "Paused" : "Pause this car"}
        note={
          vehicle.is_paused
            ? `${vehicle.paused_reason || "No reason given"}${vehicle.paused_at ? `. Since ${fmtDate(vehicle.paused_at)}` : ""}.`
            : "It leaves your website until you resume it. Rentals already under way carry on."
        }
        tour="vehicle-pause-window"
      >
        {vehicle.is_paused ? (
          <WindowForm
            saveLabel="Resume"
            onSave={() => {
              onResume();
              onClose();
            }}
            onCancel={onClose}
          >
            <p className="text-sm">Resume puts it back on your website.</p>
          </WindowForm>
        ) : (
          <PauseForm onPause={onPause} onClose={onClose} />
        )}
      </CarWindow>

      <CarWindow
        open={open === "retire" && canEdit && !retired}
        onClose={onClose}
        title="Retire this car"
        note="Sold it? It leaves your fleet and your website. Its rentals and history stay, and you can undo this."
        tour="vehicle-retire-window"
      >
        <RetireForm vehicle={vehicle} openRental={openRental} onRetire={onRetire} busy={isRetiring} onClose={onClose} />
      </CarWindow>
    </>
  );
}

/** What each status means when the car is on the website. */
const SAYS: Record<string, string> = {
  Available: "Customers can see it on your website and book it.",
  Rented: "It is out with a customer. It stays on your website, and later dates can still be booked.",
  Reserved: "A customer has booked it and has not picked it up yet. Other dates can still be booked.",
};

const EVENT_ICON: Record<string, React.ComponentType<{ className?: string }>> = {
  acquisition_created: Plus,
  acquisition_updated: Banknote,
  rental_started: SteeringWheel,
  rental_ended: SteeringWheel,
  expense_added: Receipt,
  expense_removed: Receipt,
  fine_assigned: Receipt,
  fine_closed: Receipt,
  file_uploaded: FileText,
  file_deleted: FileText,
  service_added: Wrench,
  service_updated: Wrench,
  service_removed: Wrench,
  disposal: Banknote,
};

function Activity({ events, loading }: { events: VehicleEvent[]; loading: boolean }) {
  if (loading) return <p className="text-sm text-muted-foreground">Loading…</p>;
  if (events.length === 0) return <p className="text-sm text-muted-foreground">Nothing has happened yet.</p>;
  return (
    <ol className="relative ml-2 space-y-4 border-l border-foreground/10 pl-6">
      {events.map((e) => {
        const Icon = EVENT_ICON[e.event_type] ?? History;
        return (
          <li key={e.id} className="relative">
            <span className="absolute top-0.5 -left-[34px] flex size-5 items-center justify-center rounded-full bg-popover ring-1 ring-foreground/10">
              <Icon className="size-3 text-muted-foreground" />
            </span>
            <p className="text-sm font-medium [overflow-wrap:anywhere]">{e.event_type === "service_removed" ? `Removed service: ${e.summary}` : e.summary}</p>
            <p className="mt-0.5 text-xs text-muted-foreground">{fmtDateTime(e.event_date)}</p>
          </li>
        );
      })}
    </ol>
  );
}

function BlockForm({
  existing,
  onBlock,
  onClose,
}: {
  existing: BlockedDate[];
  onBlock: (from: string, to: string, reason: string) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState({ from: "", to: "", reason: "" });
  const problem = blockDraftProblem(draft, existing, todayISO());
  return (
    <WindowForm
      saveLabel="Block"
      problem={problem}
      disabled={!!problem || !draft.from || !draft.to || !draft.reason.trim()}
      onSave={() => {
        onBlock(draft.from, draft.to, draft.reason.trim());
        onClose();
      }}
      onCancel={onClose}
    >
      <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
        <Field label="First day">
          <AffixInput
            type="date"
            value={draft.from}
            // The last day follows the first until it is chosen, so one day is one pick.
            onChange={(v) => setDraft((d) => ({ ...d, from: v, to: !d.to || d.to === d.from ? v : d.to }))}
          />
        </Field>
        <Field label="Last day">
          <AffixInput type="date" value={draft.to} onChange={(v) => setDraft((d) => ({ ...d, to: v }))} />
        </Field>
      </div>
      <Field label="Reason">
        <TextInput value={draft.reason} onChange={(v) => setDraft((d) => ({ ...d, reason: v }))} placeholder="In for repair" />
      </Field>
    </WindowForm>
  );
}

function PauseForm({ onPause, onClose }: { onPause: (reason: string) => void; onClose: () => void }) {
  const [reason, setReason] = useState("");
  return (
    <WindowForm
      saveLabel="Pause"
      disabled={!reason.trim()}
      onSave={() => {
        onPause(reason.trim());
        onClose();
      }}
      onCancel={onClose}
    >
      <Field label="Reason" hint="Only your staff see this.">
        <TextInput value={reason} onChange={setReason} placeholder="Waiting for new tires" />
      </Field>
    </WindowForm>
  );
}

function RetireForm({
  vehicle,
  openRental,
  onRetire,
  busy,
  onClose,
}: {
  vehicle: VehicleRecord;
  openRental: "out" | "booked" | null;
  onRetire: (r: Retirement) => void;
  busy: boolean;
  onClose: () => void;
}) {
  const fmt = useFmt();
  const [draft, setDraft] = useState({ date: todayISO(), buyer: "", proceeds: 0, notes: "" });

  /** A car can't be sold before it was acquired, or on a day that hasn't come yet. */
  const acquired = (vehicle.acquisition_date ?? vehicle.finance_start_date ?? "").slice(0, 10);
  const problem = !draft.date
    ? null
    : draft.date > todayISO()
      ? "That day hasn't come yet. Record the sale on or after the day it happens."
      : acquired && draft.date < acquired
        ? `That's before you got the car (${fmtDate(acquired)}).`
        : null;

  return (
    <WindowForm
      saveLabel={busy ? "Retiring…" : "Retire"}
      problem={problem}
      disabled={!!openRental || busy || !draft.date || !!problem}
      onSave={() =>
        onRetire({
          disposal_date: draft.date,
          sale_proceeds: draft.proceeds,
          disposal_buyer: draft.buyer.trim() || undefined,
          disposal_notes: draft.notes.trim() || undefined,
        })
      }
      onCancel={onClose}
    >
      {openRental && (
        <Aside tone="warning">
          {openRental === "out"
            ? "It is still out with a customer. Close that rental first."
            : "A customer has booked it. Cancel that booking or move it to another car first."}
        </Aside>
      )}
      <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
        <Field label="Sold on">
          <AffixInput type="date" value={draft.date} onChange={(v) => setDraft((d) => ({ ...d, date: v }))} />
        </Field>
        <Field label="Sold for">
          <NumberInput
            value={draft.proceeds || null}
            onChange={(n) => setDraft((d) => ({ ...d, proceeds: n }))}
            prefix={fmt.currencySymbol}
            placeholder="0"
          />
        </Field>
      </div>
      <Field label="Buyer">
        <TextInput value={draft.buyer} onChange={(v) => setDraft((d) => ({ ...d, buyer: v }))} placeholder="Name of the buyer" />
      </Field>
      <Field label="Notes">
        <textarea
          value={draft.notes}
          onChange={(e) => setDraft((d) => ({ ...d, notes: e.target.value }))}
          rows={2}
          className={textareaCls}
        />
      </Field>
    </WindowForm>
  );
}
