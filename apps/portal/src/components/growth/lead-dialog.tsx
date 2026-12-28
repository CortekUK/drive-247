"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { format, formatDistanceToNowStrict } from "date-fns";
import { Check, ChevronDown, Mail, Phone, CalendarPlus, XCircle, Trash2 } from "lucide-react";

import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui-v2/dialog";
import { Button } from "@/components/ui-v2/button";
import { Input } from "@/components/ui-v2/input";
import { Label } from "@/components/ui-v2/label";
import { Textarea } from "@/components/ui-v2/textarea";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui-v2/tabs";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui-v2/dropdown-menu";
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
import { useAuth } from "@/stores/auth-store";
import { SOURCE_LABEL, SourceMark } from "./brand-marks";
import { LostReasonDialog } from "./lost-reason-dialog";
import {
  leadDisplayName,
  useLeadEvents,
  type GrowthBoard,
  type GrowthEvent,
  type GrowthLead,
  type GrowthStage,
  type LostReason,
} from "./use-growth-board";

const telHref = (p: string) => `tel:${p.replace(/[^\d+]/g, "")}`;

function eventText(e: GrowthEvent, byYou: boolean): string {
  const who = e.actorAppUserId ? (byYou ? " by you" : " by a teammate") : "";
  const d = (e.detail ?? {}) as Record<string, unknown>;
  switch (e.kind) {
    case "arrived":
      return "Arrived";
    case "moved":
      return `Moved from ${d.from_name ?? "a stage"} to ${d.to_name ?? "a stage"}${who}`;
    case "edited":
      return `Details edited${who}`;
    case "note":
      return `Note added${who}`;
    case "lost":
      return `Marked lost: ${String(d.reason ?? "")}${who}`;
    case "booked":
      return "Booked";
    case "asked_again":
      return "Asked again";
    case "called":
      return `Called${who}`;
    case "emailed":
      return `Emailed${who}`;
    default:
      return e.kind;
  }
}

/** One lead, opened from its card: Details, Activity, Notes (spec 04). */
export function LeadDialog({
  board,
  leadId,
  onOpenChange,
}: {
  board: GrowthBoard;
  leadId: string | null;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const { appUser } = useAuth();
  const live = board.leads.find((l) => l.id === leadId) ?? null;
  const [shown, setShown] = useState<GrowthLead | null>(live);
  useEffect(() => {
    if (live) setShown(live);
  }, [live]);
  const lead = live ?? shown;
  const stage = lead ? board.stages.find((s) => s.id === lead.stageId) : undefined;
  const canEdit = board.canEdit;

  const [lostOpen, setLostOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const eventsQ = useLeadEvents(live ? leadId : null);
  const events = eventsQ.data ?? [];
  const notes = useMemo(() => events.filter((e) => e.kind === "note"), [events]);

  // Inline Details edit.
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [note, setNote] = useState("");
  useEffect(() => {
    if (lead) {
      setName(lead.name ?? "");
      setPhone(lead.phone ?? "");
      setEmail(lead.email ?? "");
    }
    setNote("");
  }, [leadId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!lead) return null;

  const dirty = (lead.name ?? "") !== name || (lead.phone ?? "") !== phone || (lead.email ?? "") !== email;

  const saveDetails = () => {
    if (!dirty) return;
    board.editLead(lead.id, { name: name.trim() || null, phone: phone.trim() || null, email: email.trim() || null });
  };

  const moveTo = (stageId: string, role: GrowthStage["role"]) => {
    if (role === "lost") setLostOpen(true);
    else board.moveLead(lead.id, stageId);
  };

  const confirmLost = (reason: LostReason, lostNote: string | null) => {
    board.markLost(lead.id, reason, lostNote);
    setLostOpen(false);
  };

  return (
    <>
      <Dialog open={!!live} onOpenChange={onOpenChange}>
        <DialogContent className="flex max-h-[86vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-[560px]">
          <DialogHeader className="gap-3 border-b border-foreground/[0.07] p-5 pb-4">
            <div className="flex items-start justify-between gap-3 pr-8">
              <div className="min-w-0">
                <DialogTitle className="truncate text-lg">{leadDisplayName(lead)}</DialogTitle>
                <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                  <SourceMark source={lead.source} className="size-3.5" />
                  {lead.source === "by_hand" ? "By hand" : `From ${SOURCE_LABEL[lead.source]}`} ·{" "}
                  {formatDistanceToNowStrict(new Date(lead.createdAt), { addSuffix: true })}
                  {lead.isTest && <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-400">Test</span>}
                  {lead.askedAgainCount > 0 && <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-primary">Asked again</span>}
                </p>
              </div>
              {stage && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild disabled={!canEdit}>
                    <button
                      type="button"
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-foreground disabled:opacity-60"
                    >
                      {stage.name}
                      {canEdit && <ChevronDown className="size-3 opacity-60" />}
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-48">
                    {board.stages.map((s) => (
                      <DropdownMenuItem key={s.id} onSelect={() => moveTo(s.id, s.role)}>
                        {s.name}
                        {s.id === lead.stageId && <Check className="ml-auto" />}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {lead.phone && (
                <Button asChild size="sm" variant="outline">
                  <a href={telHref(lead.phone)}>
                    <Phone /> Call
                  </a>
                </Button>
              )}
              {lead.email && (
                <Button asChild size="sm" variant="outline">
                  <a href={`mailto:${lead.email}`}>
                    <Mail /> Email
                  </a>
                </Button>
              )}
              <Button
                size="sm"
                disabled={!canEdit}
                onClick={() => {
                  // Carry the lead so the new rental links back and moves this
                  // card to Booked by itself (feat-035 Part 4). The name/phone/
                  // email ride along for the New Rental screen to prefill.
                  const p = new URLSearchParams({ growth_lead: lead.id });
                  if (lead.name) p.set("prefill_name", lead.name);
                  if (lead.phone) p.set("prefill_phone", lead.phone);
                  if (lead.email) p.set("prefill_email", lead.email);
                  router.push(`/rentals/new?${p.toString()}`);
                }}
              >
                <CalendarPlus /> Create booking
              </Button>
              {stage?.role !== "lost" && (
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={!canEdit}
                  className="text-muted-foreground hover:text-destructive"
                  onClick={() => setLostOpen(true)}
                >
                  <XCircle /> Mark lost
                </Button>
              )}
              {canEdit && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="ml-auto text-muted-foreground hover:text-destructive"
                  onClick={() => setDeleteOpen(true)}
                >
                  <Trash2 /> Delete
                </Button>
              )}
            </div>
          </DialogHeader>

          <Tabs defaultValue="details" className="min-h-0 flex-1 gap-0">
            <div className="px-5 pt-3">
              <TabsList>
                <TabsTrigger value="details">Details</TabsTrigger>
                <TabsTrigger value="activity">Activity</TabsTrigger>
                <TabsTrigger value="notes">Notes</TabsTrigger>
              </TabsList>
            </div>

            {/* Details */}
            <TabsContent value="details" className="min-h-0 overflow-y-auto px-5 py-4">
              <div className="grid gap-4">
                <div className="grid grid-cols-2 gap-3">
                  <div className="col-span-2 grid gap-1.5">
                    <Label htmlFor="ld-name">Name</Label>
                    <Input id="ld-name" value={name} onChange={(e) => setName(e.target.value)} onBlur={saveDetails} disabled={!canEdit} maxLength={80} />
                  </div>
                  <div className="grid gap-1.5">
                    <Label htmlFor="ld-phone">Phone</Label>
                    <Input id="ld-phone" value={phone} onChange={(e) => setPhone(e.target.value)} onBlur={saveDetails} disabled={!canEdit} maxLength={30} />
                  </div>
                  <div className="grid gap-1.5">
                    <Label htmlFor="ld-email">Email</Label>
                    <Input id="ld-email" value={email} onChange={(e) => setEmail(e.target.value)} onBlur={saveDetails} disabled={!canEdit} maxLength={120} />
                  </div>
                </div>
                {!lead.phone && !lead.email && <p className="text-sm text-muted-foreground">No contact details.</p>}
                <p className="text-xs text-muted-foreground">
                  {lead.textsConsent ? "Agreed to texts" : "Not agreed to texts"}
                </p>

                {lead.answers.length > 0 && (
                  <div>
                    <h4 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Form answers</h4>
                    <dl className="space-y-3">
                      {lead.answers.map((a, i) => (
                        <div key={i}>
                          <dt className="text-xs text-muted-foreground">{a.question}</dt>
                          <dd className="mt-0.5 text-sm">{a.answer || "—"}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                )}
              </div>
            </TabsContent>

            {/* Activity */}
            <TabsContent value="activity" className="min-h-0 overflow-y-auto px-5 py-4">
              {events.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nothing yet.</p>
              ) : (
                <ol className="space-y-3">
                  {events.map((e) => (
                    <li key={e.id} className="flex items-start gap-3">
                      <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-foreground/25" />
                      <div className="min-w-0">
                        <p className="text-sm">{eventText(e, e.actorAppUserId === appUser?.id)}</p>
                        {e.kind === "note" && e.body && <p className="mt-0.5 whitespace-pre-wrap text-sm text-muted-foreground">{e.body}</p>}
                        <p className="mt-0.5 text-[11px] text-muted-foreground" title={format(new Date(e.createdAt), "PPpp")}>
                          {formatDistanceToNowStrict(new Date(e.createdAt), { addSuffix: true })}
                        </p>
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </TabsContent>

            {/* Notes */}
            <TabsContent value="notes" className="min-h-0 overflow-y-auto px-5 py-4">
              {canEdit && (
                <div className="mb-4 space-y-2">
                  <Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Add a note…" rows={2} className="resize-none" />
                  {note.trim() && (
                    <div className="flex justify-end">
                      <Button
                        size="sm"
                        onClick={() => {
                          board.addNote(lead.id, note.trim());
                          setNote("");
                        }}
                      >
                        Add note
                      </Button>
                    </div>
                  )}
                </div>
              )}
              {notes.length === 0 ? (
                <p className="text-sm text-muted-foreground">No notes yet.</p>
              ) : (
                <ul className="space-y-2">
                  {notes.map((nn) => (
                    <li key={nn.id} className="rounded-xl bg-muted/50 px-3 py-2">
                      <p className="whitespace-pre-wrap text-sm">{nn.body}</p>
                      <p className="mt-1 text-[11px] text-muted-foreground">
                        {nn.actorAppUserId === appUser?.id ? "You" : "A teammate"} ·{" "}
                        {formatDistanceToNowStrict(new Date(nn.createdAt), { addSuffix: true })}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </TabsContent>
          </Tabs>
        </DialogContent>
      </Dialog>

      <LostReasonDialog open={lostOpen} onOpenChange={setLostOpen} onConfirm={confirmLost} />

      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this lead?</AlertDialogTitle>
            <AlertDialogDescription>
              {leadDisplayName(lead)} and all its activity and notes will be removed for good.
              Any booking already made from this lead is kept. This can’t be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              onClick={() => {
                board.deleteLead(lead.id);
                setDeleteOpen(false);
                onOpenChange(false);
              }}
            >
              Delete lead
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
