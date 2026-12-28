"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  pointerWithin,
  useSensor,
  useSensors,
  useDraggable,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  horizontalListSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { formatDistanceToNowStrict } from "date-fns";
import { ArrowLeft, ArrowRight, Mail, MoreHorizontal, Pencil, Plus, Trash2 } from "lucide-react";
import { StageAutomationsDialog } from "./stage-automations-dialog";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui-v2/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui-v2/dialog";
import { Button } from "@/components/ui-v2/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui-v2/select";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { SourceMark } from "./brand-marks";
import { LostReasonDialog } from "./lost-reason-dialog";
import {
  isQuiet,
  leadDisplayName,
  MAX_STAGE_NAME,
  MAX_STAGES,
  type GrowthBoard,
  type GrowthLead,
  type GrowthStage,
  type LostReason,
} from "./use-growth-board";

const COL = "col:";
const colId = (id: string) => `${COL}${id}`;
const isCol = (id: unknown) => String(id).startsWith(COL);
const stageOf = (id: unknown) => String(id).slice(COL.length);

export function LeadsBoard({
  board,
  onOpenLead,
  onAddLead,
  fill = false,
}: {
  board: GrowthBoard;
  onOpenLead: (id: string) => void;
  onAddLead: () => void;
  fill?: boolean;
}) {
  const { stages, leads, canEdit } = board;
  const { toast } = useToast();
  const [active, setActive] = useState<{ kind: "lead"; lead: GrowthLead } | { kind: "stage"; stage: GrowthStage } | null>(null);
  const [removing, setRemoving] = useState<GrowthStage | null>(null);
  const [lostFor, setLostFor] = useState<string | null>(null); // a card dropped on Lost, awaiting a reason

  // Sideways scroll with a soft fade on the cut edge (no bar drawn).
  const rowRef = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState({ left: false, right: false });
  useEffect(() => {
    const row = rowRef.current;
    if (!row) return;
    const check = () => {
      const left = row.scrollLeft > 2;
      const right = row.scrollLeft + row.clientWidth < row.scrollWidth - 2;
      setMore((m) => (m.left === left && m.right === right ? m : { left, right }));
    };
    check();
    row.addEventListener("scroll", check, { passive: true });
    const ro = new ResizeObserver(check);
    ro.observe(row);
    for (const child of Array.from(row.children)) ro.observe(child);
    return () => {
      row.removeEventListener("scroll", check);
      ro.disconnect();
    };
  }, [stages.length]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const byStage = useMemo(() => {
    const map = new Map<string, GrowthLead[]>();
    for (const s of stages) map.set(s.id, []);
    // Already ordered by last_activity_at desc from the query.
    for (const l of leads) map.get(l.stageId)?.push(l);
    return map;
  }, [stages, leads]);

  const roleById = useMemo(() => new Map(stages.map((s) => [s.id, s.role])), [stages]);

  const onDragStart = (e: DragStartEvent) => {
    if (isCol(e.active.id)) {
      const stage = stages.find((s) => s.id === stageOf(e.active.id));
      if (stage) setActive({ kind: "stage", stage });
    } else {
      const lead = leads.find((l) => l.id === e.active.id);
      if (lead) setActive({ kind: "lead", lead });
    }
  };

  const onDragEnd = ({ active: a, over }: DragEndEvent) => {
    setActive(null);
    if (!over) return;

    // Reordering a column.
    if (isCol(a.id)) {
      if (!isCol(over.id) || a.id === over.id) return;
      const from = stages.findIndex((s) => s.id === stageOf(a.id));
      const to = stages.findIndex((s) => s.id === stageOf(over.id));
      if (from < 0 || to < 0) return;
      const next = [...stages];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      // Job stages must keep their place; the DB validates too.
      if (next[0]?.role !== "new" || next[next.length - 1]?.role !== "lost" || next[next.length - 2]?.role !== "booked") {
        return;
      }
      board.setStageOrder(next.map((s) => s.id)).catch(() => toast({ title: "Could not reorder", variant: "destructive" }));
      return;
    }

    // Moving a card to another stage.
    const lead = leads.find((l) => l.id === a.id);
    if (!lead) return;
    const toStage = stageOf(over.id);
    if (!isCol(over.id) || toStage === lead.stageId) return;
    if (roleById.get(toStage) === "lost") {
      setLostFor(lead.id); // ask for a reason before the move
      return;
    }
    board.moveLead(lead.id, toStage).catch(() => toast({ title: "Could not move the card", variant: "destructive" }));
  };

  const tryAddStage = (name: string) => {
    const clean = name.trim();
    if (clean.length < 1 || clean.length > MAX_STAGE_NAME) {
      toast({ title: `A name is 1 to ${MAX_STAGE_NAME} characters`, variant: "destructive" });
      return;
    }
    if (stages.some((s) => s.name.trim().toLowerCase() === clean.toLowerCase())) {
      toast({ title: "Two stages cannot share a name", variant: "destructive" });
      return;
    }
    board.addStage(clean).catch(() => toast({ title: "Could not add the stage", variant: "destructive" }));
  };

  const tryRename = (stage: GrowthStage, name: string) => {
    const clean = name.trim();
    if (clean.length < 1 || clean.length > MAX_STAGE_NAME) return;
    if (clean.toLowerCase() === stage.name.trim().toLowerCase()) return;
    if (stages.some((s) => s.id !== stage.id && s.name.trim().toLowerCase() === clean.toLowerCase())) {
      toast({ title: "Two stages cannot share a name", variant: "destructive" });
      return;
    }
    board.renameStage(stage.id, clean).catch(() => toast({ title: "Could not rename", variant: "destructive" }));
  };

  const confirmRemove = (stage: GrowthStage) => {
    const count = (byStage.get(stage.id) ?? []).length;
    if (count === 0) {
      board.removeStage(stage.id).catch(() => toast({ title: "Could not remove the stage", variant: "destructive" }));
    } else {
      setRemoving(stage);
    }
  };

  const moveStageBy = (stage: GrowthStage, delta: number) => {
    const idx = stages.findIndex((s) => s.id === stage.id);
    const next = [...stages];
    const [moved] = next.splice(idx, 1);
    next.splice(idx + delta, 0, moved);
    if (next[0]?.role !== "new" || next[next.length - 1]?.role !== "lost" || next[next.length - 2]?.role !== "booked") return;
    board.setStageOrder(next.map((s) => s.id)).catch(() => toast({ title: "Could not reorder", variant: "destructive" }));
  };

  const atMax = stages.length >= MAX_STAGES;

  return (
    <>
      <DndContext sensors={sensors} collisionDetection={pointerWithin} onDragStart={onDragStart} onDragEnd={onDragEnd} onDragCancel={() => setActive(null)}>
        <div className={cn("relative", fill && "h-full")}>
          <div
            ref={rowRef}
            className={cn(
              "-mx-1 flex items-start gap-3 overflow-x-auto px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
              fill ? "h-full" : "pb-6",
            )}
          >
            <SortableContext items={stages.map((s) => colId(s.id))} strategy={horizontalListSortingStrategy}>
              {stages.map((stage, i) => (
                <StageColumn
                  key={stage.id}
                  stage={stage}
                  index={i}
                  stageCount={stages.length}
                  leads={byStage.get(stage.id) ?? []}
                  canEdit={canEdit}
                  onOpenLead={onOpenLead}
                  onRename={(name) => tryRename(stage, name)}
                  onRemove={() => confirmRemove(stage)}
                  onMoveLeft={() => moveStageBy(stage, -1)}
                  onMoveRight={() => moveStageBy(stage, 1)}
                  fill={fill}
                />
              ))}
            </SortableContext>
            {canEdit && <AddStage disabled={atMax} onAdd={tryAddStage} atMax={atMax} />}
          </div>
          <div aria-hidden className={cn("pointer-events-none absolute inset-y-0 -left-1 w-10 bg-gradient-to-r from-background to-transparent transition-opacity", more.left ? "opacity-100" : "opacity-0")} />
          <div aria-hidden className={cn("pointer-events-none absolute inset-y-0 -right-1 w-10 bg-gradient-to-l from-background to-transparent transition-opacity", more.right ? "opacity-100" : "opacity-0")} />
        </div>

        <DragOverlay dropAnimation={{ duration: 180, easing: "cubic-bezier(0.2, 0, 0, 1)" }}>
          {active?.kind === "lead" ? (
            <LeadCardView lead={active.lead} stageRole="custom" lifted />
          ) : active?.kind === "stage" ? (
            <div className="w-[272px] rounded-2xl bg-background p-2 shadow-xl ring-1 ring-foreground/10">
              <StageHeaderLabel name={active.stage.name} count={(byStage.get(active.stage.id) ?? []).length} />
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>

      <RemoveStageDialog
        stage={removing}
        others={stages.filter((s) => s.id !== removing?.id)}
        count={removing ? (byStage.get(removing.id) ?? []).length : 0}
        onOpenChange={(o) => !o && setRemoving(null)}
        onConfirm={(moveToId) => {
          if (removing) board.removeStage(removing.id, moveToId).catch(() => toast({ title: "Could not remove the stage", variant: "destructive" }));
          setRemoving(null);
        }}
      />

      <LostReasonDialog
        open={!!lostFor}
        onOpenChange={(o) => !o && setLostFor(null)}
        onConfirm={(reason: LostReason, note) => {
          if (lostFor) board.markLost(lostFor, reason, note).catch(() => toast({ title: "Could not mark lost", variant: "destructive" }));
          setLostFor(null);
        }}
      />
    </>
  );
}

/* ── a stage column ───────────────────────────────────────────────────── */

function StageHeaderLabel({ name, count }: { name: string; count: number }) {
  return (
    <div className="flex min-w-0 items-center gap-2">
      <span className="truncate text-[13px] font-medium text-foreground">{name}</span>
      <span className="text-xs tabular-nums text-muted-foreground">{count}</span>
    </div>
  );
}

function StageColumn({
  stage,
  index,
  stageCount,
  leads,
  canEdit,
  onOpenLead,
  onRename,
  onRemove,
  onMoveLeft,
  onMoveRight,
  fill,
}: {
  stage: GrowthStage;
  index: number;
  stageCount: number;
  leads: GrowthLead[];
  canEdit: boolean;
  onOpenLead: (id: string) => void;
  onRename: (name: string) => void;
  onRemove: () => void;
  onMoveLeft: () => void;
  onMoveRight: () => void;
  fill: boolean;
}) {
  const isJob = stage.role !== "custom";
  const { setNodeRef, attributes, listeners, transform, transition, isDragging } = useSortable({
    id: colId(stage.id),
    disabled: !canEdit || isJob, // job stages never move
  });
  const [renaming, setRenaming] = useState(false);
  const [autoOpen, setAutoOpen] = useState(false);
  const renameAfterMenu = useRef(false);

  // Follow-ups never run once a card is Booked or Lost; the mail icon is hidden there.
  const canAutomate = stage.role !== "booked" && stage.role !== "lost";

  // A custom stage may move only within [after New .. before Booked].
  const canMoveLeft = canEdit && !isJob && index > 1;
  const canMoveRight = canEdit && !isJob && index < stageCount - 2;

  return (
    <section
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      aria-label={`${stage.name}, ${leads.length} ${leads.length === 1 ? "lead" : "leads"}`}
      className={cn(
        "group/col flex min-w-[220px] max-w-[440px] flex-1 basis-0 flex-col rounded-2xl bg-muted/40 p-2",
        fill && "max-h-full",
        isDragging && "opacity-40",
      )}
    >
      <div className="flex h-8 items-center justify-between gap-1 px-1">
        {renaming ? (
          <RenameInput
            initial={stage.name}
            onDone={(name) => {
              if (name !== null) onRename(name);
              setRenaming(false);
            }}
          />
        ) : (
          <div
            {...(canEdit && !isJob ? attributes : {})}
            {...(canEdit && !isJob ? listeners : {})}
            aria-label={isJob ? stage.name : `Move stage ${stage.name}`}
            onDoubleClick={() => canEdit && setRenaming(true)}
            className={cn(
              "flex h-full min-w-0 flex-1 items-center rounded-md outline-none focus-visible:ring-2 focus-visible:ring-primary/40",
              canEdit && !isJob && "cursor-grab active:cursor-grabbing",
            )}
          >
            <StageHeaderLabel name={stage.name} count={leads.length} />
          </div>
        )}

        {canAutomate && (
          <button
            type="button"
            aria-label={`${stage.name} follow-ups`}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => setAutoOpen(true)}
            className={cn(
              "flex size-6 shrink-0 items-center justify-center rounded-md hover:bg-foreground/5",
              stage.automationsOn ? "text-primary" : "text-muted-foreground opacity-0 transition-opacity group-hover/col:opacity-100",
            )}
          >
            <Mail className="size-4" />
          </button>
        )}

        {canEdit && (
          <div
            onPointerDown={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.stopPropagation()}
            className="flex shrink-0 items-center opacity-0 transition-opacity focus-within:opacity-100 group-hover/col:opacity-100 has-[[data-state=open]]:opacity-100"
          >
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button type="button" aria-label={`${stage.name} options`} className="flex size-6 items-center justify-center rounded-md text-muted-foreground hover:bg-foreground/5 hover:text-foreground">
                  <MoreHorizontal className="size-4" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="start"
                className="w-48"
                onCloseAutoFocus={(e) => {
                  if (!renameAfterMenu.current) return;
                  renameAfterMenu.current = false;
                  e.preventDefault();
                  setRenaming(true);
                }}
              >
                <DropdownMenuItem onSelect={() => (renameAfterMenu.current = true)}>
                  <Pencil /> Rename
                </DropdownMenuItem>
                {!isJob && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem disabled={!canMoveLeft} onSelect={onMoveLeft}>
                      <ArrowLeft /> Move left
                    </DropdownMenuItem>
                    <DropdownMenuItem disabled={!canMoveRight} onSelect={onMoveRight}>
                      <ArrowRight /> Move right
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem variant="destructive" onSelect={onRemove}>
                      <Trash2 /> Remove stage
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        )}
      </div>

      <div className={cn("mt-1 flex min-h-[48px] flex-col gap-1.5", fill && "-mx-1 min-h-0 flex-1 overflow-y-auto px-1 py-px [scrollbar-width:none] [&::-webkit-scrollbar]:hidden")}>
        {leads.map((lead) => (
          <DraggableLead key={lead.id} lead={lead} stageRole={stage.role} canEdit={canEdit} onOpen={() => onOpenLead(lead.id)} />
        ))}
      </div>

      {canAutomate && (
        <StageAutomationsDialog
          stageId={stage.id}
          stageName={stage.name}
          automationsOn={stage.automationsOn}
          canEdit={canEdit}
          open={autoOpen}
          onOpenChange={setAutoOpen}
        />
      )}
    </section>
  );
}

function RenameInput({ initial, onDone }: { initial: string; onDone: (name: string | null) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState(initial);
  useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, []);
  return (
    <input
      ref={ref}
      value={value}
      maxLength={MAX_STAGE_NAME}
      aria-label="Stage name"
      onChange={(e) => setValue(e.target.value)}
      onPointerDown={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Enter") onDone(value.trim() || null);
        if (e.key === "Escape") onDone(null);
      }}
      onBlur={() => onDone(value.trim() || null)}
      className="h-7 min-w-0 flex-1 rounded-md bg-background px-2 text-[13px] font-medium outline-none ring-1 ring-primary/40"
    />
  );
}

function AddStage({ onAdd, disabled, atMax }: { onAdd: (name: string) => void; disabled: boolean; atMax: boolean }) {
  const [adding, setAdding] = useState(false);
  const [value, setValue] = useState("");
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (adding) ref.current?.focus();
  }, [adding]);

  const commit = () => {
    if (value.trim()) onAdd(value);
    setValue("");
    setAdding(false);
  };

  if (atMax) {
    return <p className="mt-2 w-[180px] shrink-0 px-2 text-xs text-muted-foreground">Ten stages is the most a board can have.</p>;
  }

  return adding ? (
    <div className="w-[220px] shrink-0 rounded-2xl p-2 ring-1 ring-foreground/10">
      <input
        ref={ref}
        value={value}
        maxLength={MAX_STAGE_NAME}
        placeholder="Stage name"
        aria-label="New stage name"
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit();
          if (e.key === "Escape") {
            setValue("");
            setAdding(false);
          }
        }}
        onBlur={commit}
        className="h-8 w-full rounded-lg bg-transparent px-2 text-[13px] outline-none placeholder:text-muted-foreground"
      />
    </div>
  ) : (
    <button
      type="button"
      disabled={disabled}
      onClick={() => setAdding(true)}
      aria-label="Add stage"
      title="Add stage"
      className="mt-2 flex size-8 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-foreground/[0.05] hover:text-foreground disabled:opacity-40"
    >
      <Plus className="size-4" />
    </button>
  );
}

/* ── a lead card ──────────────────────────────────────────────────────── */

function DraggableLead({
  lead,
  stageRole,
  canEdit,
  onOpen,
}: {
  lead: GrowthLead;
  stageRole: GrowthStage["role"];
  canEdit: boolean;
  onOpen: () => void;
}) {
  const { setNodeRef, attributes, listeners, transform, isDragging } = useDraggable({ id: lead.id, disabled: !canEdit });
  return (
    <div
      ref={setNodeRef}
      style={transform ? { transform: CSS.Translate.toString(transform) } : undefined}
      {...(canEdit ? attributes : {})}
      {...(canEdit ? listeners : {})}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          onOpen();
          return;
        }
        listeners?.onKeyDown?.(e as never);
      }}
      className={cn("rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-primary/40", isDragging && "opacity-30")}
    >
      <LeadCardView lead={lead} stageRole={stageRole} />
    </div>
  );
}

function interestOf(lead: GrowthLead) {
  return lead.answers.find((a) => /car/i.test(a.question))?.answer ?? "";
}

function LeadCardView({ lead, stageRole, lifted = false }: { lead: GrowthLead; stageRole: GrowthStage["role"]; lifted?: boolean }) {
  const interest = interestOf(lead);
  const quiet = isQuiet(lead, stageRole);
  return (
    <div
      className={cn(
        "cursor-pointer rounded-xl bg-background px-3 py-2.5 ring-1 ring-foreground/[0.07] transition-shadow hover:ring-foreground/15",
        lifted && "w-[256px] rotate-[1.5deg] cursor-grabbing shadow-lg ring-foreground/15",
      )}
    >
      <div className="flex items-center gap-2">
        <p className="min-w-0 flex-1 truncate text-[13px] font-medium text-foreground">{leadDisplayName(lead)}</p>
        {lead.isTest && <span className="shrink-0 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-400">Test</span>}
        {lead.askedAgainCount > 0 && <span className="shrink-0 rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-primary">Asked again</span>}
      </div>
      {interest && <p className="mt-0.5 truncate text-xs text-muted-foreground">{interest}</p>}
      <div className="mt-2 flex items-center gap-1.5 text-[11px] text-muted-foreground">
        <SourceMark source={lead.source} className="size-3.5" />
        <span className="truncate">{formatDistanceToNowStrict(new Date(lead.lastActivityAt), { addSuffix: true })}</span>
        {quiet && (
          <span className="ml-auto inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
            <span className="size-1.5 rounded-full bg-amber-500" /> Quiet for 2 days
          </span>
        )}
      </div>
    </div>
  );
}

/* ── remove a stage that holds cards ─────────────────────────────────────── */

function RemoveStageDialog({
  stage,
  others,
  count,
  onOpenChange,
  onConfirm,
}: {
  stage: GrowthStage | null;
  others: GrowthStage[];
  count: number;
  onOpenChange: (open: boolean) => void;
  onConfirm: (moveToId: string) => void;
}) {
  const [moveTo, setMoveTo] = useState<string>("");
  useEffect(() => {
    if (stage) setMoveTo(others[0]?.id ?? "");
  }, [stage]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Dialog open={!!stage} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[420px]">
        <DialogHeader>
          <DialogTitle>Remove “{stage?.name}”?</DialogTitle>
          <DialogDescription>
            {count === 1 ? "Its lead needs" : `Its ${count} leads need`} a new stage. Pick where they go.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-1.5">
          <label className="text-sm text-muted-foreground">Move cards to</label>
          <Select value={moveTo} onValueChange={setMoveTo}>
            <SelectTrigger>
              <SelectValue placeholder="Choose a stage" />
            </SelectTrigger>
            <SelectContent>
              {others.map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="button" variant="destructive" disabled={!moveTo} onClick={() => onConfirm(moveTo)}>
            Move and remove
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
