"use client";

/**
 * The card on file is prepaid (Neema, 7 Dec 2026).
 *
 * Prepaid cards often fail on the monthly charge (both failed first payments
 * this month were prepaid). The signup records the card's type
 * (`tenant_subscriptions.card_funding`), but says nothing during signup, where
 * a warning read as negative. Here, on the dashboard and the billing page:
 *
 *   "Your card on file is prepaid. Prepaid cards often fail on monthly
 *    payments, so switch to a debit or credit card to keep your account
 *    running." [Change card]
 *
 * Change card opens the Stripe billing portal, the same way Billing changes a
 * card. The bar goes once the card changes (card_last4 no longer matches
 * card_funding_last4) and can be dismissed for a week.
 */

import { useCallback, useMemo, useRef } from "react";
import { usePathname } from "next/navigation";
import { CreditCard } from "lucide-react";

import { useTenantSubscription } from "@/hooks/use-tenant-subscription";
import { isPrepaidCardOnFile, onPrepaidBannerPage, PREPAID_BANNER_TEXT } from "@/lib/prepaid-card";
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

  const sub = subscription as Parameters<typeof isPrepaidCardOnFile>[0];
  const busy = createPortalSession.isPending;

  return useMemo(() => {
    if (!isPrepaidCardOnFile(sub) || !onPrepaidBannerPage(pathname)) return [];
    return [
      {
        id: "prepaid-card",
        severity: "warning",
        scope: "app",
        icon: CreditCard,
        title: <span className="font-medium">{PREPAID_BANNER_TEXT.title}</span>,
        description: PREPAID_BANNER_TEXT.line,
        plainTitle: `${PREPAID_BANNER_TEXT.title} ${PREPAID_BANNER_TEXT.line}`,
        action: { label: "Change card", onClick: () => void changeCard(), busy },
        // A new card that is prepaid too is a new occurrence and shows again.
        dismissal: { fingerprint: fingerprint("prepaid", sub?.card_last4) },
        requiresTab: "settings.subscription",
      },
    ];
  }, [sub?.status, sub?.card_last4, sub?.card_funding, sub?.card_funding_last4, pathname, busy, changeCard]);
}
