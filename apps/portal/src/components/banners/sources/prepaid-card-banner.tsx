"use client";

/**
 * The card on file is prepaid (Neema, 7 Dec 2026).
 *
 * Prepaid cards often fail on the monthly charge. The signup records the
 * card's type (`tenant_subscriptions.card_funding`) but says nothing during
 * signup, where a warning read as negative. Here, on the dashboard and the
 * billing page, two bars (rules and words: lib/prepaid-card.ts):
 *
 *   1. "Your card on file is prepaid. These often fail on monthly payments."
 *      [Change card]. One line. Closing it hides it for a week.
 *   2. In the trial's last 3 days, instead: "Your trial ends on December 17
 *      (2 days left). Your prepaid card may fail on the first payment."
 *      [Change card]. Its own id, so it shows even if bar 1 was closed; closing
 *      it hides it until the next day.
 *
 * Change card opens the Stripe billing portal, the same way Billing changes a
 * card. Both go once the card changes (card_last4 no longer matches
 * card_funding_last4). The same news also goes by email when the card is
 * saved (_shared/prepaid-card-email.ts).
 */

import { useCallback, useMemo, useRef } from "react";
import { usePathname } from "next/navigation";
import { CreditCard } from "lucide-react";

import { useTenantSubscription } from "@/hooks/use-tenant-subscription";
import {
  isPrepaidCardOnFile,
  onPrepaidBannerPage,
  prepaidTrialEnding,
  PREPAID_BANNER_TEXT,
  type PrepaidCardSub,
} from "@/lib/prepaid-card";
import { fingerprint, type AppBanner } from "../banner-types";

export function usePrepaidCardBanner(): AppBanner[] {
  const { subscription, createPortalSession } = useTenantSubscription();
  const pathname = usePathname();

  // The mutation object changes identity on every state change; the banner
  // only needs to call it.
  const portalRef = useRef(createPortalSession);
  portalRef.current = createPortalSession;
  const changeCard = useCallback(async () => {
    const result = await portalRef.current.mutateAsync({
      returnUrl: `${window.location.origin}/subscription?status=payment-updated`,
    });
    if (result?.url) window.location.href = result.url;
  }, []);

  const sub = subscription as PrepaidCardSub | null | undefined;
  const busy = createPortalSession.isPending;
  // Day-bucketed, so the trial-ending bar re-shows once a day, not per render.
  const today = new Date().toISOString().slice(0, 10);

  return useMemo(() => {
    if (!isPrepaidCardOnFile(sub) || !onPrepaidBannerPage(pathname)) return [];
    const action = { label: "Change card", onClick: () => void changeCard(), busy };
    const ending = prepaidTrialEnding(sub, Date.now());
    if (ending) {
      return [
        {
          id: "prepaid-card-trial-ending",
          severity: "warning",
          scope: "app",
          icon: CreditCard,
          title: <span className="font-medium">{ending.title}</span>,
          description: ending.line,
          plainTitle: `${ending.title} ${ending.line}`,
          action,
          // A new day is a new occurrence: closed today, back tomorrow.
          dismissal: { fingerprint: fingerprint("prepaid-ending", sub?.card_last4, ending.endDay, today) },
          requiresTab: "settings.subscription",
        },
      ];
    }
    return [
      {
        id: "prepaid-card",
        severity: "warning",
        scope: "app",
        icon: CreditCard,
        title: <span className="font-medium">{PREPAID_BANNER_TEXT.title}</span>,
        description: PREPAID_BANNER_TEXT.line,
        plainTitle: `${PREPAID_BANNER_TEXT.title} ${PREPAID_BANNER_TEXT.line}`,
        action,
        // A new card that is prepaid too is a new occurrence and shows again.
        dismissal: { fingerprint: fingerprint("prepaid", sub?.card_last4) },
        requiresTab: "settings.subscription",
      },
    ];
  }, [sub?.status, sub?.card_last4, sub?.card_funding, sub?.card_funding_last4, sub?.trial_end, pathname, busy, changeCard, today]);
}
