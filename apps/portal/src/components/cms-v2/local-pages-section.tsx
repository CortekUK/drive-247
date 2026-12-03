"use client";

/**
 * feat-013 · Local pages (Bryan's document, item 2), in Website → Settings.
 *
 * One page per city, zip code or airport the company serves, at /car-rental/<slug> on the booking
 * site, linked from the footer and listed in the sitemap. "Draft from my details" writes a first
 * version from the company's own cars, prices, pickup places, delivery and age rule, so no two
 * operators' pages read the same; a page that is 70% or more the same as another of this company's
 * pages is flagged, because Google penalises pages that only swap the place name.
 */

import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, Plus, Sparkles, Trash2 } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { useTenant } from "@/contexts/TenantContext";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui-v2/button";
import { Switch } from "@/components/ui-v2/switch";
import { cn } from "@/lib/utils";
import { localPageDraft, slugify, textSimilarity, TOO_SIMILAR, type LocalKind } from "@/lib/seo-text";

interface LocalPage {
  id: string;
  kind: LocalKind;
  name: string;
  slug: string;
  meta_title: string | null;
  meta_description: string | null;
  meta_keywords: string | null;
  body: string;
  published: boolean;
}

const KIND_LABEL: Record<LocalKind, string> = { city: "City", zip: "Zip code", airport: "Airport" };
const input = "h-9 w-full rounded-xl border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/30 disabled:opacity-60";

function symbolFor(code: string): string {
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency: code }).formatToParts(0).find((p) => p.type === "currency")?.value ?? "$";
  } catch {
    return "$";
  }
}

export function LocalPagesSection({ readOnly, siteUrl }: { readOnly: boolean; siteUrl: string | null }) {
  const { tenant } = useTenant();
  const { toast } = useToast();
  const qc = useQueryClient();
  const key = ["v2-local-pages", tenant?.id];
  const pages = useQuery({
    queryKey: key,
    enabled: !!tenant?.id,
    queryFn: async (): Promise<LocalPage[]> => {
      const { data, error } = await (supabase as any).from("tenant_local_pages")
        .select("id, kind, name, slug, meta_title, meta_description, meta_keywords, body, published")
        .eq("tenant_id", tenant!.id).order("sort_order").order("name");
      if (error) throw error;
      return data ?? [];
    },
  });
  const [editing, setEditing] = useState<Partial<LocalPage> | null>(null);
  const [busy, setBusy] = useState(false);

  const similarTo = useMemo(() => {
    if (!editing?.body) return null;
    const others = (pages.data ?? []).filter((p) => p.id !== editing.id && p.body);
    let worst: { name: string; score: number } | null = null;
    for (const p of others) {
      const score = textSimilarity(editing.body, p.body);
      if (!worst || score > worst.score) worst = { name: p.name, score };
    }
    return worst && worst.score >= TOO_SIMILAR ? worst : null;
  }, [editing?.body, editing?.id, pages.data]);

  const draft = async () => {
    if (!tenant?.id || !editing?.name?.trim()) {
      toast({ title: "Type the place name first", variant: "destructive" });
      return;
    }
    const db = supabase as any;
    const [cars, locs, t] = await Promise.all([
      db.from("vehicles").select("make, model, year, daily_rent").eq("tenant_id", tenant.id).eq("show_on_website", true).eq("is_disposed", false).limit(20),
      db.from("pickup_locations").select("name, address").eq("tenant_id", tenant.id).eq("is_active", true).eq("is_pickup_enabled", true).order("sort_order").limit(4),
      db.from("tenants").select("delivery_enabled, minimum_rental_age, company_name, currency_code").eq("id", tenant.id).single(),
    ]);
    const d = localPageDraft({
      kind: (editing.kind ?? "city") as LocalKind,
      name: editing.name,
      company: t.data?.company_name ?? tenant.company_name ?? "",
      cars: (cars.data ?? []).map((c: any) => ({ name: [c.year, c.make, c.model].filter(Boolean).join(" "), daily: Number(c.daily_rent) || null })),
      currencySymbol: symbolFor(t.data?.currency_code || "USD"),
      pickupLocations: (locs.data ?? []).map((l: any) => [l.name, l.address].filter(Boolean).join(", ")),
      delivery: !!t.data?.delivery_enabled,
      minimumAge: t.data?.minimum_rental_age ?? null,
    });
    setEditing({ ...editing, meta_title: d.title, meta_description: d.description, meta_keywords: d.keywords, body: d.body });
  };

  const save = async () => {
    if (!tenant?.id || !editing?.name?.trim()) return;
    setBusy(true);
    const row = {
      tenant_id: tenant.id,
      kind: editing.kind ?? "city",
      name: editing.name.trim(),
      slug: editing.slug?.trim() || slugify(editing.name),
      meta_title: editing.meta_title?.trim() || null,
      meta_description: editing.meta_description?.trim() || null,
      meta_keywords: editing.meta_keywords?.trim() || null,
      body: editing.body ?? "",
      published: editing.published ?? false,
    };
    const q = editing.id
      ? (supabase as any).from("tenant_local_pages").update(row).eq("id", editing.id)
      : (supabase as any).from("tenant_local_pages").insert(row);
    const { error } = await q;
    setBusy(false);
    if (error) {
      toast({ title: "Couldn't save the page", description: error.code === "23505" ? "Another page already uses that address." : error.message, variant: "destructive" });
      return;
    }
    setEditing(null);
    await qc.invalidateQueries({ queryKey: key });
    toast({ title: row.published ? "Page saved and live" : "Page saved as a draft" });
  };

  const remove = async (p: LocalPage) => {
    if (!window.confirm(`Delete the ${p.name} page?`)) return;
    const { error } = await (supabase as any).from("tenant_local_pages").delete().eq("id", p.id);
    if (error) toast({ title: "Couldn't delete it", description: error.message, variant: "destructive" });
    await qc.invalidateQueries({ queryKey: key });
  };

  const togglePublished = async (p: LocalPage, on: boolean) => {
    const { error } = await (supabase as any).from("tenant_local_pages").update({ published: on }).eq("id", p.id);
    if (error) toast({ title: "Couldn't change it", description: error.message, variant: "destructive" });
    await qc.invalidateQueries({ queryKey: key });
  };

  return (
    <div className="space-y-3">
      {(pages.data ?? []).length === 0 && !editing && (
        <p className="text-[13px] text-muted-foreground">No local pages yet. Add one for each city, zip code or airport you serve.</p>
      )}
      {(pages.data ?? []).map((p) => (
        <div key={p.id} className="flex items-center gap-3 rounded-2xl border border-foreground/[0.07] px-4 py-3">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{p.meta_title || `Car rental in ${p.name}`}</p>
            <p className="truncate text-xs text-muted-foreground">{KIND_LABEL[p.kind]} · /car-rental/{p.slug}</p>
          </div>
          {siteUrl && p.published && (
            <a href={`${siteUrl}/car-rental/${p.slug}`} target="_blank" rel="noreferrer" className="text-muted-foreground hover:text-foreground" aria-label="Open the page"><ExternalLink className="size-4" /></a>
          )}
          <Switch checked={p.published} disabled={readOnly} onCheckedChange={(on) => void togglePublished(p, on)} aria-label="Live on the website" />
          {!readOnly && <Button variant="ghost" size="sm" onClick={() => setEditing(p)}>Edit</Button>}
          {!readOnly && <Button variant="ghost" size="sm" aria-label="Delete" onClick={() => void remove(p)}><Trash2 className="size-4" /></Button>}
        </div>
      ))}

      {editing ? (
        <div className="space-y-3 rounded-2xl border border-foreground/[0.07] p-4">
          <div className="grid gap-3 sm:grid-cols-[140px_1fr]">
            <select className={input} value={editing.kind ?? "city"} onChange={(e) => setEditing({ ...editing, kind: e.target.value as LocalKind })}>
              {(Object.keys(KIND_LABEL) as LocalKind[]).map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
            </select>
            <input className={input} placeholder="Tampa, 33602 or Tampa International Airport" value={editing.name ?? ""} onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => void draft()}><Sparkles className="size-3.5" /> Draft from my details</Button>
            <span className="text-xs text-muted-foreground">Address: /car-rental/{editing.slug || slugify(editing.name ?? "") || "…"}</span>
          </div>
          <input className={input} placeholder="Meta title" value={editing.meta_title ?? ""} onChange={(e) => setEditing({ ...editing, meta_title: e.target.value })} maxLength={120} />
          <textarea className={cn(input, "h-16 py-2")} placeholder="Meta description" value={editing.meta_description ?? ""} onChange={(e) => setEditing({ ...editing, meta_description: e.target.value })} maxLength={300} />
          <input className={input} placeholder="Meta keywords, comma separated" value={editing.meta_keywords ?? ""} onChange={(e) => setEditing({ ...editing, meta_keywords: e.target.value })} maxLength={300} />
          <textarea className={cn(input, "h-40 py-2")} placeholder="What renters read on the page. Write about this place: where you meet, how long delivery takes, what people rent here." value={editing.body ?? ""} onChange={(e) => setEditing({ ...editing, body: e.target.value })} />
          {similarTo && (
            <p role="alert" className="rounded-xl bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-400">
              This page is {Math.round(similarTo.score * 100)}% the same as your {similarTo.name} page. Google ranks pages lower when only the place name changes: add something true about this place.
            </p>
          )}
          <label className="flex items-center gap-2 text-sm"><Switch checked={!!editing.published} onCheckedChange={(on) => setEditing({ ...editing, published: on })} /> Live on the website</label>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setEditing(null)}>Cancel</Button>
            <Button disabled={busy || !editing.name?.trim()} onClick={() => void save()}>{busy ? "Saving…" : "Save page"}</Button>
          </div>
        </div>
      ) : (
        !readOnly && <Button variant="outline" size="sm" className="gap-1.5" onClick={() => setEditing({ kind: "city", published: false, body: "" })}><Plus className="size-4" /> Add a local page</Button>
      )}
    </div>
  );
}
