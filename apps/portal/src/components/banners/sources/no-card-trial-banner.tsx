"use client";

/**
 * feat-021 · "Skip for now": the no-card banner on every portal page.
 *
 * Someone who skipped the card at signup sees, until a card is added:
 * "Your free trial ends on [date] ([n] days left). Add a card to keep your
 * account and booking site." with "Add card". It cannot be dismissed. In the
 * last 3 days it is amber and says when the account closes.
 *
 * On a phone it is one short line: "Trial ends Jan 5 · 20% off saved · Add card"
 * (Ghulam, 22 Dec).
 *
 * "Add card" opens the card form in place (components/card-skip/add-card-host).
 * The usual trial countdown (trial-countdown-banner) stands down while this
 * shows, because it talks about charging a card there is not.
 */

import { useMemo } from "react";
import { CreditCard } from "lucide-react";

import { useSignupDiscount } from "@/hooks/use-signup-discount";
import { useTenantSubscription } from "@/hooks/use-tenant-subscription";
import { needsCard, noCardBanner, noCardPhoneLine, openAddCard } from "@/lib/card-skip";
import type { AppBanner } from "../banner-types";

export function useNoCardTrialBanner(): AppBanner[] {
  const { subscription } = useTenantSubscription();

  // The discount saved at signup (the running offer's), shown with the card ask
  // so they know it is waiting (Neema, 20 Dec, item 6). The "Add card" window
  // reads the same one (hooks/use-signup-discount).
  const saved = useSignupDiscount();
  const offer = useMemo(() => (saved ? { percent: saved.percent, months: saved.months } : null), [saved]);

  return useMemo(() => {
    const now = Date.now();
    if (!needsCard(subscription, now)) return [];
    const end = Date.parse(subscription!.trial_end!);
    const { text: base, closing } = noCardBanner(end, now);
    // feat-048 (option B): fold the offer into the card ask, not "your 20% is
    // saved" — "… booking site and get 20% off your first 3 months."
    const text = offer
      ? `${base.replace(/\.$/, "")} and get ${offer.percent}% off${offer.months ? ` your first ${offer.months} months` : ""}.`
      : base;
    return [
      {
        id: "no-card-trial",
        severity: closing ? "warning" : "info",
        scope: "app",
        icon: CreditCard,
        title: <span className="font-medium">{text}</span>,
        plainTitle: text,
        phoneLine: offer ? `${noCardPhoneLine(end, now)} · ${offer.percent}% off with a card` : noCardPhoneLine(end, now),
        action: { label: "Add card", onClick: () => void openAddCard("banner") },
        // No `dismissal`: it cannot be dismissed (Neema's spec).
      },
    ];
  }, [subscription?.status, subscription?.card_last4, subscription?.trial_end, offer]);
}
