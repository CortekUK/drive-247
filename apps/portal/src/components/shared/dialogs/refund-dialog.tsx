import { useState, useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage, FormDescription } from "@/components/ui/form";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { useTenant } from "@/contexts/TenantContext";
import { DollarSign, Percent, AlertCircle } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { formatCurrency, getCurrencySymbol } from "@/lib/format-utils";
import { useAuditLogOnOpen } from "@/hooks/use-audit-log-on-open";
import { useAuditLog } from "@/hooks/use-audit-log";
import { splitRefund, type RefundPart } from "@/lib/refund-parts";
import { sendRefund } from "@/lib/send-refund";

const refundSchema = z.object({
  refundType: z.enum(["full", "partial"]),
  amountType: z.enum(["fixed", "percentage"]).optional(),
  refundAmount: z.number().min(0.01, "Amount must be greater than 0").optional(),
  refundPercentage: z.number().min(0.01, "Percentage must be greater than 0").max(100, "Percentage cannot exceed 100").optional(),
  reason: z.string().min(1, "Reason is required"),
}).refine((data) => {
  if (data.refundType === "partial") {
    return data.amountType && (data.refundAmount || data.refundPercentage);
  }
  return true;
}, {
  message: "Please specify refund amount or percentage for partial refund",
  path: ["refundAmount"],
});

type RefundFormData = z.infer<typeof refundSchema>;

interface RefundDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  rentalId: string;
  paymentId?: string;
  extensionId?: string;
  category: string; // Tax, Service Fee, Pre-Authorization, Rental
  totalAmount: number;
  paidAmount: number;
  /**
   * What this payment can still give back, charge by charge. With it the window
   * refunds the whole payment or one charge of it; without it, `category` alone.
   */
  parts?: RefundPart[];
  /** Recorded by hand (cash, transfer): nothing is sent, staff give it back themselves. */
  recordOnly?: boolean;
  onSuccess?: (refundAmount: number) => void;
}

export const RefundDialog = ({
  open,
  onOpenChange,
  rentalId,
  paymentId,
  extensionId,
  category: categoryProp,
  totalAmount: totalProp,
  paidAmount: paidProp,
  parts,
  recordOnly = false,
  onSuccess,
}: RefundDialogProps) => {
  /* A payment settles several charges, and each is refunded on its own. */
  const choices = (parts ?? []).filter((p) => p.cents > 0);
  const [chosenKey, setChosenKey] = useState("all");
  const chosen = chosenKey === "all" ? choices : choices.filter((p) => p.key === chosenKey);
  const byParts = choices.length > 0;
  const chosenCents = chosen.reduce((sum, p) => sum + p.cents, 0);
  const category = byParts ? (chosen.length === 1 ? chosen[0].category : "Payment") : categoryProp;
  const totalAmount = byParts ? chosenCents / 100 : totalProp;
  const paidAmount = byParts ? chosenCents / 100 : paidProp;
  const [loading, setLoading] = useState(false);
  /* Which charge is being refunded now, when there are several. */
  const [step, setStep] = useState<{ n: number; of: number } | null>(null);
  /* Money is moving charge by charge: the window stays until it is done. */
  const setOpen = (next: boolean) => {
    if (!loading) onOpenChange(next);
  };
  const { toast } = useToast();
  const { tenant } = useTenant();
  const queryClient = useQueryClient();
  const { logAction } = useAuditLog();

  useAuditLogOnOpen({
    open,
    action: "payment_refund_warning_shown",
    entityType: "payment",
    entityId: rentalId,
    details: { category, totalAmount, paidAmount },
  });

  const maxRefundAmount = Math.min(paidAmount, totalAmount);

  const form = useForm<RefundFormData>({
    resolver: zodResolver(refundSchema),
    defaultValues: {
      refundType: "full",
      amountType: "fixed",
      refundAmount: undefined,
      refundPercentage: undefined,
      reason: "",
    },
  });

  const refundType = form.watch("refundType");
  const amountType = form.watch("amountType");
  const refundPercentage = form.watch("refundPercentage");
  const refundAmount = form.watch("refundAmount");

  // Calculate the actual refund amount based on inputs
  const calculatedRefundAmount = refundType === "full"
    ? maxRefundAmount
    : amountType === "percentage" && refundPercentage
      ? (maxRefundAmount * refundPercentage) / 100
      : refundAmount || 0;

  // Reset form when dialog closes
  useEffect(() => {
    if (!open) {
      setChosenKey("all");
      form.reset({
        refundType: "full",
        amountType: "fixed",
        refundAmount: undefined,
        refundPercentage: undefined,
        reason: "",
      });
    }
  }, [open, form]);

  const onSubmit = async (data: RefundFormData) => {
    setLoading(true);
    // Set when Stripe moved the money but the ledger row failed to save. Never a
    // retry signal — see the reconciliation branch below.
    let requiresReconciliation = false;
    let reconciliationWarning: string | null = null;
    let shortfallWarning: string | null = null;
    let actuallyRefunded: number | null = null;
    try {
      // Round to whole cents HERE, at the source. The percentage path produced
      // values like 16.665, which each destination then rounded independently:
      // Stripe from Math.round(x*100), the ledger via a numeric(12,2) cast, and
      // the Xero/Zoho credit note from its own Math.round — so one refund could
      // be recorded as three different amounts that never reconcile. Nothing
      // downstream can repair a sub-cent input; it can only round it its own way.
      const rawRefundAmount = data.refundType === "full"
        ? maxRefundAmount
        : data.amountType === "percentage" && data.refundPercentage
          ? (maxRefundAmount * data.refundPercentage) / 100
          : data.refundAmount || 0;
      const finalRefundAmount = Math.round((Number(rawRefundAmount) + Number.EPSILON) * 100) / 100;

      if (finalRefundAmount <= 0) {
        throw new Error("Invalid refund amount");
      }

      if (finalRefundAmount > maxRefundAmount) {
        throw new Error(`Refund amount cannot exceed ${formatCurrency(maxRefundAmount, tenant?.currency_code || 'USD')}`);
      }

      if (byParts) {
        const outcome = await sendRefund({
          rentalId,
          paymentId: paymentId!,
          tenantId: tenant?.id,
          parts: splitRefund(chosen, Math.round(finalRefundAmount * 100)),
          full: data.refundType === "full",
          reason: data.reason,
          onStep: (n, of) => setStep(of > 1 ? { n, of } : null),
        });
        if (outcome.refundedCents === 0 && outcome.stopped) throw new Error(outcome.stopped);
        requiresReconciliation = !!outcome.reconcile;
        reconciliationWarning = outcome.reconcile;
        if (outcome.stopped) {
          actuallyRefunded = outcome.refundedCents / 100;
          shortfallWarning = `${formatCurrency(actuallyRefunded, tenant?.currency_code || 'USD')} of ${formatCurrency(finalRefundAmount, tenant?.currency_code || 'USD')} was refunded, then it stopped. ${outcome.stopped}`;
        }
      } else if (category === 'Fine') {
        // Fine refunds are handled client-side since fine ledger entries
        // may not have rental_id (the edge function filters by rental_id)
        const { data: rental } = await supabase
          .from('rentals')
          .select('customer_id, vehicle_id, tenant_id')
          .eq('id', rentalId)
          .single();
        if (!rental) throw new Error('Rental not found');

        // Count existing Fine refunds for this rental to generate a unique due_date
        // (ux_rental_charge_unique constrains on rental_id + due_date + type + category)
        const { count: existingRefunds } = await supabase
          .from('ledger_entries')
          .select('id', { count: 'exact', head: true })
          .eq('rental_id', rentalId)
          .eq('type', 'Refund')
          .eq('category', 'Fine');

        const today = new Date();
        // Offset the due_date by the number of existing refunds to ensure uniqueness
        if (existingRefunds && existingRefunds > 0) {
          today.setDate(today.getDate() + existingRefunds);
        }
        const dueDateStr = today.toISOString().split('T')[0];

        // Create a refund ledger entry
        const insertData: Record<string, any> = {
          rental_id: rentalId,
          customer_id: rental.customer_id,
          tenant_id: rental.tenant_id || tenant?.id,
          entry_date: new Date().toISOString().split('T')[0],
          due_date: dueDateStr,
          type: 'Refund',
          category: 'Fine',
          amount: -Math.abs(finalRefundAmount),
          remaining_amount: 0,
          reference: `Fine Refund: ${data.reason}`,
        };
        if (rental.vehicle_id) {
          insertData.vehicle_id = rental.vehicle_id;
        }

        const { error: ledgerError } = await supabase
          .from('ledger_entries')
          .insert(insertData);
        if (ledgerError) {
          console.error('Ledger insert error:', ledgerError);
          throw new Error(`Failed to create refund ledger entry: ${ledgerError.message}`);
        }
      } else {
        // Call the process-refund edge function for all other categories
        const { data: result, error } = await supabase.functions.invoke('process-refund', {
          body: {
            rentalId,
            paymentId,
            extensionId,
            refundType: data.refundType,
            refundAmount: finalRefundAmount,
            category,
            reason: data.reason,
            processedBy: 'admin',
            tenantId: tenant?.id,
          }
        });

        if (error) {
          // supabase.functions.invoke surfaces only "Edge Function returned a
          // non-2xx status code"; the actual reason (e.g. "No refundable amount
          // available", "Your role cannot issue refunds") is in the response
          // body. Without this the operator cannot tell a permission problem
          // from an arithmetic one, and retries blindly.
          let detail = '';
          try {
            const body = await (error as any)?.context?.json?.();
            detail = body?.error || '';
          } catch { /* body already consumed or not JSON */ }
          throw new Error(detail || error.message || 'Refund processing failed');
        }

        if (!result?.success) {
          throw new Error(result?.error || 'Refund processing failed');
        }

        // The refund settled at Stripe but the ledger row did not save. This is
        // NOT a retryable failure — the money has already left the balance, and
        // retrying issues a second real refund. Surface it as a warning the
        // operator must act on, not an error they will click through.
        requiresReconciliation = !!result?.requiresReconciliation;
        reconciliationWarning = result?.warning || null;
        // Stripe returned less than was asked for. The shortfall is not recorded,
        // so it remains refundable — but the operator has to know, or they will
        // believe the customer was made whole.
        if (result?.unrecordedRemainder > 0 && result?.shortfallWarning) {
          shortfallWarning = result.shortfallWarning;
          actuallyRefunded = Number(result?.recordedAmount ?? finalRefundAmount);
        }
      }

      if (requiresReconciliation) {
        toast({
          variant: "destructive",
          title: "Refund sent — needs reconciliation",
          description: reconciliationWarning
            || `The refund reached Stripe but could not be recorded. Do NOT retry it; reconcile manually.`,
        });
      } else {
        toast({
          title: shortfallWarning ? "Partly refunded" : "Refund Processed",
          description: shortfallWarning
            || (recordOnly
              ? `${formatCurrency(finalRefundAmount, tenant?.currency_code || 'USD')} is recorded as refunded. Give the money back to the customer yourself.`
              : byParts && chosen.length > 1
                ? `${formatCurrency(finalRefundAmount, tenant?.currency_code || 'USD')} has been refunded.`
                : `${formatCurrency(finalRefundAmount, tenant?.currency_code || 'USD')} has been refunded for ${category}.`),
          ...(shortfallWarning ? { variant: "destructive" as const } : {}),
        });
      }

      logAction({ action: "payment_refunded", entityType: "payment", entityId: rentalId, details: { category, refund_amount: actuallyRefunded ?? finalRefundAmount, reason: data.reason } });

      // Invalidate queries to refresh data
      const invalidateOptions = { refetchType: 'all' as const };
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['rental-totals'], ...invalidateOptions }),
        queryClient.invalidateQueries({ queryKey: ['rental-charges'], ...invalidateOptions }),
        queryClient.invalidateQueries({ queryKey: ['rental-payments'], ...invalidateOptions }),
        queryClient.invalidateQueries({ queryKey: ['rental-invoice'], ...invalidateOptions }),
        queryClient.invalidateQueries({ queryKey: ['rental-refund-breakdown'], ...invalidateOptions }),
        queryClient.invalidateQueries({ queryKey: ['rental-payment-breakdown'], ...invalidateOptions }),
        queryClient.invalidateQueries({ queryKey: ['rental-extension-totals'], ...invalidateOptions }),
        queryClient.invalidateQueries({ queryKey: ['rental-insurance-policies'], ...invalidateOptions }),
        queryClient.invalidateQueries({ queryKey: ['payments-data'], ...invalidateOptions }),
        queryClient.invalidateQueries({ queryKey: ['rental', rentalId], ...invalidateOptions }),
      ]);

      onSuccess?.(actuallyRefunded ?? finalRefundAmount);
      form.reset();
      onOpenChange(false);
    } catch (error: any) {
      console.error("Refund error:", error);
      toast({
        title: "Refund Failed",
        description: error.message || "Failed to process refund. Please try again.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
      setStep(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="sm:max-w-[600px]">
        <DialogHeader className="text-left">
          <DialogTitle>Refund {byParts ? "this payment" : category}</DialogTitle>
          <DialogDescription>
            {recordOnly
              ? "This payment was recorded by hand, so no money is sent. This records the refund, and you give the money back yourself."
              : byParts
                ? "The money goes back the way the customer paid."
                : `Process a refund for the ${category.toLowerCase()} charge.`}
          </DialogDescription>
        </DialogHeader>

        {maxRefundAmount <= 0 && (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>
              No refundable amount available. The customer has not made any payments for this charge.
            </AlertDescription>
          </Alert>
        )}

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
            {/* Which charges: the whole payment, or one part of it */}
            {byParts && choices.length > 1 && (
              <div className="space-y-2">
                <Label>What to refund</Label>
                <RadioGroup value={chosenKey} onValueChange={setChosenKey} className="gap-0 overflow-hidden rounded-lg border">
                  {[
                    { key: "all", name: "Everything", cents: choices.reduce((sum, p) => sum + p.cents, 0) },
                    ...choices.map((p) => ({ key: p.key, name: p.category, cents: p.cents })),
                  ].map((row) => (
                    <Label
                      key={row.key}
                      htmlFor={`refund-${row.key}`}
                      className="flex cursor-pointer items-center gap-3 border-b px-3 py-2.5 text-sm font-normal last:border-b-0 hover:bg-muted/50"
                    >
                      <RadioGroupItem value={row.key} id={`refund-${row.key}`} />
                      <span className="flex-1">{row.name}</span>
                      <span className="tabular-nums">{formatCurrency(row.cents / 100, tenant?.currency_code || 'USD')}</span>
                    </Label>
                  ))}
                </RadioGroup>
              </div>
            )}

            {/* Summary Row */}
            {!byParts && (
            <div className="bg-muted/50 rounded-lg p-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
                <div>
                  <p className="text-muted-foreground text-xs">Total Charged</p>
                  <p className="font-semibold mt-0.5">{formatCurrency(totalAmount, tenant?.currency_code || 'USD')}</p>
                </div>
                <div>
                  <p className="text-muted-foreground text-xs">Amount Paid</p>
                  <p className="font-semibold text-green-600 mt-0.5">{formatCurrency(paidAmount, tenant?.currency_code || 'USD')}</p>
                </div>
                <div>
                  <p className="text-muted-foreground text-xs">Maximum Refundable</p>
                  <p className="font-bold text-lg">{formatCurrency(maxRefundAmount, tenant?.currency_code || 'USD')}</p>
                </div>
              </div>
            </div>
            )}

            {/* Refund Type & Partial Options */}
            <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="refundType"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Refund Type</FormLabel>
                    <FormControl>
                      <RadioGroup
                        onValueChange={field.onChange}
                        defaultValue={field.value}
                        className="flex gap-4"
                      >
                        <div className="flex items-center space-x-2">
                          <RadioGroupItem value="full" id="full" />
                          <Label htmlFor="full" className="cursor-pointer text-sm">
                            Full ({formatCurrency(maxRefundAmount, tenant?.currency_code || 'USD')})
                          </Label>
                        </div>
                        <div className="flex items-center space-x-2">
                          <RadioGroupItem value="partial" id="partial" />
                          <Label htmlFor="partial" className="cursor-pointer text-sm">
                            Partial
                          </Label>
                        </div>
                      </RadioGroup>
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {refundType === "partial" && (
                <FormField
                  control={form.control}
                  name="amountType"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Specify Amount By</FormLabel>
                      <FormControl>
                        <RadioGroup
                          onValueChange={field.onChange}
                          defaultValue={field.value}
                          className="flex gap-4"
                        >
                          <div className="flex items-center space-x-2">
                            <RadioGroupItem value="fixed" id="fixed" />
                            <Label htmlFor="fixed" className="cursor-pointer flex items-center gap-1 text-sm">
                              <DollarSign className="h-3.5 w-3.5" />
                              Fixed
                            </Label>
                          </div>
                          <div className="flex items-center space-x-2">
                            <RadioGroupItem value="percentage" id="percentage" />
                            <Label htmlFor="percentage" className="cursor-pointer flex items-center gap-1 text-sm">
                              <Percent className="h-3.5 w-3.5" />
                              Percentage
                            </Label>
                          </div>
                        </RadioGroup>
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              )}
            </div>

            {/* Partial Amount Input */}
            {refundType === "partial" && (
              <div className="grid grid-cols-2 gap-x-6">
                {amountType === "fixed" && (
                  <FormField
                    control={form.control}
                    name="refundAmount"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Refund Amount ({getCurrencySymbol(tenant?.currency_code || 'USD')})</FormLabel>
                        <FormControl>
                          <div className="relative">
                            <DollarSign className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                            <Input
                              type="number"
                              step="0.01"
                              max={maxRefundAmount}
                              placeholder="Enter amount"
                              className="pl-9"
                              {...field}
                              value={field.value ?? ''}
                              onChange={(e) => field.onChange(e.target.value === '' ? undefined : parseFloat(e.target.value))}
                            />
                          </div>
                        </FormControl>
                        <FormDescription>
                          Max: {formatCurrency(maxRefundAmount, tenant?.currency_code || 'USD')}
                        </FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                )}

                {amountType === "percentage" && (
                  <FormField
                    control={form.control}
                    name="refundPercentage"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Refund Percentage (%)</FormLabel>
                        <FormControl>
                          <div className="relative">
                            <Input
                              type="number"
                              step="any"
                              min="0.01"
                              max="100"
                              placeholder="Enter percentage"
                              className="pr-9"
                              {...field}
                              value={field.value ?? ''}
                              onChange={(e) => field.onChange(e.target.value === '' ? undefined : parseFloat(e.target.value))}
                            />
                            <Percent className="absolute right-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                          </div>
                        </FormControl>
                        {field.value && (
                          <FormDescription>
                            = {formatCurrency((maxRefundAmount * field.value) / 100, tenant?.currency_code || 'USD')}
                          </FormDescription>
                        )}
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                )}
              </div>
            )}

            {/* Reason */}
            <FormField
              control={form.control}
              name="reason"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Reason for Refund <span className="text-red-500">*</span></FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="Enter the reason for this refund..."
                      className="resize-none"
                      rows={3}
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Refund Amount Preview */}
            {calculatedRefundAmount > 0 && (
              <div className="bg-primary/10 rounded-lg p-3 border border-primary/20 flex items-center justify-between">
                <p className="text-sm text-muted-foreground">Refund Amount</p>
                <p className="text-xl font-bold text-primary">{formatCurrency(calculatedRefundAmount, tenant?.currency_code || 'USD')}</p>
              </div>
            )}

            {loading && step && (
              <p role="status" className="text-sm text-muted-foreground">
                Each charge is refunded on its own. Keep this page open until it is done.
              </p>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t max-sm:flex-col-reverse max-sm:pt-4">
              <Button type="button" variant="outline" disabled={loading} onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={loading || maxRefundAmount <= 0}
                variant="destructive"
              >
                {loading ? (step ? `Refunding ${step.n} of ${step.of}...` : "Processing...") : recordOnly ? "Record Refund" : "Process Refund"}
              </Button>
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
};
