import { supabase } from "@/integrations/supabase/client";
import type { RefundPart } from "@/lib/refund-parts";

export type RefundOutcome = {
  /** What really went back, in cents. */
  refundedCents: number;
  /** Set when it stopped before the end, in words for staff. */
  stopped: string | null;
  /** The provider sent the money but our record failed: never retry this one. */
  reconcile: string | null;
};

/**
 * Sends one refund per charge, one after the other, and stops at the first that
 * fails. It never throws: some money may already have gone back by then, so the
 * caller has to be told how much. The customer gets one message for the whole
 * amount (with the last part), or none when `tellCustomer` is false.
 */
export async function sendRefund(opts: {
  rentalId: string;
  paymentId: string;
  tenantId?: string;
  parts: RefundPart[];
  full: boolean;
  reason: string;
  tellCustomer?: boolean;
  /** Called before each charge: which one, out of how many. A card takes about 8 seconds each. */
  onStep?: (step: number, of: number) => void;
}): Promise<RefundOutcome> {
  const { rentalId, paymentId, tenantId, parts, full, reason, tellCustomer = true, onStep } = opts;
  const total = parts.reduce((sum, p) => sum + p.cents, 0);
  let refundedCents = 0;
  let reconcile: string | null = null;

  for (const [i, part] of parts.entries()) {
    const last = i === parts.length - 1;
    onStep?.(i + 1, parts.length);
    const { data, error } = await supabase.functions.invoke("process-refund", {
      body: {
        rentalId,
        paymentId,
        extensionId: part.extensionId ?? undefined,
        refundType: full ? "full" : "partial",
        refundAmount: part.cents / 100,
        category: part.category,
        reason,
        processedBy: "admin",
        tenantId,
        notifyCustomer: tellCustomer && last,
        notifyAmount: tellCustomer && last && parts.length > 1 ? total / 100 : undefined,
      },
    });

    let problem: string | null = null;
    if (error) {
      // The real reason is in the reply, not in the thrown message.
      try {
        problem = (await (error as any)?.context?.json?.())?.error ?? null;
      } catch {
        /* no readable reply */
      }
      problem = problem || error.message || "The refund could not be made.";
    } else if (!data?.success) {
      problem = data?.error || "The refund could not be made.";
    }
    if (problem) return { refundedCents, stopped: `${part.category}: ${problem}`, reconcile };

    refundedCents += Math.round(Number(data?.recordedAmount ?? part.cents / 100) * 100);
    if (data?.requiresReconciliation) reconcile = data?.warning || "The refund was sent but could not be saved here. Do not send it again.";
    if (data?.unrecordedRemainder > 0) {
      return { refundedCents, stopped: data?.shortfallWarning || `${part.category}: only part of it could be returned.`, reconcile };
    }
  }
  return { refundedCents, stopped: null, reconcile };
}
