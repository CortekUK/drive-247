"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  pointerWithin,
  rectIntersection,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  horizontalListSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { formatDistanceToNowStrict } from "date-fns";
import { ArrowLeft, ArrowRight, Check, MoreHorizontal, Pencil, Plus, Trash2 } from "lucide-react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui-v2/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui-v2/alert-dialog";
import { cn } from "@/lib/utils";
import { SourceMark } from "./brand-marks";
import { STAGE_COLORS, STAGE_COLOR_ORDER } from "./stage-colors";
import type { GrowthBoard, Lead, Stage } from "./growth-store";

const COL = "col:";
const colId = (id: string) => `${COL}${id}`;
const isCol = (id: unknown) => String(id).startsWith(COL);
const stageOf = (id: unknown) => String(id).slice(COL.length);

/**
 * Cards win over columns: with the pointer on a card, that card is the target;
 * anywhere else inside a column (its header, the gap under the last card, an
 * empty column) the column is. A column being dragged only ever meets columns.
 */
const collision: CollisionDetection = (args) => {
  const cols = args.droppableContainers.filter((c) => isCol(c.id));
  if (isCol(args.active.id)) return closestCenter({ ...args, droppableContainers: cols });
  const cards = args.droppableContainers.filter((c) => !isCol(c.id));
  const onCard = pointerWithin({ ...args, droppableContainers: cards });
  if (onCard.length) return onCard;
  const inCol = pointerWithin({ ...args, droppableContainers: cols });
  if (inCol.length) return inCol;
  return rectIntersection({ ...args, droppableContainers: cards });
};

export function LeadsBoard({
  board,
  visibleLeadIds,
  onOpenLead,
  onAddLead,
  fill = false,
}: {
  board: GrowthBoard;
  /** Set when the page search is narrowing the board; null shows every lead. */
  visibleLeadIds: Set<string> | null;
  onOpenLead: (id: string) => void;
  onAddLead: (stageId: string) => void;
  /** Full screen: the board takes the whole height and a long column scrolls
   *  inside itself instead of the page. */
  fill?: boolean;
}) {
  const { stages, leads } = board.state;
  const [active, setActive] = useState<{ kind: "lead"; lead: Lead } | { kind: "stage"; stage: Stage } | null>(null);
  const [deleting, setDeleting] = useState<Stage | null>(null);

  // More stages than fit: the row scrolls sideways with no bar drawn, so a
  // soft fade on the cut edge says there is more that way.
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
    // 5px before a press becomes a drag, so a click still opens the card.
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const byStage = useMemo(() => {
    const map = new Map<string, Lead[]>();
    for (const s of stages) map.set(s.id, []);
    for (const l of leads) {
      if (visibleLeadIds && !visibleLeadIds.has(l.id)) continue;
      map.get(l.stageId)?.push(l);
    }
    return map;
  }, [stages, leads, visibleLeadIds]);

  const onDragStart = (e: DragStartEvent) => {
    if (isCol(e.active.id)) {
      const stage = stages.find((s) => s.id === stageOf(e.active.id));
      if (stage) setActive({ kind: "stage", stage });
    } else {
      const lead = leads.find((l) => l.id === e.active.id);
      if (lead) setActive({ kind: "lead", lead });
    }
  };

  /** Crossing into another column moves the card there as you drag. */
  const onDragOver = ({ active: a, over }: DragOverEvent) => {
    if (!over || isCol(a.id)) return;
    const lead = leads.find((l) => l.id === a.id);
    if (!lead) return;
    const overStage = isCol(over.id) ? stageOf(over.id) : leads.find((l) => l.id === over.id)?.stageId;
    if (!overStage || overStage === lead.stageId) return;
    board.setLeads((all) => {
      const rest = all.filter((l) => l.id !== lead.id);
      const moved = { ...lead, stageId: overStage };
      if (!isCol(over.id)) {
        const at = rest.findIndex((l) => l.id === over.id);
        rest.splice(at < 0 ? rest.length : at, 0, moved);
        return rest;
      }
      // Dropped on the column itself: after its last card.
      let last = -1;
      rest.forEach((l, i) => {
        if (l.stageId === overStage) last = i;
      });
      rest.splice(last < 0 ? rest.length : last + 1, 0, moved);
      return rest;
    });
  };

  const onDragEnd = ({ active: a, over }: DragEndEvent) => {
    setActive(null);
    if (!over || a.id === over.id) return;
    if (isCol(a.id)) {
      if (!isCol(over.id)) return;
      const to = stages.findIndex((s) => s.id === stageOf(over.id));
      board.moveStage(stageOf(a.id), to);
      return;
    }
    if (isCol(over.id)) return;
    board.setLeads((all) => {
      const from = all.findIndex((l) => l.id === a.id);
      const to = all.findIndex((l) => l.id === over.id);
      if (from < 0 || to < 0 || all[from].stageId !== all[to].stageId) return all;
      return arrayMove(all, from, to);
    });
  };

  const confirmDelete = (stage: Stage) => {
    const count = leads.filter((l) => l.stageId === stage.id).length;
    if (count === 0) board.removeStage(stage.id);
    else setDeleting(stage);
  };

  const deletingCount = deleting ? leads.filter((l) => l.stageId === deleting.id).length : 0;
  const fallbackName = deleting ? stages.find((s) => s.id !== deleting.id)?.name ?? "" : "";

  return (
    <>
      <DndContext
        sensors={sensors}
        collisionDetection={collision}
        onDragStart={onDragStart}
        onDragOver={onDragOver}
        onDragEnd={onDragEnd}
        onDragCancel={() => setActive(null)}
      >
        {/* Columns share the page's width; past what fits, the row scrolls
            sideways (trackpad, Shift + wheel, or dragging a card to the edge)
            with no scroll bar drawn. */}
        <div className={cn("relative", fill && "h-full")}>
        <div
          ref={rowRef}
          className={cn(
            "-mx-1 flex items-start gap-3 overflow-x-auto px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
            fill ? "h-full" : "pb-6"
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
                board={board}
                onOpenLead={onOpenLead}
                onAddLead={() => onAddLead(stage.id)}
                onDelete={() => confirmDelete(stage)}
                fill={fill}
              />
            ))}
          </SortableContext>
          <AddStage onAdd={board.addStage} />
        </div>
        <div
          aria-hidden
          className={cn(
            "pointer-events-none absolute inset-y-0 -left-1 w-10 bg-gradient-to-r from-background to-transparent transition-opacity",
            more.left ? "opacity-100" : "opacity-0"
          )}
        />
        <div
          aria-hidden
          className={cn(
            "pointer-events-none absolute inset-y-0 -right-1 w-10 bg-gradient-to-l from-background to-transparent transition-opacity",
            more.right ? "opacity-100" : "opacity-0"
          )}
        />
        </div>

        <DragOverlay dropAnimation={{ duration: 180, easing: "cubic-bezier(0.2, 0, 0, 1)" }}>
          {active?.kind === "lead" ? (
            <LeadCardView lead={active.lead} lifted />
          ) : active?.kind === "stage" ? (
            <div className={cn("w-[272px] rounded-2xl p-2 shadow-xl ring-1 ring-foreground/10", "bg-background")}>
              <StagePill stage={active.stage} count={(byStage.get(active.stage.id) ?? []).length} />
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>

      <AlertDialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “{deleting?.name}”?</AlertDialogTitle>
            <AlertDialogDescription>
              {deletingCount === 1 ? "Its lead moves" : `Its ${deletingCount} leads move`} to {fallbackName}. No lead is lost.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                if (deleting) board.removeStage(deleting.id);
                setDeleting(null);
              }}
            >
              Delete stage
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

/* ── a stage ──────────────────────────────────────────────────────────── */

function StagePill({ stage, count }: { stage: Stage; count: number }) {
  const c = STAGE_COLORS[stage.color];
  return (
    <div className="flex min-w-0 items-center gap-2">
      <span className={cn("inline-flex min-w-0 items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium", c.pill)}>
        <span className={cn("size-1.5 shrink-0 rounded-full", c.dot)} />
        <span className="truncate">{stage.name}</span>
      </span>
      <span className="text-xs tabular-nums text-muted-foreground">{count}</span>
    </div>
  );
}

function StageColumn({
  stage,
  index,
  stageCount,
  leads,
  board,
  onOpenLead,
  onAddLead,
  onDelete,
  fill,
}: {
  stage: Stage;
  index: number;
  stageCount: number;
  leads: Lead[];
  board: GrowthBoard;
  onOpenLead: (id: string) => void;
  onAddLead: () => void;
  onDelete: () => void;
  fill: boolean;
}) {
  const { setNodeRef, attributes, listeners, transform, transition, isDragging } = useSortable({ id: colId(stage.id) });
  const [renaming, setRenaming] = useState(false);
  // Rename from the menu opens the field only once the menu has closed: the
  // menu hands focus back to its button as it shuts, which would blur (and so
  // close) a field opened any earlier.
  const renameAfterMenu = useRef(false);
  const c = STAGE_COLORS[stage.color];

  return (
    <section
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      aria-label={`${stage.name}, ${leads.length} ${leads.length === 1 ? "lead" : "leads"}`}
      className={cn(
        "group/col flex min-w-[220px] max-w-[440px] flex-1 basis-0 flex-col rounded-2xl p-2",
        fill && "max-h-full",
        c.wash,
        isDragging && "opacity-40"
      )}
    >
      {/* Header: drag it to reorder stages. */}
      <div className="flex h-8 items-center justify-between gap-1 px-1">
        {renaming ? (
          <RenameInput
            initial={stage.name}
            onDone={(name) => {
              if (name !== null) board.renameStage(stage.id, name);
              setRenaming(false);
            }}
          />
        ) : (
          // The drag handle is the name and the space after it. The two
          // buttons sit beside it, not inside it: a handle is a button, and a
          // button inside a button is invisible to a screen reader.
          <div
            {...attributes}
            {...listeners}
            aria-label={`Move stage ${stage.name}`}
            onDoubleClick={() => setRenaming(true)}
            className="flex h-full min-w-0 flex-1 cursor-grab items-center rounded-md outline-none focus-visible:ring-2 focus-visible:ring-primary/40 active:cursor-grabbing"
          >
            <StagePill stage={stage} count={leads.length} />
          </div>
        )}

        {/* Pressing these never starts a stage drag. */}
        <div
          onPointerDown={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
          className="flex shrink-0 items-center opacity-0 transition-opacity focus-within:opacity-100 group-hover/col:opacity-100 has-[[data-state=open]]:opacity-100"
        >
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label={`${stage.name} options`}
                className="flex size-6 items-center justify-center rounded-md text-muted-foreground hover:bg-foreground/5 hover:text-foreground"
              >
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
              <DropdownMenuSub>
                <DropdownMenuSubTrigger>
                  <span className={cn("ml-0.5 mr-0.5 size-2.5 rounded-full", c.dot)} /> Colour
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent className="w-40">
                  {STAGE_COLOR_ORDER.map((key) => (
                    <DropdownMenuItem key={key} onSelect={() => board.recolorStage(stage.id, key)}>
                      <span className={cn("size-3 rounded-[4px]", STAGE_COLORS[key].dot)} />
                      {STAGE_COLORS[key].label}
                      {stage.color === key && <Check className="ml-auto" />}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuSubContent>
              </DropdownMenuSub>
              <DropdownMenuSeparator />
              <DropdownMenuItem disabled={index === 0} onSelect={() => board.moveStage(stage.id, index - 1)}>
                <ArrowLeft /> Move left
              </DropdownMenuItem>
              <DropdownMenuItem disabled={index === stageCount - 1} onSelect={() => board.moveStage(stage.id, index + 1)}>
                <ArrowRight /> Move right
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" disabled={stageCount <= 1} onSelect={onDelete}>
                <Trash2 /> Delete stage
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <button
            type="button"
            aria-label={`Add a lead to ${stage.name}`}
            onClick={onAddLead}
            className="flex size-6 items-center justify-center rounded-md text-muted-foreground hover:bg-foreground/5 hover:text-foreground"
          >
            <Plus className="size-4" />
          </button>
        </div>
      </div>

      <SortableContext items={leads.map((l) => l.id)} strategy={verticalListSortingStrategy}>
        <div className={cn("mt-1 flex min-h-[48px] flex-col gap-1.5", fill && "-mx-1 min-h-0 flex-1 overflow-y-auto px-1 py-px")}>
          {leads.map((lead) => (
            <SortableLead key={lead.id} lead={lead} onOpen={() => onOpenLead(lead.id)} />
          ))}
        </div>
      </SortableContext>

      <button
        type="button"
        onClick={onAddLead}
        className="mt-1 flex h-8 items-center gap-1.5 rounded-lg px-2 text-[13px] text-muted-foreground transition-colors hover:bg-foreground/5 hover:text-foreground"
      >
        <Plus className="size-3.5" /> New lead
      </button>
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
      maxLength={40}
      aria-label="Stage name"
      onChange={(e) => setValue(e.target.value)}
      onPointerDown={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Enter") onDone(value.trim() || null);
        if (e.key === "Escape") onDone(null);
      }}
      onBlur={() => onDone(value.trim() || null)}
      className="h-7 min-w-0 flex-1 rounded-md bg-background px-2 text-xs font-medium outline-none ring-1 ring-primary/40"
    />
  );
}

function AddStage({ onAdd }: { onAdd: (name: string) => void }) {
  const [adding, setAdding] = useState(false);
  const [value, setValue] = useState("");
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!adding) return;
    ref.current?.focus();
    ref.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [adding]);

  const commit = () => {
    if (value.trim()) onAdd(value);
    setValue("");
    setAdding(false);
  };

  return adding ? (
    <div className="w-[220px] shrink-0 rounded-2xl p-2 ring-1 ring-foreground/10">
      <input
        ref={ref}
        value={value}
        maxLength={40}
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
      onClick={() => setAdding(true)}
      aria-label="Add stage"
      title="Add stage"
      className="mt-2 flex size-8 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-foreground/[0.05] hover:text-foreground"
    >
      <Plus className="size-4" />
    </button>
  );
}

/* ── a lead card ──────────────────────────────────────────────────────── */

function SortableLead({ lead, onOpen }: { lead: Lead; onOpen: () => void }) {
  const { setNodeRef, attributes, listeners, transform, transition, isDragging } = useSortable({ id: lead.id });
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      {...attributes}
      {...listeners}
      onClick={onOpen}
      onKeyDown={(e) => {
        // Enter opens the card; Space picks it up (dnd-kit's own handler).
        if (e.key === "Enter") {
          e.preventDefault();
          onOpen();
          return;
        }
        listeners?.onKeyDown?.(e);
      }}
      className={cn("rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-primary/40", isDragging && "opacity-30")}
    >
      <LeadCardView lead={lead} />
    </div>
  );
}

function interestOf(lead: Lead) {
  return lead.answers.find((a) => /car/i.test(a.question))?.answer ?? "";
}

function LeadCardView({ lead, lifted = false }: { lead: Lead; lifted?: boolean }) {
  const interest = interestOf(lead);
  return (
    <div
      className={cn(
        "cursor-pointer rounded-xl bg-background px-3 py-2.5 ring-1 ring-foreground/[0.07] transition-shadow hover:ring-foreground/15",
        lifted && "w-[256px] rotate-[1.5deg] cursor-grabbing shadow-lg ring-foreground/15"
      )}
    >
      <p className="truncate text-[13px] font-medium text-foreground">{lead.name}</p>
      {interest && <p className="mt-0.5 truncate text-xs text-muted-foreground">{interest}</p>}
      <div className="mt-2 flex items-center gap-1.5 text-[11px] text-muted-foreground">
        <SourceMark source={lead.source} className="size-3.5" />
        <span className="truncate">{formatDistanceToNowStrict(new Date(lead.createdAt), { addSuffix: true })}</span>
        {lead.notes.length > 0 && (
          <span className="ml-auto tabular-nums">
            {lead.notes.length} {lead.notes.length === 1 ? "note" : "notes"}
          </span>
        )}
      </div>
    </div>
  );
}
