"use client";

/**
 * "Set up payments to add a rental" (Hamza, 29 Dec 2026).
 *
 * Shown to a company on the new portal that presses New Rental before it can take
 * money. It used to say "Connect Stripe to create rentals", but a company may use
 * Square instead, so both are offered here and each opens its own setup on the
 * Integrations page. Stripe is the recommended one: Square is a one-time choice and
 * cannot hold a deposit or charge a saved card.
 *
 * Raised from the New Rental buttons and by New Rental itself, so every way in meets
 * it: the phone's + button, search, Finances, a typed address.
 *
 * This is presentation only, not an authorisation control: the server refuses to
 * take a payment without a connected account.
 */

import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight } from "lucide-react";

import { isSquareCountrySupported } from "@/app/(dashboard)/integrations/_panels/square-data";
import { PaymentSourceIcon } from "@/components/finances-v2/payment-source-icon";
import { Button } from "@/components/ui-v2/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui-v2/dialog";
import { useTenant } from "@/contexts/TenantContext";
import { supabaseUntyped } from "@/integrations/supabase/client";
import { paymentChoices, type PaymentCompany, type PaymentSetupFacts } from "@/lib/payment-setup";
import { mayWaveRentalGate } from "@/lib/stripe-connect-status";
import { useAuth } from "@/stores/auth-store";

interface ConnectStripeRequiredDialogProps {
  open: boolean;
  /** Leave out on New Rental itself, where there is no page behind the window: closing it goes to Rentals. */
  onOpenChange?: (open: boolean) => void;
  /** New Rental itself, our own test company only: carry on to the form without payments. */
  onDismiss?: () => void;
}

const COMPANY: Record<PaymentCompany, { name: string; text: string; href: string }> = {
  stripe: {
    name: "Stripe",
    text: "Cards, deposit holds and saved cards.",
    href: "/integrations?open=Stripe%20Connect",
  },
  square: {
    name: "Square",
    text: "If you already use Square. No deposit holds or saved cards.",
    href: "/integrations?open=Square",
  },
};

export function ConnectStripeRequiredDialog({ open, onOpenChange, onDismiss }: ConnectStripeRequiredDialogProps) {
  const router = useRouter();
  const { tenant, tenantSlug } = useTenant();
  const { appUser } = useAuth();
  // Only these may connect a payment company (the Stripe and Square windows refuse the rest).
  const mayConnect = !!appUser?.is_super_admin || appUser?.role === "head_admin" || appUser?.role === "admin";

  const { data: facts } = useQuery({
    queryKey: ["payment-setup-facts", tenant?.id],
    queryFn: async () => {
      const { data, error } = await supabaseUntyped
        .from("tenants")
        .select("payment_provider, payment_provider_locked_at, country")
        .eq("id", tenant!.id)
        .maybeSingle();
      if (error) throw error;
      return data as PaymentSetupFacts | null;
    },
    enabled: open && !!tenant?.id,
    staleTime: 15_000,
  });
  const choices = paymentChoices(facts, isSquareCountrySupported);
  const squareChosen = facts?.payment_provider === "square";

  const close = () => (onOpenChange ? onOpenChange(false) : router.push("/rentals"));

  return (
    <Dialog open={open} onOpenChange={(next) => !next && close()}>
      <DialogContent className="gap-0 sm:max-w-[30rem] sm:p-8" data-testid="payments-required">
        <DialogTitle className="pr-10 text-xl font-medium leading-snug text-foreground">
          Set up payments to add a rental
        </DialogTitle>
        <DialogDescription className="mt-2 text-sm leading-relaxed text-muted-foreground">
          {!mayConnect
            ? "Payments are not set up yet. Ask the account owner or an admin to do it, then you can add rentals."
            : squareChosen
              ? "You chose Square, but your Square account is not connected yet. Connect it and you can add rentals."
              : "Choose how your customers will pay you. The money goes straight to your own account."}
        </DialogDescription>

        {mayConnect ? (
          <div className="mt-6 grid gap-3">
            {choices.map((id) => {
              const company = COMPANY[id];
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => router.push(company.href)}
                  className="group flex w-full items-center gap-4 rounded-2xl bg-card px-4 py-4 text-left ring-1 ring-foreground/10 transition-shadow hover:ring-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
                >
                  <PaymentSourceIcon provider={id} className="size-10 rounded-xl text-base" />
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="text-[15px] font-medium text-foreground">Connect {company.name}</span>
                      {id === "stripe" ? (
                        <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">Recommended</span>
                      ) : null}
                    </span>
                    <span className="mt-0.5 block text-[13px] leading-snug text-muted-foreground">{company.text}</span>
                  </span>
                  <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                </button>
              );
            })}
          </div>
        ) : null}

        <div className="mt-6 flex items-center justify-end gap-3 max-sm:flex-col-reverse max-sm:items-stretch">
          {onDismiss && mayWaveRentalGate(tenantSlug) ? (
            <Button variant="ghost" className="h-10 rounded-full px-5 sm:mr-auto" onClick={onDismiss}>
              Skip (testing)
            </Button>
          ) : null}
          <Button variant="outline" className="h-10 rounded-full px-5" onClick={close}>
            {mayConnect ? "Not now" : "Got it"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default ConnectStripeRequiredDialog;
