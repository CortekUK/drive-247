"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui-v2/button";
import { Skeleton } from "@/components/ui-v2/skeleton";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import { LeadsBoard } from "./leads-board";
import { LeadDialog } from "./lead-dialog";
import { NewLeadDialog } from "./new-lead-dialog";
import { NumbersRow } from "./numbers-row";
import { useGrowthBoard } from "./use-growth-board";

/**
 * Growth > Leads — the Board. Every lead on one board, worked by dragging cards
 * between stages the company names itself. The numbers sit on the left of the
 * top row; Add lead on the right; Add stage after the last column.
 */
export function GrowthLeadsPage() {
  const board = useGrowthBoard();
  const router = useRouter();
  const { toast } = useToast();
  const [openLead, setOpenLead] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  // The board runs to the bottom of the window; a long column scrolls inside
  // itself and the page never scrolls.
  const boardRef = useRef<HTMLDivElement>(null);
  const [boardHeight, setBoardHeight] = useState<number | null>(null);
  useEffect(() => {
    const el = boardRef.current;
    if (!el) return;
    const measure = () => {
      const top = el.getBoundingClientRect().top;
      setBoardHeight(Math.max(320, Math.floor(window.innerHeight - top - 16)));
    };
    measure();
    window.addEventListener("resize", measure);
    const ro = new ResizeObserver(measure);
    ro.observe(document.body);
    return () => {
      window.removeEventListener("resize", measure);
      ro.disconnect();
    };
  }, [board.ready, board.leads.length === 0]);

  const empty = board.ready && board.leads.length === 0;

  return (
    <div className="w-full space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <NumbersRow counts={board.counts} />
        {board.canEdit && (
          <Button size="sm" onClick={() => setAdding(true)}>
            <Plus /> Add lead
          </Button>
        )}
      </div>

      {empty && (
        <div className="rounded-2xl bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
          No leads yet. Connect a source so ad enquiries flow in, or add one by hand.
          <span className="ml-3 inline-flex gap-3">
            <button type="button" className="font-medium text-primary hover:underline" onClick={() => router.push("/growth/leads/sources")}>
              Connect a source
            </button>
            {board.canEdit && (
              <button type="button" className="font-medium text-primary hover:underline" onClick={() => setAdding(true)}>
                Add a lead
              </button>
            )}
          </span>
        </div>
      )}

      {board.ready ? (
        <div ref={boardRef} style={boardHeight ? { height: boardHeight } : undefined}>
          <LeadsBoard board={board} onOpenLead={setOpenLead} onAddLead={() => setAdding(true)} fill />
        </div>
      ) : (
        <div className="flex gap-3">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className={cn("w-[220px] shrink-0 space-y-2 rounded-2xl bg-muted/40 p-2")}>
              <Skeleton className="h-6 w-24 rounded-full" />
              <Skeleton className="h-[68px] rounded-xl" />
              {i < 3 && <Skeleton className="h-[68px] rounded-xl" />}
            </div>
          ))}
        </div>
      )}

      <LeadDialog board={board} leadId={openLead} onOpenChange={(o) => !o && setOpenLead(null)} />
      <NewLeadDialog
        open={adding}
        onOpenChange={setAdding}
        onCreate={async (input) => {
          try {
            await board.addLead(input);
          } catch {
            toast({ title: "Could not add the lead", variant: "destructive" });
            throw new Error("add failed");
          }
        }}
      />
    </div>
  );
}
