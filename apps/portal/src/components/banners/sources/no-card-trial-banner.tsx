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
import { useQuery } from "@tanstack/react-query";
import { supabaseUntyped } from "@/integrations/supabase/client";
import { useTenant } from "@/contexts/TenantContext";
import { CreditCard } from "lucide-react";

import { useTenantSubscription } from "@/hooks/use-tenant-subscription";
import { needsCard, noCardBanner, noCardPhoneLine, openAddCard } from "@/lib/card-skip";
import type { AppBanner } from "../banner-types";

export function useNoCardTrialBanner(): AppBanner[] {
  const { subscription } = useTenantSubscription();
  const { tenant } = useTenant();

  // The discount saved at signup (the New Year offer while it runs), shown with
  // the card ask so they know it is waiting (Neema, 20 Dec, item 6).
  const { data: saved } = useQuery({
    queryKey: ["signup-discount", tenant?.id],
    enabled: !!tenant?.id,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data } = await supabaseUntyped
        .from("promo_code_redemptions")
        .select("discount_snapshot, discount_ends_at")
        .eq("tenant_id", tenant!.id)
        .order("redeemed_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      return data as { discount_snapshot: { discount_type?: string; discount_value?: number; duration_months?: number } | null; discount_ends_at: string | null } | null;
    },
  });
  const offer = useMemo(() => {
    const d = saved?.discount_snapshot;
    if (!d || d.discount_type !== "percent" || !d.discount_value) return null;
    if (saved?.discount_ends_at && Date.parse(saved.discount_ends_at) < Date.now()) return null;
    const months = d.duration_months ? ` for your first ${d.duration_months} months` : "";
    return { percent: d.discount_value, text: `Your ${d.discount_value}% off${months} is saved.` };
  }, [saved]);

  return useMemo(() => {
    const now = Date.now();
    if (!needsCard(subscription, now)) return [];
    const end = Date.parse(subscription!.trial_end!);
    const { text: base, closing } = noCardBanner(end, now);
    const text = offer ? `${base} ${offer.text}` : base;
    return [
      {
        id: "no-card-trial",
        severity: closing ? "warning" : "info",
        scope: "app",
        icon: CreditCard,
        title: <span className="font-medium">{text}</span>,
        plainTitle: text,
        phoneLine: noCardPhoneLine(end, now, offer?.percent),
        action: { label: "Add card", onClick: () => void openAddCard("banner") },
        // No `dismissal`: it cannot be dismissed (Neema's spec).
      },
    ];
  }, [subscription?.status, subscription?.card_last4, subscription?.trial_end, offer]);
}
