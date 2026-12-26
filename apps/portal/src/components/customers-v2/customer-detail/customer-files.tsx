"use client";

/**
 * Files (n): the documents this company keeps about the customer. The photos the
 * ID check took are not here; they are in the Verification window.
 */

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Download, Pencil, Plus, ShieldCheck, Trash2 } from "lucide-react";
import AddCustomerDocumentDialog from "@/components/customers/add-customer-document-dialog";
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
import { Button } from "@/components/ui-v2/button";
import { useTenant } from "@/contexts/TenantContext";
import { useCustomerDocuments, useDeleteCustomerDocument, useDownloadDocument } from "@/hooks/use-customer-documents";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { expiryOf, fmtDate } from "./kit";
import type { CustomerRecord, Doc } from "./types";

/** Staff sign a file off, overruling the scanner if they have to. Tenant-guarded like every write here. */
function useAcceptDocument() {
  const { tenant } = useTenant();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: async (documentId: string) => {
      const { error } = await (supabase as any)
        .from("customer_documents")
        .update({ verified: true })
        .eq("id", documentId)
        .eq("tenant_id", tenant!.id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["customer-documents"] });
      toast({ title: "Document verified", description: "The customer now sees it as Verified." });
    },
    onError: (e: any) => toast({ title: "Could not accept it", description: e.message, variant: "destructive" }),
  });
}

/** One word for where a file stands, coloured like every other status. */
function standing(d: Doc): { label: string; tone: string } {
  if (d.verified) return { label: "Verified", tone: "text-success" };
  if (d.scan.status === "flagged") return { label: "Needs a look", tone: "text-warning" };
  if (d.scan.status === "scanning") return { label: "Being scanned", tone: "text-muted-foreground" };
  return { label: "Not checked yet", tone: "text-muted-foreground" };
}

export function CustomerFiles({ c, canEdit }: { c: CustomerRecord; canEdit: boolean }) {
  const [addOpen, setAddOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>();
  const [removing, setRemoving] = useState<{ id: string; name: string } | null>(null);
  const { data: rawDocs } = useCustomerDocuments(c.id);
  const remove = useDeleteCustomerDocument();
  const download = useDownloadDocument();
  const accept = useAcceptDocument();
  const rawOf = (id: string) => ((rawDocs as any[]) ?? []).find((d) => d.id === id);

  const openForm = (id?: string) => {
    setEditingId(id);
    setAddOpen(true);
  };

  return (
    <div className="space-y-4">
      {c.docs.length === 0 ? (
        <p className="text-sm text-muted-foreground">No files yet.</p>
      ) : (
        <ul className="divide-y divide-foreground/5">
          {c.docs.map((d) => {
            const s = standing(d);
            const expiry = expiryOf(d.until);
            const facts = [
              d.type,
              d.vehicle,
              d.provider,
              d.policyNumber,
              d.until ? `${expiry.state === "expired" ? "expired" : "until"} ${fmtDate(d.until)}` : null,
              `added ${fmtDate(d.uploadedAt)}`,
            ].filter(Boolean);
            const flagged = d.scan.status === "flagged" && !d.verified;
            return (
              <li key={d.id} className="flex flex-wrap items-start gap-x-4 gap-y-2 py-3">
                <div className="min-w-0 flex-1 basis-60">
                  <p className="text-sm font-medium [overflow-wrap:anywhere]">{d.name}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">{facts.join(" · ")}</p>
                  <p className={cn("mt-0.5 text-xs font-medium", s.tone)}>{s.label}</p>
                  {flagged && d.scan.reasons.length > 0 && (
                    <p className="mt-0.5 text-xs text-muted-foreground">{d.scan.reasons.join(" ")}</p>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  {canEdit && !d.verified && (d.scan.status === "passed" || flagged) && (
                    <Button size="sm" onClick={() => accept.mutate(d.id)} disabled={accept.isPending}>
                      <ShieldCheck />
                      {flagged ? "Accept anyway" : "Mark verified"}
                    </Button>
                  )}
                  {d.fileUrl && (
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Download ${d.name}`}
                      onClick={() => {
                        const raw = rawOf(d.id);
                        if (raw) download.mutate(raw);
                      }}
                    >
                      <Download />
                    </Button>
                  )}
                  {canEdit && (
                    <>
                      <Button variant="ghost" size="icon-sm" aria-label={`Edit ${d.name}`} onClick={() => openForm(d.id)}>
                        <Pencil />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Remove ${d.name}`}
                        onClick={() => setRemoving({ id: d.id, name: d.name })}
                      >
                        <Trash2 />
                      </Button>
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {canEdit && (
        <Button variant="outline" size="sm" data-tour="customer-files-add" onClick={() => openForm()}>
          <Plus />
          Add a file
        </Button>
      )}

      <AddCustomerDocumentDialog open={addOpen} onOpenChange={setAddOpen} customerId={c.id} documentId={editingId} />

      {/* Removing a file also removes it from the customer's own portal, so ask first. */}
      <AlertDialog open={removing !== null} onOpenChange={(open) => !open && !remove.isPending && setRemoving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove {removing?.name ?? "this file"}?</AlertDialogTitle>
            <AlertDialogDescription>
              The file is deleted for good, and the customer no longer sees it in their portal.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={remove.isPending}>Keep it</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={remove.isPending}
              onClick={(e) => {
                e.preventDefault();
                if (removing) remove.mutate(removing.id, { onSettled: () => setRemoving(null) });
              }}
            >
              {remove.isPending ? "Removing…" : "Remove"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
