import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useCancelRental } from "@/hooks/use-cancel-rental";
import { useAuth } from "@/stores/auth-store";
import { useTenant } from "@/contexts/TenantContext";
import { AlertTriangle, Loader2, Shield } from "lucide-react";
import { formatCurrency, getCurrencySymbol } from "@/lib/format-utils";
import { useAuditLogOnOpen } from "@/hooks/use-audit-log-on-open";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { splitRefund, type RefundPart } from "@/lib/refund-parts";

interface CancelRentalDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  rental: {
    id: string;
    customer?: { name?: string; email?: string };
    vehicle?: { make?: string; model?: string };
    monthly_amount?: number;
  };
  payment?: {
    id: string;
    amount?: number;
    stripe_payment_intent_id?: string;
    capture_status?: string;
  };
  /** True when the rental has no money in at all: there is then nothing to refund. */
  nothingPaid?: boolean;
  /** True when money came in and all of it has already gone back. */
  alreadyRefunded?: boolean;
  /** Set when the payment was recorded by hand: its refund is recorded, never sent. */
  recordParts?: RefundPart[];
  /** Money from the rental's other payments. Cancelling never refunds these. */
  otherPaid?: number;
}

export function CancelRentalDialog({
  open,
  onOpenChange,
  rental,
  payment,
  nothingPaid = false,
  alreadyRefunded = false,
  recordParts,
  otherPaid = 0,
}: CancelRentalDialogProps) {
  const { user } = useAuth();
  const { tenant } = useTenant();
  const cancelRental = useCancelRental();

  useAuditLogOnOpen({
    open,
    action: "rental_cancel_warning_shown",
    entityType: "rental",
    entityId: rental?.id,
    details: { customer: rental?.customer?.name, vehicle: `${rental?.vehicle?.make} ${rental?.vehicle?.model}` },
  });

  const [refundType, setRefundType] = useState<"full" | "partial" | "none">(nothingPaid ? "none" : "full");
  useEffect(() => { if (open && nothingPaid) setRefundType("none"); }, [open, nothingPaid]);
  const [refundAmount, setRefundAmount] = useState<string>("");
  const [reason, setReason] = useState("");

  const maxRefundAmount = payment?.amount || rental.monthly_amount || 0;
  const isPreAuth = payment?.capture_status === "requires_capture";
  const currencyCode = tenant?.currency_code || 'USD';
  const currencySymbol = getCurrencySymbol(currencyCode);

  // Fetch insurance charges for this rental
  const { data: insuranceInfo } = useQuery({
    queryKey: ['rental-insurance-summary', rental.id],
    queryFn: async () => {
      // Get active insurance policies
      const { data: policies } = await supabase
        .from('bonzah_insurance_policies')
        .select('id, premium_amount, status')
        .eq('rental_id', rental.id)
        .in('status', ['active', 'quoted', 'payment_pending']);

      // Get unpaid insurance ledger charges
      const { data: charges } = await supabase
        .from('ledger_entries')
        .select('id, amount, remaining_amount')
        .eq('rental_id', rental.id)
        .eq('category', 'Insurance')
        .eq('type', 'Charge')
        .gt('remaining_amount', 0);

      const totalPremium = (policies || []).reduce((sum, p) => sum + (p.premium_amount || 0), 0);
      const unpaidAmount = (charges || []).reduce((sum, c) => sum + (c.remaining_amount || 0), 0);
      const policyCount = policies?.length || 0;

      return { totalPremium, unpaidAmount, policyCount };
    },
    enabled: open,
  });

  const handleCancel = async () => {
    if (!reason.trim()) {
      return;
    }

    const params = {
      rentalId: rental.id,
      paymentId: payment?.id,
      refundType,
      refundAmount: refundType === "partial" ? parseFloat(refundAmount) : undefined,
      reason: reason.trim(),
      cancelledBy: user?.id || "unknown",
      tenantId: tenant?.id,
      recordParts:
        recordParts && refundType !== "none"
          ? refundType === "full"
            ? recordParts
            : splitRefund(recordParts, Math.round(parseFloat(refundAmount) * 100))
          : undefined,
    };

    await cancelRental.mutateAsync(params);
    onOpenChange(false);
  };

  const handleClose = () => {
    setRefundType(nothingPaid ? "none" : "full");
    setRefundAmount("");
    setReason("");
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-[500px] max-h-[90vh] overflow-y-auto">
        <DialogHeader className="text-left">
          <DialogTitle className="flex items-center gap-2 text-red-600">
            <AlertTriangle className="h-5 w-5" />
            Cancel Rental
          </DialogTitle>
          <DialogDescription>
            Cancel the rental for {rental.customer?.name || "Customer"} -{" "}
            {rental.vehicle?.make} {rental.vehicle?.model}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          {/* Refund Options */}
          <div className="space-y-3">
            <Label>Refund Option</Label>
            {nothingPaid ? (
              <div className="rounded-lg border bg-muted/40 p-3">
                <p className="text-sm text-muted-foreground">
                  {alreadyRefunded
                    ? "Everything paid on this rental has already been refunded, so there is nothing left to refund."
                    : "Nothing has been paid on this rental, so there is nothing to refund."}
                </p>
              </div>
            ) : isPreAuth ? (
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
                <p className="text-sm text-blue-800">
                  This is a pre-authorized payment. The hold of{" "}
                  <strong>{formatCurrency(maxRefundAmount, currencyCode)}</strong> will be released automatically.
                  No refund is needed as the payment was never captured.
                </p>
              </div>
            ) : (
              <RadioGroup
                value={refundType}
                onValueChange={(value) => setRefundType(value as "full" | "partial" | "none")}
                className="space-y-2"
              >
                <div className="flex items-center space-x-2 border rounded-lg p-3 cursor-pointer hover:bg-gray-50">
                  <RadioGroupItem value="full" id="full" />
                  <Label htmlFor="full" className="cursor-pointer flex-1">
                    <div className="font-medium">Full Refund</div>
                    <div className="text-sm text-muted-foreground">
                      {recordParts
                        ? `Record ${formatCurrency(maxRefundAmount, currencyCode)} as refunded. You give the money back yourself.`
                        : `Refund ${formatCurrency(maxRefundAmount, currencyCode)} to customer`}
                    </div>
                  </Label>
                </div>
                <div className="flex items-center space-x-2 border rounded-lg p-3 cursor-pointer hover:bg-gray-50">
                  <RadioGroupItem value="partial" id="partial" />
                  <Label htmlFor="partial" className="cursor-pointer flex-1">
                    <div className="font-medium">Partial Refund</div>
                    <div className="text-sm text-muted-foreground">
                      Refund a specific amount
                    </div>
                  </Label>
                </div>
                <div className="flex items-center space-x-2 border rounded-lg p-3 cursor-pointer hover:bg-gray-50">
                  <RadioGroupItem value="none" id="none" />
                  <Label htmlFor="none" className="cursor-pointer flex-1">
                    <div className="font-medium">No Refund</div>
                    <div className="text-sm text-muted-foreground">
                      Cancel without refunding
                    </div>
                  </Label>
                </div>
              </RadioGroup>
            )}
            {otherPaid > 0 && (
              <p className="text-sm text-muted-foreground">
                This is the newest payment only. {formatCurrency(otherPaid, currencyCode)} from other payments stays with you. Refund it on Payments if it should go back.
              </p>
            )}
          </div>

          {/* Partial Refund Amount */}
          {refundType === "partial" && !isPreAuth && (
            <div className="space-y-2">
              <Label htmlFor="refundAmount">Refund Amount ({currencySymbol})</Label>
              <Input
                id="refundAmount"
                type="number"
                min="0"
                max={maxRefundAmount}
                step="0.01"
                value={refundAmount}
                onChange={(e) => setRefundAmount(e.target.value)}
                placeholder={`Max: ${formatCurrency(maxRefundAmount, currencyCode)}`}
              />
              {parseFloat(refundAmount) > maxRefundAmount && (
                <p className="text-sm text-red-500">
                  Amount cannot exceed {formatCurrency(maxRefundAmount, currencyCode)}
                </p>
              )}
            </div>
          )}

          {/* Reason */}
          <div className="space-y-2">
            <Label htmlFor="reason">
              Reason for Cancellation <span className="text-red-500">*</span>
            </Label>
            <Textarea
              id="reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Please provide a reason for this cancellation..."
              rows={3}
            />
            <p className="text-sm text-muted-foreground">Required. The customer sees this.</p>
          </div>

          {/* Insurance Info */}
          {insuranceInfo && insuranceInfo.policyCount > 0 && (
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
              <div className="flex items-center gap-2 mb-1">
                <Shield className="h-4 w-4 text-blue-600" />
                <span className="text-sm font-medium text-blue-800">
                  Insurance ({insuranceInfo.policyCount} {insuranceInfo.policyCount === 1 ? 'policy' : 'policies'})
                </span>
              </div>
              <div className="text-sm text-blue-700 space-y-0.5">
                <p>Total premium: <strong>{formatCurrency(insuranceInfo.totalPremium, currencyCode)}</strong></p>
                {insuranceInfo.unpaidAmount > 0 && (
                  <p>Unpaid insurance charges: <strong>{formatCurrency(insuranceInfo.unpaidAmount, currencyCode)}</strong> (will be written off)</p>
                )}
                <p className="text-xs text-blue-600 mt-1">
                  Policies will be cancelled on Bonzah. Premium refund to tenant's Bonzah balance is subject to Bonzah approval.
                </p>
              </div>
            </div>
          )}

          {/* Warning */}
          <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3">
            <p className="text-sm text-yellow-800">
              <strong>Note:</strong> This action will:
              <ul className="list-disc list-outside pl-4 mt-1 space-y-1">
                <li>Cancel the rental and free the car for these dates</li>
                {isPreAuth ? (
                  <li>Release the payment hold on the customer's card</li>
                ) : refundType !== "none" ? (
                  <li>{recordParts ? `Record a ${refundType} refund (no money is sent)` : `Send a ${refundType} refund to the customer's card`}</li>
                ) : (
                  <li>Not issue any refund</li>
                )}
                {insuranceInfo && insuranceInfo.policyCount > 0 && (
                  <li>Cancel {insuranceInfo.policyCount} insurance {insuranceInfo.policyCount === 1 ? 'policy' : 'policies'} on Bonzah{insuranceInfo.unpaidAmount > 0 ? ` and write off ${formatCurrency(insuranceInfo.unpaidAmount, currencyCode)} in unpaid insurance charges` : ''}</li>
                )}
                <li>Send a notification email to the customer</li>
              </ul>
            </p>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={handleClose} disabled={cancelRental.isPending}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            onClick={handleCancel}
            disabled={
              cancelRental.isPending ||
              !reason.trim() ||
              (refundType === "partial" &&
                (!refundAmount || parseFloat(refundAmount) <= 0 || parseFloat(refundAmount) > maxRefundAmount))
            }
          >
            {cancelRental.isPending ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Processing...
              </>
            ) : (
              "Confirm Cancellation"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
