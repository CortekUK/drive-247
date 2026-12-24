"use client";

import { useEffect, useState } from "react";
import { format, formatDistanceToNowStrict } from "date-fns";
import { Check, ChevronDown, Mail, Phone, Trash2, X } from "lucide-react";

import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui-v2/sheet";
import { Button } from "@/components/ui-v2/button";
import { Textarea } from "@/components/ui-v2/textarea";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui-v2/dropdown-menu";
import { cn } from "@/lib/utils";
import { SOURCE_LABEL, SourceMark } from "./brand-marks";
import { STAGE_COLORS } from "./stage-colors";
import type { GrowthBoard, Lead } from "./growth-store";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">{title}</h3>
      {children}
    </section>
  );
}

/** One lead, opened from its card: contact details, form answers, notes. */
export function LeadSheet({
  board,
  leadId,
  onOpenChange,
}: {
  board: GrowthBoard;
  leadId: string | null;
  onOpenChange: (open: boolean) => void;
}) {
  const live = board.state.leads.find((l) => l.id === leadId) ?? null;
  // Keep the last lead on screen while the sheet slides shut.
  const [shown, setShown] = useState<Lead | null>(live);
  useEffect(() => {
    if (live) setShown(live);
  }, [live]);
  const lead = live ?? shown;
  const [note, setNote] = useState("");
  useEffect(() => setNote(""), [leadId]);

  const stage = lead ? board.state.stages.find((s) => s.id === lead.stageId) : undefined;

  const saveNote = () => {
    if (!lead || !note.trim()) return;
    board.addNote(lead.id, note);
    setNote("");
  };

  return (
    <Sheet open={!!live} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full gap-0 overflow-y-auto sm:max-w-[420px]">
        {lead && (
          <>
            <SheetHeader className="gap-3 p-6 pb-4">
              <div className="flex items-center gap-3 pr-10">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary">
                  {lead.name
                    .split(/\s+/)
                    .map((p) => p.charAt(0))
                    .slice(0, 2)
                    .join("")
                    .toUpperCase()}
                </span>
                <div className="min-w-0">
                  <SheetTitle className="truncate text-lg">{lead.name}</SheetTitle>
                  <SheetDescription className="flex items-center gap-1.5 text-xs">
                    <SourceMark source={lead.source} className="size-3.5" />
                    {lead.source === "manual" ? SOURCE_LABEL.manual : `From ${SOURCE_LABEL[lead.source]}`} ·{" "}
                    {formatDistanceToNowStrict(new Date(lead.createdAt), { addSuffix: true })}
                  </SheetDescription>
                </div>
              </div>

              {stage && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      className={cn(
                        "inline-flex w-fit items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium",
                        STAGE_COLORS[stage.color].pill
                      )}
                    >
                      <span className={cn("size-1.5 rounded-full", STAGE_COLORS[stage.color].dot)} />
                      {stage.name}
                      <ChevronDown className="size-3 opacity-60" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="w-48">
                    {board.state.stages.map((s) => (
                      <DropdownMenuItem key={s.id} onSelect={() => board.updateLead(lead.id, { stageId: s.id })}>
                        <span className={cn("size-2 rounded-full", STAGE_COLORS[s.color].dot)} />
                        {s.name}
                        {s.id === lead.stageId && <Check className="ml-auto" />}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </SheetHeader>

            <div className="space-y-6 px-6 pb-6">
              <Section title="Contact">
                <div className="divide-y divide-foreground/5 rounded-2xl ring-1 ring-foreground/[0.07]">
                  {lead.phone && (
                    <a href={`tel:${lead.phone.replace(/[^\d+]/g, "")}`} className="flex items-center gap-3 px-4 py-2.5 text-sm hover:bg-muted/50">
                      <Phone className="size-4 text-muted-foreground" />
                      <span className="tabular-nums">{lead.phone}</span>
                    </a>
                  )}
                  {lead.email && (
                    <a href={`mailto:${lead.email}`} className="flex items-center gap-3 px-4 py-2.5 text-sm hover:bg-muted/50">
                      <Mail className="size-4 text-muted-foreground" />
                      <span className="truncate">{lead.email}</span>
                    </a>
                  )}
                  {!lead.phone && !lead.email && <p className="px-4 py-2.5 text-sm text-muted-foreground">No contact details.</p>}
                </div>
              </Section>

              {lead.answers.length > 0 && (
                <Section title="Form answers">
                  <dl className="space-y-3">
                    {lead.answers.map((a, i) => (
                      <div key={i}>
                        <dt className="text-xs text-muted-foreground">{a.question}</dt>
                        <dd className="mt-0.5 text-sm text-foreground">{a.answer || "—"}</dd>
                      </div>
                    ))}
                  </dl>
                  {(lead.formName || lead.campaign) && (
                    <p className="pt-1 text-xs text-muted-foreground">
                      {[lead.formName, lead.campaign].filter(Boolean).join(" · ")}
                    </p>
                  )}
                </Section>
              )}

              <Section title="Notes">
                <div className="space-y-2">
                  <Textarea
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                        e.preventDefault();
                        saveNote();
                      }
                    }}
                    placeholder="Add a note…"
                    rows={2}
                    className="min-h-[64px] resize-none"
                  />
                  {note.trim() && (
                    <div className="flex justify-end">
                      <Button size="sm" onClick={saveNote}>
                        Add note
                      </Button>
                    </div>
                  )}
                </div>
                {lead.notes.length > 0 && (
                  <ul className="space-y-2 pt-1">
                    {lead.notes.map((n) => (
                      <li key={n.id} className="group/note relative rounded-xl bg-muted/50 px-3 py-2">
                        <p className="whitespace-pre-wrap pr-6 text-sm text-foreground">{n.text}</p>
                        <p className="mt-1 text-[11px] text-muted-foreground" title={format(new Date(n.at), "PPpp")}>
                          {formatDistanceToNowStrict(new Date(n.at), { addSuffix: true })}
                        </p>
                        <button
                          type="button"
                          aria-label="Delete note"
                          onClick={() => board.removeNote(lead.id, n.id)}
                          className="absolute right-2 top-2 flex size-5 items-center justify-center rounded-md text-muted-foreground opacity-0 transition-opacity hover:bg-foreground/5 hover:text-foreground focus-visible:opacity-100 group-hover/note:opacity-100"
                        >
                          <X className="size-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </Section>

              <div className="border-t border-foreground/5 pt-4">
                <Button
                  variant="ghost"
                  size="sm"
                  className="-ml-2 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                  onClick={() => {
                    board.removeLead(lead.id);
                    onOpenChange(false);
                  }}
                >
                  <Trash2 /> Delete lead
                </Button>
              </div>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
