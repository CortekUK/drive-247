"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useTenant } from "@/contexts/TenantContext";
import { usePageSearch } from "@/components/shared/layout/page-search-slot";
import { Skeleton } from "@/components/ui-v2/skeleton";
import { cn } from "@/lib/utils";
import { GoogleAdsMark, MetaMark } from "./brand-marks";
import { ConnectGoogleDialog, ConnectMetaDialog } from "./connect-dialogs";
import { LeadsBoard } from "./leads-board";
import { LeadSheet } from "./lead-sheet";
import { NewLeadDialog } from "./new-lead-dialog";
import { testLead, useGrowthBoard } from "./growth-store";

/** Small outline pill for a connection: the brand mark, its name, and a dot once live. */
function ConnectButton({
  mark,
  label,
  connected,
  onClick,
}: {
  mark: React.ReactNode;
  label: string;
  connected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex h-8 items-center gap-2 rounded-full bg-background pl-2.5 pr-3 text-[13px] font-medium text-foreground ring-1 ring-foreground/10 transition-colors hover:bg-muted/60"
    >
      {mark}
      {connected ? label : `Connect ${label}`}
      {connected && <span aria-label="connected" className="size-1.5 rounded-full bg-emerald-500" />}
    </button>
  );
}

/**
 * Growth > Leads. Every lead from the company's Meta and Google ads on one
 * board, worked by dragging cards between stages the company names itself.
 */
export function GrowthLeadsPage() {
  const { tenant } = useTenant();
  const board = useGrowthBoard();
  const { stages, leads, meta, google, googleKey } = board.state;

  const [search, setSearch] = useState("");
  const [openLead, setOpenLead] = useState<string | null>(null);
  const [newLeadStage, setNewLeadStage] = useState<string | null>(null);
  const [dialog, setDialog] = useState<"meta" | "google" | null>(null);
  // The board runs to the bottom of the window: its height is what is left
  // under its top edge, less main's 16px bottom padding. A long column then
  // scrolls inside itself and the page never scrolls.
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
    // `search`: the "no lead matches" line above the board moves its top edge.
  }, [board.ready, search]);

  const visibleLeadIds = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return null;
    const digits = q.replace(/\D/g, "");
    return new Set(
      leads
        .filter(
          (l) =>
            l.name.toLowerCase().includes(q) ||
            l.email.toLowerCase().includes(q) ||
            (digits.length >= 3 && l.phone.replace(/\D/g, "").includes(digits)) ||
            l.answers.some((a) => a.answer.toLowerCase().includes(q))
        )
        .map((l) => l.id)
    );
  }, [leads, search]);

  usePageSearch({
    placeholder: "Search name, phone, email…",
    value: search,
    onChange: setSearch,
    scopeLabel: "Leads",
    resultCount: visibleLeadIds ? visibleLeadIds.size : leads.length,
  });

  const sendTest = (source: "meta" | "google") => {
    if (stages[0]) board.addLead(testLead(source, stages[0].id));
  };

  return (
    // Same top offset as Integrations: the h1 lines up with the rail's switch.
    <div className="w-full space-y-6 px-1 md:pt-[23.25px]">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5">
            <h1 className="text-3xl font-semibold leading-tight tracking-tight">Leads</h1>
            <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">Preview</span>
          </div>
          <p className="mt-1.5 text-sm text-muted-foreground">Every lead from your Meta and Google ads, on one board.</p>
        </div>
        <div className="flex items-center gap-2 pt-1">
          <ConnectButton mark={<MetaMark className="size-4" />} label="Meta" connected={!!meta} onClick={() => setDialog("meta")} />
          <ConnectButton mark={<GoogleAdsMark className="size-4" />} label="Google" connected={!!google} onClick={() => setDialog("google")} />
        </div>
      </div>

      {board.ready ? (
        <>
          {visibleLeadIds && visibleLeadIds.size === 0 && (
            <p className="text-sm text-muted-foreground">No lead matches “{search.trim()}”.</p>
          )}
          <div ref={boardRef} style={boardHeight ? { height: boardHeight } : undefined}>
            <LeadsBoard board={board} visibleLeadIds={visibleLeadIds} onOpenLead={setOpenLead} onAddLead={setNewLeadStage} fill />
          </div>
        </>
      ) : (
        <div className="flex gap-3">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className={cn("w-[272px] shrink-0 space-y-2 rounded-2xl p-2")}>
              <Skeleton className="h-6 w-24 rounded-full" />
              <Skeleton className="h-[68px] rounded-xl" />
              {i < 2 && <Skeleton className="h-[68px] rounded-xl" />}
            </div>
          ))}
        </div>
      )}

      <LeadSheet board={board} leadId={openLead} onOpenChange={(o) => !o && setOpenLead(null)} />
      <NewLeadDialog
        stage={stages.find((s) => s.id === newLeadStage) ?? null}
        onOpenChange={(o) => !o && setNewLeadStage(null)}
        onCreate={board.addLead}
      />
      <ConnectMetaDialog
        open={dialog === "meta"}
        onOpenChange={(o) => setDialog(o ? "meta" : null)}
        companyName={tenant?.company_name ?? ""}
        connection={meta}
        onConnect={board.connectMeta}
        onTestLead={() => sendTest("meta")}
      />
      <ConnectGoogleDialog
        open={dialog === "google"}
        onOpenChange={(o) => setDialog(o ? "google" : null)}
        tenantId={tenant?.id ?? ""}
        googleKey={googleKey}
        connection={google}
        onConnect={board.connectGoogle}
        onTestLead={() => sendTest("google")}
      />
    </div>
  );
}
