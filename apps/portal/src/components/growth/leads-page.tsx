"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Maximize2, Minimize2 } from "lucide-react";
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
  const [full, setFull] = useState(false);

  // Full screen: the board alone, edge to edge, over the sidebar and top bar.
  // The browser goes full screen too (the whole document, not the board's own
  // element, so the lead panel and menus, which portal to <body>, still show).
  const enterFull = useCallback(() => {
    setFull(true);
    document.documentElement.requestFullscreen?.().catch(() => {
      /* refused (iframe, iOS Safari): the in-page full screen still works */
    });
  }, []);
  const exitFull = useCallback(() => {
    setFull(false);
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
  }, []);

  useEffect(() => {
    if (!full) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    // Esc leaves full screen, unless it is closing something on top first
    // (the lead panel, a menu, a dialog, or an inline name field).
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      if (document.querySelector('[role="dialog"], [role="alertdialog"], [role="menu"]')) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA")) return;
      exitFull();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [full, exitFull]);

  // Leaving the page while full screen hands the browser back.
  useEffect(() => () => {
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
  }, []);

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
    <div className="mx-auto w-full max-w-[1400px] space-y-6 px-1 pb-6 md:pt-[23.25px]">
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
          <button
            type="button"
            onClick={enterFull}
            disabled={!board.ready}
            aria-label="Full screen"
            title="Full screen"
            className="inline-flex size-8 items-center justify-center rounded-full bg-background text-muted-foreground ring-1 ring-foreground/10 transition-colors hover:bg-muted/60 hover:text-foreground disabled:opacity-50"
          >
            <Maximize2 className="size-3.5" />
          </button>
        </div>
      </div>

      {board.ready ? (
        <>
          {visibleLeadIds && visibleLeadIds.size === 0 && (
            <p className="text-sm text-muted-foreground">No lead matches “{search.trim()}”.</p>
          )}
          {full ? (
            createPortal(
              <div role="region" aria-label="Leads board, full screen" className="fixed inset-0 z-50 bg-background">
                <div className="h-full p-4 pt-5">
                  <LeadsBoard board={board} visibleLeadIds={visibleLeadIds} onOpenLead={setOpenLead} onAddLead={setNewLeadStage} fill />
                </div>
                <button
                  type="button"
                  onClick={exitFull}
                  aria-label="Exit full screen"
                  title="Exit full screen (Esc)"
                  className="fixed right-4 top-4 inline-flex size-8 items-center justify-center rounded-full bg-background/90 text-muted-foreground shadow-sm ring-1 ring-foreground/10 backdrop-blur transition-colors hover:bg-muted hover:text-foreground"
                >
                  <Minimize2 className="size-3.5" />
                </button>
              </div>,
              document.body
            )
          ) : (
            <LeadsBoard board={board} visibleLeadIds={visibleLeadIds} onOpenLead={setOpenLead} onAddLead={setNewLeadStage} />
          )}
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
