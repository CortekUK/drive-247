"use client";

import type { StripeElementsOptionsMode } from "@stripe/stripe-js";
import { FunctionsHttpError } from "@supabase/supabase-js";

import type { BookingPaymentRequest } from "@nw/components/booking/payment-panel-logic";
import type { BookingPaymentIntentResponse } from "@nw/hooks/use-payment-intent";
import { supabase } from "@nw/integrations/supabase/client";

/** The calls the simple booking (feat-025) makes. Every answer is a value, never a throw. */

export type CallResult<T> = ({ ok: true } & T) | { ok: false; code: string; message: string; missing?: string[]; /** False when the server knows no money moved. */ charged?: boolean };

const GENERIC = "Something went wrong. Please try again.";

async function invoke<T>(name: string, body: Record<string, unknown>): Promise<CallResult<T>> {
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (!error && data && (data as { ok?: unknown }).ok !== false) return { ok: true, ...(data as T) };
  let detail: Record<string, unknown> = (data as Record<string, unknown> | null) ?? {};
  if (error instanceof FunctionsHttpError) {
    try {
      detail = (await error.context.clone().json()) as Record<string, unknown>;
    } catch {
      // Not JSON: the generic words below.
    }
  }
  const offline = typeof navigator !== "undefined" && navigator.onLine === false;
  return {
    ok: false,
    code: typeof detail.code === "string" ? detail.code : "failed",
    message: offline
      ? "You're offline. Check your connection and try again."
      : typeof detail.error === "string" && detail.error !== ""
        ? detail.error
        : GENERIC,
    ...(typeof detail.charged === "boolean" ? { charged: detail.charged } : {}),
    ...(Array.isArray(detail.missing) ? { missing: detail.missing as string[] } : {}),
  };
}

/** What the card step needs, by who takes this company's payments. */
export type CardSetup = StripeSetup | SquareSetup;

export interface SquareSetup {
  provider: "square";
  applicationId: string;
  locationId: string;
  mode: "test" | "live";
  currency: string;
}

export interface StripeSetup {
  provider: "stripe";
  publishableKey: string;
  connectAccountId: string | null;
  currency: string;
  /** The company offers Klarna next to the card (feat-026). */
  klarna?: boolean;
  /** Which methods the form shows and saves, ready for Stripe. The payment is made with the same rules. */
  methodRules?: string;
  elements?: Pick<StripeElementsOptionsMode, "setupFutureUsage" | "paymentMethodOptions" | "excludedPaymentMethodTypes">;
}

/** `split`: the booking is paid in parts (feat-033), so Klarna, which only pays in full, is left off the form. */
export const fetchCardSetup = (tenantSlug: string, split = false) =>
  invoke<CardSetup>("simple-booking", { action: "card-setup", tenant_slug: tenantSlug, ...(split ? { split: true } : {}) });

export const sendBookingCode = (token: string) =>
  invoke<{ email: string; tooSoon?: boolean }>("simple-booking", { action: "send-code", token });

export const sendSignInCode = (tenantSlug: string, email: string) =>
  invoke<{ email: string }>("simple-booking", { action: "send-code", tenant_slug: tenantSlug, email });

export const changeBookingEmail = (token: string, email: string) =>
  invoke<{ email: string; tooSoon?: boolean }>("simple-booking", { action: "change-email", token, email });

/** `card` is only there on a rental paid with Klarna, which leaves no card behind. */
export type BookingStepKey = "id" | "protection" | "agreement" | "card";
export type BookingStepState = "todo" | "checking" | "done" | "failed" | "locked";

export interface BookingSteps {
  steps: { key: BookingStepKey; state: BookingStepState }[];
  agreementId: string | null;
  documentsToken: string | null;
  sellsCover: boolean;
  /** Cover is paid for; the policy may still be on its way. */
  coverPaid: boolean;
  hasExtras: boolean;
  /** Unpaid extras, and whether they can still be taken off. */
  extras: { owed: number; removable: boolean };
  paid: boolean;
  approved: boolean;
  cancelled: boolean;
  cancelRequested: boolean;
  canCancel: boolean;
  company: string | null;
  companyPhone: string | null;
}

export const fetchBookingSteps = (tenantId: string, rentalId: string) =>
  invoke<BookingSteps>("simple-booking", { action: "status", tenant_id: tenantId, rental_id: rentalId });

/** The same steps, for the company's own staff. Only what their list shows. */
export const fetchStaffBookingSteps = (tenantId: string, rentalId: string) =>
  invoke<Pick<BookingSteps, "steps" | "coverPaid" | "paid" | "cancelled" | "canCancel">>("simple-booking", {
    action: "staff-status",
    tenant_id: tenantId,
    rental_id: rentalId,
  });

export const startIdCheck = (tenantId: string, rentalId: string) =>
  invoke<{ link: string }>("simple-booking", { action: "start-id", tenant_id: tenantId, rental_id: rentalId });

export type CoverKey = "cdw" | "rcli" | "sli" | "pai";
export type Coverage = Record<CoverKey, boolean>;

/** Bonzah's real price for every cover on this rental, before anything is bought. */
export const fetchCoverPrices = (tenantId: string, rentalId: string) =>
  invoke<{ breakdown: Record<CoverKey, number> }>("simple-booking", { action: "cover-prices", tenant_id: tenantId, rental_id: rentalId });

export const buyCover = (tenantId: string, rentalId: string, coverage: Coverage, details: Record<string, string>) =>
  invoke<{ url: string; amount: number }>("simple-booking", { action: "buy-cover", tenant_id: tenantId, rental_id: rentalId, coverage, details });

export const addExtras = (tenantId: string, rentalId: string, extras: { id: string; quantity: number }[]) =>
  invoke<{ amount: number }>("simple-booking", { action: "add-extras", tenant_id: tenantId, rental_id: rentalId, extras });

export const payExtras = (tenantId: string, rentalId: string) =>
  invoke<{ url: string }>("simple-booking", { action: "pay-extras", tenant_id: tenantId, rental_id: rentalId });

export const removeExtras = (tenantId: string, rentalId: string) =>
  invoke<{ removed: number }>("simple-booking", { action: "remove-extras", tenant_id: tenantId, rental_id: rentalId });

export const requestCancellation = (tenantId: string, rentalId: string, refund: boolean, reason: string) =>
  invoke<{ already: boolean }>("simple-booking", {
    action: "request-cancel",
    tenant_id: tenantId,
    rental_id: rentalId,
    refund,
    reason,
  });

/**
 * Booking requests at a company that takes cash for now (feat-030, spec 06). `send` is safe to
 * repeat: the company is told once. `over` means the car was let go.
 */
export type BookingRequestState = "unsent" | "waiting" | "accepted" | "over";
export const sendBookingRequest = (rentalId: string) =>
  invoke<{ state: BookingRequestState }>("booking-requests", { action: "send", rental_id: rentalId });
export const withdrawBookingRequest = (rentalId: string) =>
  invoke<{ state: BookingRequestState }>("booking-requests", { action: "withdraw", rental_id: rentalId });

/** The existing payment function: it works the amount out itself from the booking's charges. */
export const createPayment = (request: BookingPaymentRequest) =>
  invoke<BookingPaymentIntentResponse>("create-booking-payment-intent", request as unknown as Record<string, unknown>);

/**
 * The same function for a company on Square, which charges at once: `sourceId` is
 * the one-use token Square's form made of the card.
 */
export const paySquare = (request: BookingPaymentRequest, square: { sourceId: string }) =>
  invoke<{ rentalNumber: string | null; documentsToken: string | null; settling: boolean }>("create-booking-payment-intent", {
    ...(request as unknown as Record<string, unknown>),
    square,
  });

/** The next thing to do, in the one order the steps can be done in. */
export function nextStep(steps: BookingSteps["steps"]): BookingStepKey | null {
  return steps.find((step) => step.state === "todo" || step.state === "failed")?.key ?? null;
}
