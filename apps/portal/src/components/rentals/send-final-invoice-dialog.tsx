"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Loader2, Mail, Pencil, RefreshCw, Send } from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useToast } from "@/hooks/use-toast";
import { functionErrorMessage } from "@/lib/function-error";
import { formatCurrency } from "@/lib/format-utils";

interface Preview {
  to: string;
  subject: string;
  html: string;
  fingerprint: string;
  balanceCents: number;
  warnings: string[];
  lastSent: { at: string; to: string | null } | null;
}

async function call(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke("send-final-invoice", { body });
  if (error) throw new Error(await functionErrorMessage(error, "Something went wrong. Nothing was sent. Try again."));
  if (!data?.ok) throw new Error(data?.error || "Something went wrong. Nothing was sent. Try again.");
  return data;
}

/**
 * See the final invoice, then send it (feat-034). What is shown is the email
 * itself, built on the server from the rental's charges, and only that is sent.
 */
export function SendFinalInvoiceDialog({ rentalId, open, onOpenChange, pageBalance, currencyCode }: {
  rentalId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The Balance Due card's figure, to catch the two ever disagreeing. */
  pageBalance: number;
  currencyCode: string;
}) {
  const { toast } = useToast();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [requestId, setRequestId] = useState("");

  // One id per opening: pressing Send again after a lost reply is still one email.
  useEffect(() => {
    if (!open) return;
    setRequestId(crypto.randomUUID());
    setProblem(null);
  }, [open]);

  const { data: preview, error, isFetching, refetch } = useQuery({
    queryKey: ["final-invoice-preview", rentalId],
    queryFn: async (): Promise<Preview> => call({ action: "preview", rentalId }),
    enabled: open,
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });

  const send = async () => {
    if (!preview) return;
    setSending(true);
    setProblem(null);
    try {
      const sent = await call({ action: "send", rentalId, fingerprint: preview.fingerprint, requestId });
      toast({ title: "Final invoice sent", description: `It was emailed to ${sent.to}.` });
      queryClient.invalidateQueries({ queryKey: ["audit-logs"] });
      onOpenChange(false);
    } catch (cause) {
      setProblem(cause instanceof Error ? cause.message : "Something went wrong. Nothing was sent. Try again.");
      refetch();
    } finally {
      setSending(false);
    }
  };

  const differs = preview && Math.abs(preview.balanceCents - Math.round(pageBalance * 100)) > 1;
  const checks = [
    ...(preview?.warnings ?? []),
    ...(differs ? [`This invoice's balance is ${formatCurrency(preview.balanceCents / 100, currencyCode)}, but the rental page shows ${formatCurrency(pageBalance, currencyCode)}. Refresh the page and check the charges before you send.`] : []),
  ];

  return (
    <Dialog open={open} onOpenChange={(next) => !sending && onOpenChange(next)}>
      <DialogContent className="max-w-3xl max-h-[92vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Mail className="h-5 w-5 text-primary" />
            Send Final Invoice
          </DialogTitle>
          <DialogDescription>
            This is exactly what the customer will get. If an amount is wrong, close this, correct it on the rental, then open it again.
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 min-h-0 overflow-y-auto space-y-4">
          {(problem || error) && (
            <Alert variant="destructive">
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription>{problem || (error as Error).message}</AlertDescription>
            </Alert>
          )}
          {!preview && isFetching && (
            <div className="flex items-center justify-center h-64 text-muted-foreground">
              <Loader2 className="h-5 w-5 mr-2 animate-spin" />
              Adding up the charges...
            </div>
          )}
          {preview && (
            <>
              {checks.length > 0 && (
                <Alert className="border-amber-500/40 bg-amber-500/10">
                  <AlertTriangle className="h-4 w-4 text-amber-600" />
                  <AlertDescription>
                    <p className="font-medium mb-1">Check before you send</p>
                    <ul className="list-disc pl-4 space-y-1">
                      {checks.map((c) => <li key={c}>{c}</li>)}
                    </ul>
                  </AlertDescription>
                </Alert>
              )}
              <div className="text-sm space-y-1">
                <p><span className="text-muted-foreground">To:</span> <span className="font-medium">{preview.to || "No email address on this customer"}</span></p>
                <p><span className="text-muted-foreground">Subject:</span> <span className="font-medium">{preview.subject}</span></p>
                {preview.lastSent && (
                  <p className="text-muted-foreground">
                    Last sent {new Date(preview.lastSent.at).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}
                    {preview.lastSent.to ? ` to ${preview.lastSent.to}` : ""}
                  </p>
                )}
              </div>
              {/* No scripts and no links out: the wording is the company's own HTML. */}
              <iframe title="Final invoice email" sandbox="" srcDoc={preview.html} className="w-full h-[52vh] rounded-lg border bg-white" />
            </>
          )}
        </div>

        <DialogFooter className="gap-2 sm:justify-between">
          <Button variant="ghost" onClick={() => router.push("/settings/email-templates/final_invoice")} disabled={sending}>
            <Pencil className="h-4 w-4 mr-2" />
            Edit the wording
          </Button>
          <div className="flex gap-2">
            {error && !preview && (
              <Button variant="outline" onClick={() => refetch()} disabled={isFetching}>
                <RefreshCw className="h-4 w-4 mr-2" />
                Try again
              </Button>
            )}
            <Button variant="outline" onClick={() => onOpenChange(false)} disabled={sending}>Cancel</Button>
            <Button onClick={send} disabled={!preview?.to || sending || isFetching}>
              {sending ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Send className="h-4 w-4 mr-2" />}
              {sending ? "Sending..." : preview?.lastSent ? "Send again" : "Send to customer"}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
