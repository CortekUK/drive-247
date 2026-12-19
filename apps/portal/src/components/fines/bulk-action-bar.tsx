import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { CheckSquare, CreditCard, Ban, X, AlertTriangle, Mail } from "lucide-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { formatCurrency } from "@/lib/format-utils";
import { extractFunctionError } from "@/lib/edge-error";
import { useTenant } from "@/contexts/TenantContext";
import { useAuditLogOnOpen } from "@/hooks/use-audit-log-on-open";

interface Fine {
  id: string;
  status: string;
  amount: number;
  reference_no: string | null;
  // Extra fields (present on the EnhancedFine objects the fines page passes in)
  // used by the "Email Statement + Pay Link" toll-report action.
  customer_id?: string | null;
  rental_id?: string | null;
  issue_date?: string | null;
  type?: string | null;
  customers?: { name: string; email?: string; phone?: string } | null;
}

interface BulkActionBarProps {
  selectedFines: Fine[];
  onClearSelection: () => void;
}

export const BulkActionBar = ({ selectedFines, onClearSelection }: BulkActionBarProps) => {
  const [showChargeDialog, setShowChargeDialog] = useState(false);
  const [showWaiveDialog, setShowWaiveDialog] = useState(false);
  const [showTollDialog, setShowTollDialog] = useState(false);
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { tenant } = useTenant();

  // Filter eligible fines for each action
  const chargeableFines = selectedFines.filter(fine => fine.status === 'Open');
  const waivableFines = selectedFines.filter(fine => fine.status === 'Open');

  useAuditLogOnOpen({
    open: showChargeDialog,
    action: "fine_bulk_charge_warning_shown",
    entityType: "fine",
    entityId: "bulk",
    details: { count: chargeableFines.length },
  });

  useAuditLogOnOpen({
    open: showWaiveDialog,
    action: "fine_bulk_waive_warning_shown",
    entityType: "fine",
    entityId: "bulk",
    details: { count: waivableFines.length },
  });

  const bulkChargeMutation = useMutation({
    mutationFn: async (fineIds: string[]) => {
      const results = await Promise.allSettled(
        fineIds.map(fineId =>
          supabase.functions.invoke('apply-fine', {
            body: { fineId, action: 'charge' }
          })
        )
      );

      const successful = results.filter(result => result.status === 'fulfilled').length;
      const failed = results.length - successful;

      return { successful, failed, total: results.length };
    },
    onSuccess: ({ successful, failed }) => {
      toast({
        title: "Bulk Charge Complete",
        description: `${successful} fines charged successfully${failed > 0 ? `, ${failed} failed` : ''}`,
      });

      queryClient.invalidateQueries({ queryKey: ["fines-list"] });
      queryClient.invalidateQueries({ queryKey: ["fines-enhanced"] });
      queryClient.invalidateQueries({ queryKey: ["fines-kpis"] });
      onClearSelection();
      setShowChargeDialog(false);
    },
    onError: (error: any) => {
      toast({
        title: "Bulk Charge Failed",
        description: error.message || "Failed to charge selected fines",
        variant: "destructive",
      });
    },
  });

  const bulkWaiveMutation = useMutation({
    mutationFn: async (fineIds: string[]) => {
      // Client-side: delete ledger entries for all fines being waived
      await Promise.allSettled(
        fineIds.map(fineId =>
          supabase
            .from('ledger_entries')
            .delete()
            .eq('reference', `FINE-${fineId}`)
            .eq('type', 'Charge')
        )
      );

      const results = await Promise.allSettled(
        fineIds.map(fineId =>
          supabase.functions.invoke('apply-fine', {
            body: { fineId, action: 'waive' }
          })
        )
      );

      const successful = results.filter(result => result.status === 'fulfilled').length;
      const failed = results.length - successful;

      return { successful, failed, total: results.length };
    },
    onSuccess: ({ successful, failed }) => {
      toast({
        title: "Bulk Waive Complete",
        description: `${successful} fines waived successfully${failed > 0 ? `, ${failed} failed` : ''}`,
      });

      queryClient.invalidateQueries({ queryKey: ["fines-list"] });
      queryClient.invalidateQueries({ queryKey: ["fines-enhanced"] });
      queryClient.invalidateQueries({ queryKey: ["fines-kpis"] });
      queryClient.invalidateQueries({ queryKey: ["customer-balance"] });
      queryClient.invalidateQueries({ queryKey: ["customer-balance-status"] });
      queryClient.invalidateQueries({ queryKey: ["customer-fine-stats"] });
      onClearSelection();
      setShowWaiveDialog(false);
    },
    onError: (error: any) => {
      toast({
        title: "Bulk Waive Failed",
        description: error.message || "Failed to waive selected fines",
        variant: "destructive",
      });
    },
  });

  // ── Toll statement + pay-link ──────────────────────────────────────────────
  // A single email + one Stripe link can only target ONE customer, and keeping it
  // to ONE rental means settlement rides the proven generic webhook path with no
  // webhook change. Enable only when every billable selected fine shares one
  // customer + one rental, that customer has an email, and there's a positive total.
  const billableFines = selectedFines.filter(
    (f) => f.status !== 'Paid' && f.status !== 'Waived' && Number(f.amount) > 0,
  );
  const reportCustomer = billableFines[0]?.customers ?? null;
  const reportCustomerId = billableFines[0]?.customer_id ?? null;
  const reportRentalId = billableFines[0]?.rental_id ?? null;
  const reportTotal = billableFines.reduce((s, f) => s + Number(f.amount || 0), 0);
  // Airtight guard: EVERY billable fine must share the SAME non-null customer AND
  // rental. A .filter(Boolean) Set would let a rental_id=null fine slip in beside
  // a rental-bound one and still read as "one rental", so require every fine to
  // match the first fine's ids, which must themselves be non-null.
  const canEmailReport =
    billableFines.length > 0 &&
    !!reportCustomerId &&
    !!reportRentalId &&
    !!reportCustomer?.email &&
    reportTotal > 0 &&
    billableFines.every((f) => f.customer_id === reportCustomerId && f.rental_id === reportRentalId);

  const sendTollReportMutation = useMutation({
    mutationFn: async () => {
      if (!reportCustomerId || !reportRentalId || !reportCustomer?.email) {
        throw new Error('Select tolls for a single customer and rental that has an email on file.');
      }

      // Idempotency guard: block accidental double-send. If a still-live unpaid
      // Fine pay-link already exists for this rental (Pending / requires_capture,
      // created within the ~24h Stripe Checkout session lifetime), don't mint a
      // second payable link — that would let the customer pay the same tolls twice.
      const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
      const { data: existingLinks } = await (supabase as any)
        .from('payments')
        .select('id')
        .eq('rental_id', reportRentalId)
        .eq('tenant_id', tenant?.id)
        .eq('status', 'Pending')
        .eq('capture_status', 'requires_capture')
        .contains('target_categories', ['Fine'])
        .gte('created_at', since)
        .limit(1);
      if (existingLinks && existingLinks.length > 0) {
        throw new Error('A toll payment link was already sent for this rental and is still unpaid. Wait for it to be paid or to expire (24h) before sending another.');
      }

      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      // 1) Mint the pay-link via the proven checkout path. targetCategories:['Fine']
      //    means the webhook settles it against this customer's Fine ledger charges.
      const { data: sessionData, error: sessionError } = await supabase.functions.invoke(
        'create-checkout-session',
        {
          body: {
            rentalId: reportRentalId,
            customerId: reportCustomerId,
            customerEmail: reportCustomer.email,
            customerName: reportCustomer.name,
            totalAmount: reportTotal,
            tenantId: tenant?.id,
            targetCategories: ['Fine'],
            source: 'portal',
            // A fines statement left unpaid must never cancel the rental it is filed under.
            keepRentalOnExpiry: true,
            successUrl: `${origin}/fines?payment=success`,
            cancelUrl: `${origin}/fines?payment=cancelled`,
          },
        },
      );
      if (sessionError) throw new Error(await extractFunctionError(sessionError, 'Failed to create checkout session'));
      const payUrl = sessionData?.url;
      if (!payUrl) throw new Error('No payment link was returned by checkout.');

      // 2) Email the branded toll statement with the pay button (email-only fn).
      const { error: emailError } = await supabase.functions.invoke('send-toll-report', {
        body: {
          tenantId: tenant?.id,
          customerEmail: reportCustomer.email,
          customerName: reportCustomer.name,
          currencyCode: tenant?.currency_code || 'USD',
          total: reportTotal,
          payUrl,
          tolls: billableFines.map((f) => ({
            date: f.issue_date ?? null,
            description: [f.type, f.reference_no].filter(Boolean).join(' · ') || 'Toll charge',
            amount: Number(f.amount || 0),
          })),
        },
      });
      if (emailError) throw emailError;
      return { count: billableFines.length };
    },
    onSuccess: ({ count }) => {
      toast({
        title: 'Toll statement sent',
        description: `Emailed ${count} toll${count === 1 ? '' : 's'} with a payment link.`,
      });
      queryClient.invalidateQueries({ queryKey: ['fines-list'] });
      queryClient.invalidateQueries({ queryKey: ['rental-payment-links'] });
      queryClient.invalidateQueries({ queryKey: ['customer-payment-links'] });
      onClearSelection();
      setShowTollDialog(false);
    },
    onError: (error: any) => {
      toast({
        title: 'Could not send toll statement',
        description: error.message || 'Unknown error',
        variant: 'destructive',
      });
    },
  });

  if (selectedFines.length === 0) {
    return null;
  }

  const totalAmount = selectedFines.reduce((sum, fine) => sum + fine.amount, 0);

  return (
    <>
      <Card className="border-primary">
        <CardContent className="p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-4">
              <div className="flex items-center space-x-2">
                <CheckSquare className="h-5 w-5 text-primary" />
                <span className="font-medium">{selectedFines.length} fines selected</span>
                <Badge variant="outline">
                  Total: {formatCurrency(totalAmount, tenant?.currency_code || 'USD')}
                </Badge>
              </div>
            </div>

            <div className="flex items-center space-x-2">
              {/* Charge to Customer */}
              <Button
                variant="default"
                size="sm"
                disabled={chargeableFines.length === 0 || bulkChargeMutation.isPending}
                onClick={() => setShowChargeDialog(true)}
              >
                <CreditCard className="h-4 w-4 mr-2" />
                Charge Selected ({chargeableFines.length})
              </Button>

              {/* Waive Selected */}
              <Button
                variant="outline"
                size="sm"
                disabled={waivableFines.length === 0 || bulkWaiveMutation.isPending}
                onClick={() => setShowWaiveDialog(true)}
              >
                <Ban className="h-4 w-4 mr-2" />
                Waive Selected ({waivableFines.length})
              </Button>

              {/* Email Statement + Pay Link (toll report) */}
              <Button
                variant="outline"
                size="sm"
                disabled={!canEmailReport || sendTollReportMutation.isPending}
                onClick={() => setShowTollDialog(true)}
                title={canEmailReport ? undefined : 'Select unpaid tolls for a single customer & rental that has an email on file'}
              >
                <Mail className="h-4 w-4 mr-2" />
                Email Statement + Pay Link
              </Button>

              {/* Clear Selection */}
              <Button
                variant="ghost"
                size="sm"
                onClick={onClearSelection}
              >
                <X className="h-4 w-4 mr-2" />
                Clear
              </Button>
            </div>
          </div>

          {/* Eligibility Info */}
          {selectedFines.length > chargeableFines.length && (
            <div className="mt-2 p-2 bg-muted rounded text-sm text-muted-foreground flex items-center space-x-2">
              <AlertTriangle className="h-4 w-4" />
              <span>
                {selectedFines.length - chargeableFines.length} fines cannot be charged
                (already processed)
              </span>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Charge Confirmation Dialog */}
      <AlertDialog open={showChargeDialog} onOpenChange={setShowChargeDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Charge {chargeableFines.length} Fines to Customer Accounts</AlertDialogTitle>
            <AlertDialogDescription>
              This will create charges of {formatCurrency(chargeableFines.reduce((sum, fine) => sum + fine.amount, 0), tenant?.currency_code || 'USD')}
              to the respective customer accounts. This action cannot be undone.

              <div className="mt-4 p-3 bg-muted rounded">
                <p className="text-sm font-medium mb-2">Eligible fines ({chargeableFines.length}):</p>
                <div className="max-h-32 overflow-y-auto space-y-1">
                  {chargeableFines.map(fine => (
                    <div key={fine.id} className="text-xs flex justify-between">
                      <span>{fine.reference_no || fine.id.slice(0, 8)}</span>
                      <span>{formatCurrency(fine.amount, tenant?.currency_code || 'USD')}</span>
                    </div>
                  ))}
                </div>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => bulkChargeMutation.mutate(chargeableFines.map(f => f.id))}
              disabled={bulkChargeMutation.isPending}
              className="bg-destructive hover:bg-destructive/90"
            >
              {bulkChargeMutation.isPending ? "Charging..." : "Charge to Customers"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Waive Confirmation Dialog */}
      <AlertDialog open={showWaiveDialog} onOpenChange={setShowWaiveDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Waive {waivableFines.length} Selected Fines</AlertDialogTitle>
            <AlertDialogDescription>
              This will waive the selected fines totaling {formatCurrency(waivableFines.reduce((sum, fine) => sum + fine.amount, 0), tenant?.currency_code || 'USD')}.
              Waived fines will not be charged to customers. This action cannot be undone.

              <div className="mt-4 p-3 bg-muted rounded">
                <p className="text-sm font-medium mb-2">Fines to waive ({waivableFines.length}):</p>
                <div className="max-h-32 overflow-y-auto space-y-1">
                  {waivableFines.map(fine => (
                    <div key={fine.id} className="text-xs flex justify-between">
                      <span>{fine.reference_no || fine.id.slice(0, 8)}</span>
                      <span>{formatCurrency(fine.amount, tenant?.currency_code || 'USD')}</span>
                    </div>
                  ))}
                </div>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => bulkWaiveMutation.mutate(waivableFines.map(f => f.id))}
              disabled={bulkWaiveMutation.isPending}
            >
              {bulkWaiveMutation.isPending ? "Waiving..." : "Waive Fines"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Toll Statement + Pay Link Confirmation Dialog */}
      <AlertDialog open={showTollDialog} onOpenChange={setShowTollDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Email toll statement + payment link</AlertDialogTitle>
            <AlertDialogDescription>
              This emails {reportCustomer?.name || 'the customer'} a statement of the tolls below plus a
              secure link to pay {formatCurrency(reportTotal, tenant?.currency_code || 'USD')}. Make sure
              these tolls have already been charged to the customer.

              <div className="mt-4 p-3 bg-muted rounded">
                <div className="max-h-40 overflow-y-auto space-y-1">
                  {billableFines.map(fine => (
                    <div key={fine.id} className="text-xs flex justify-between gap-3">
                      <span className="truncate">
                        {[fine.type, fine.reference_no].filter(Boolean).join(' · ') || 'Toll'}
                      </span>
                      <span className="whitespace-nowrap">
                        {formatCurrency(Number(fine.amount || 0), tenant?.currency_code || 'USD')}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="mt-2 pt-2 border-t flex justify-between text-sm font-semibold">
                  <span>Total</span>
                  <span>{formatCurrency(reportTotal, tenant?.currency_code || 'USD')}</span>
                </div>
              </div>
              {reportCustomer?.email && (
                <p className="mt-2 text-xs text-muted-foreground">Sending to {reportCustomer.email}</p>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => sendTollReportMutation.mutate()}
              disabled={sendTollReportMutation.isPending}
            >
              {sendTollReportMutation.isPending ? "Sending..." : "Send statement + link"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};
