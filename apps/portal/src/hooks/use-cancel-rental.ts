import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { useAuditLog } from "./use-audit-log";
import { formatCurrency } from "@/lib/format-utils";
import { useTenant } from "@/contexts/TenantContext";
import type { RefundPart } from "@/lib/refund-parts";
import { sendRefund } from "@/lib/send-refund";

interface CancelRefundParams {
  rentalId: string;
  paymentId?: string;
  refundType: "full" | "partial" | "none";
  refundAmount?: number;
  reason: string;
  cancelledBy: string;
  tenantId?: string;
  /**
   * The payment was recorded by hand (cash, transfer). The cancel function only
   * knows card refunds and silently did nothing for these, so the refund is
   * recorded here, charge by charge, once the rental is cancelled.
   */
  recordParts?: RefundPart[];
}

interface CancelRefundResult {
  success: boolean;
  message?: string;
  refund?: {
    type: string;
    refundId?: string;
    amount?: number;
    status?: string;
    message?: string;
  };
  notificationData?: {
    customerName: string;
    customerEmail: string;
    customerPhone?: string;
    vehicleName: string;
    vehicleReg?: string;
    bookingRef: string;
    reason: string;
    refundType: string;
    refundAmount?: number;
  };
  error?: string;
}

export const useCancelRental = () => {
  const queryClient = useQueryClient();
  const { logAction } = useAuditLog();
  const { tenant } = useTenant();

  return useMutation({
    mutationFn: async (
      params: CancelRefundParams
    ): Promise<CancelRefundResult & { params: CancelRefundParams; recordedCents?: number; refundProblem?: string | null }> => {
      const { recordParts, ...request } = params;
      const byHand = !!recordParts?.length && !!params.paymentId && params.refundType !== "none";
      // Call the cancel-rental-refund edge function
      const { data, error } = await supabase.functions.invoke("cancel-rental-refund", {
        body: byHand ? { ...request, refundType: "none", refundAmount: undefined } : request,
      });

      if (error) {
        // The real reason ("The refund did not go through…") is in the reply.
        let detail = "";
        try {
          detail = (await (error as any)?.context?.json?.())?.error || "";
        } catch {
          /* no readable reply */
        }
        throw new Error(detail || error.message || "Failed to cancel rental");
      }

      if (!data.success) {
        throw new Error(data.error || "Cancellation failed");
      }

      let recordedCents = 0;
      let refundProblem: string | null = null;
      if (byHand) {
        const outcome = await sendRefund({
          rentalId: params.rentalId,
          paymentId: params.paymentId!,
          tenantId: params.tenantId,
          parts: recordParts!,
          full: params.refundType === "full",
          reason: `Rental cancelled: ${params.reason}`,
          // The cancellation message already says how much is refunded.
          tellCustomer: false,
        });
        recordedCents = outcome.refundedCents;
        refundProblem = outcome.stopped ?? outcome.reconcile;
        if (data.notificationData && recordedCents > 0) {
          data.notificationData.refundType = outcome.stopped ? "partial" : params.refundType;
          data.notificationData.refundAmount = recordedCents / 100;
        }
      } else if (params.refundType !== "none" && !["full", "partial", "cancelled"].includes(data.refund?.type)) {
        refundProblem = data.refund?.message || "This payment has no card behind it, so nothing was sent back.";
      }

      // Send cancellation notification if we have notification data
      if (data.notificationData && data.notificationData.customerEmail) {
        // Sent in the background: the rental is already cancelled, and staff should
        // not wait on an email. A failure is logged, never shown as a failed cancel.
        void supabase.functions
          .invoke("notify-booking-cancelled", { body: data.notificationData })
          .catch((notifyError) => console.error("Failed to send cancellation notification:", notifyError));
      }

      return { ...data, params, recordedCents, refundProblem };
    },
    onSuccess: (data) => {
      const { params } = data;
      // Invalidate relevant queries
      queryClient.invalidateQueries({ queryKey: ["rentals"] });
      queryClient.invalidateQueries({ queryKey: ["rental"] });
      queryClient.invalidateQueries({ queryKey: ["payments"] });
      queryClient.invalidateQueries({ queryKey: ["pending-bookings"] });
      queryClient.invalidateQueries({ queryKey: ["vehicles"] });
      queryClient.invalidateQueries({ queryKey: ["rental-payments-ledger-v2", params.rentalId] });

      // Audit log for rental cancellation
      logAction({
        action: "rental_cancelled",
        entityType: "rental",
        entityId: params.rentalId,
        details: {
          reason: params.reason,
          refund_type: params.refundType,
          refund_amount: params.refundAmount,
          cancelled_by: params.cancelledBy,
          payment_id: params.paymentId
        }
      });

      // Audit log for refund if applicable
      if (data.refund && params.paymentId && (data.refund.type === "full" || data.refund.type === "partial")) {
        logAction({
          action: "payment_refunded",
          entityType: "payment",
          entityId: params.paymentId,
          details: {
            refund_type: data.refund.type,
            refund_amount: data.refund.amount,
            rental_id: params.rentalId
          }
        });
      }

      let successMessage = "Rental cancelled successfully.";
      if (data.refund) {
        if (data.refund.type === "full" || data.refund.type === "partial") {
          const currencyCode = tenant?.currency_code || 'USD';
          successMessage += ` Refund of ${formatCurrency(data.refund.amount || 0, currencyCode)} processed.`;
        } else if (data.refund.type === "cancelled") {
          successMessage += " Payment hold released.";
        }
      }

      if (data.recordedCents) {
        successMessage += ` A refund of ${formatCurrency(data.recordedCents / 100, tenant?.currency_code || 'USD')} is recorded. Give the money back to the customer yourself.`;
        logAction({
          action: "payment_refunded",
          entityType: "payment",
          entityId: params.paymentId!,
          details: { refund_type: params.refundType, refund_amount: data.recordedCents / 100, rental_id: params.rentalId },
        });
      }

      if (data.refundProblem) {
        toast({
          title: "Rental cancelled, but not fully refunded",
          description: `${data.recordedCents ? `Only ${formatCurrency(data.recordedCents / 100, tenant?.currency_code || 'USD')} was refunded. ` : ""}${data.refundProblem} You can refund it on Payments.`,
          variant: "destructive",
        });
      } else {
        toast({
          title: "Cancellation Complete",
          description: successMessage,
        });
      }

      // Bonzah refused to cancel an issued policy: it is still live and still
      // paid for, so say so instead of letting "cancelled" imply it is gone.
      if ((data as any).policyCancellationWarning) {
        toast({
          title: "Insurance still active at Bonzah",
          description: (data as any).policyCancellationWarning,
          variant: "destructive",
        });
      }
      queryClient.invalidateQueries({ queryKey: ["rental-insurance-policies", params.rentalId] });
    },
    onError: (error: Error) => {
      toast({
        title: "Cancellation Failed",
        description: error.message,
        variant: "destructive",
      });
    },
  });
};
