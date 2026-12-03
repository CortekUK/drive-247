"use client";

/**
 * feat-014 · Google review requests (Bryan's document, item 12), in Website → Settings.
 *
 * The company pastes its Google Business Profile review link. From then on, each renter whose rental
 * is returned gets one "How was your trip?" email (and a text when texts are set up) with that link.
 * Nothing is pre-written: the renter writes their own review on Google.
 */

import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import { useTenant } from "@/contexts/TenantContext";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui-v2/button";
import { Switch } from "@/components/ui-v2/switch";
import { isGoogleReviewUrl } from "@/lib/google-review-url";

const input = "h-9 w-full rounded-xl border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/30 disabled:opacity-60";


export function ReviewRequestsSection({ readOnly }: { readOnly: boolean }) {
  const { tenant } = useTenant();
  const { toast } = useToast();
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["v2-review-requests", tenant?.id],
    enabled: !!tenant?.id,
    queryFn: async () => {
      const db = supabase as any;
      const [t, sent] = await Promise.all([
        db.from("tenants").select("google_review_url, review_requests_enabled").eq("id", tenant!.id).single(),
        db.from("rental_review_requests").select("rental_id", { count: "exact", head: true }).eq("tenant_id", tenant!.id).or("email_sent.eq.true,sms_sent.eq.true"),
      ]);
      return { url: (t.data?.google_review_url as string | null) ?? "", enabled: t.data?.review_requests_enabled !== false, sent: sent.count ?? 0 };
    },
  });
  const [url, setUrl] = useState("");
  const [enabled, setEnabled] = useState(true);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (q.data) {
      setUrl(q.data.url);
      setEnabled(q.data.enabled);
    }
  }, [q.data]);

  const bad = url.trim() !== "" && !isGoogleReviewUrl(url);
  const save = async (next: { url?: string; enabled?: boolean }) => {
    setBusy(true);
    const { data, error } = await (supabase as any).from("tenants")
      .update({ google_review_url: (next.url ?? url).trim() || null, review_requests_enabled: next.enabled ?? enabled })
      .eq("id", tenant!.id).select("id");
    setBusy(false);
    if (error || !data?.length) {
      toast({ title: "Couldn't save", description: error?.message ?? "You may not have permission to change this.", variant: "destructive" });
      return;
    }
    await qc.invalidateQueries({ queryKey: ["v2-review-requests", tenant?.id] });
    toast({ title: "Saved" });
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row">
        <input className={input} disabled={readOnly} value={url} placeholder="https://g.page/r/your-business/review" onChange={(e) => setUrl(e.target.value)} />
        {!readOnly && <Button disabled={busy || bad || url === (q.data?.url ?? "")} onClick={() => void save({ url })}>Save link</Button>}
      </div>
      {bad ? (
        <p className="text-xs text-destructive">That doesn't look like a Google review link. In your Google Business Profile, choose "Ask for reviews" and copy the link.</p>
      ) : (
        <p className="text-xs text-muted-foreground">In your Google Business Profile, choose "Ask for reviews" and copy the link here.</p>
      )}
      <label className="flex items-center gap-2 text-sm">
        <Switch checked={enabled && !!q.data?.url} disabled={readOnly || !q.data?.url || busy} onCheckedChange={(on) => { setEnabled(on); void save({ enabled: on }); }} />
        Ask each renter for a review after their rental is returned
      </label>
      {q.data?.url && <p className="text-xs text-muted-foreground">{q.data.sent} request{q.data.sent === 1 ? "" : "s"} sent so far.</p>}
    </div>
  );
}
