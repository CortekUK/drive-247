"use client";

/**
 * feat-021 · "Skip for now": the no-card banner on every portal page.
 *
 * Someone who skipped the card at signup sees, until a card is added:
 * "Your free trial ends on [date] ([n] days left). Add a card to keep your
 * account and booking site." with "Add card". It cannot be dismissed. In the
 * last 3 days it is amber and says when the account closes.
 *
 * "Add card" opens the card form in place (components/card-skip/add-card-host).
 * The usual trial countdown (trial-countdown-banner) stands down while this
 * shows, because it talks about charging a card there is not.
 */

import { useMemo } from "react";
import { CreditCard } from "lucide-react";

import { useTenantSubscription } from "@/hooks/use-tenant-subscription";
import { needsCard, noCardBanner, openAddCard } from "@/lib/card-skip";
import type { AppBanner } from "../banner-types";

export function useNoCardTrialBanner(): AppBanner[] {
  const { subscription } = useTenantSubscription();

  return useMemo(() => {
    const now = Date.now();
    if (!needsCard(subscription, now)) return [];
    const end = Date.parse(subscription!.trial_end!);
    const { text, closing } = noCardBanner(end, now);
    return [
      {
        id: "no-card-trial",
        severity: closing ? "warning" : "info",
        scope: "app",
        icon: CreditCard,
        title: <span className="font-medium">{text}</span>,
        plainTitle: text,
        action: { label: "Add card", onClick: () => void openAddCard("banner") },
        // No `dismissal`: it cannot be dismissed (Neema's spec).
      },
    ];
  }, [subscription?.status, subscription?.card_last4, subscription?.trial_end]);
}
