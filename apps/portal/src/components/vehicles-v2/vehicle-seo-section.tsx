"use client";

/**
 * feat-013 · A car's search fields (Bryan's document, item 2), in Listing.
 *
 * Meta title, meta description and meta keywords for this car's own page on the booking site. Left
 * empty, the site uses the automatic ones (lib/seo-text.ts, byte-identical to the booking site's), so
 * every operator gets good basics without doing anything. "Fill in automatically" writes them into
 * the fields to edit.
 */

import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Sparkles } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { useTenant } from "@/contexts/TenantContext";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui-v2/button";
import { vehicleSeoDefaults } from "@/lib/seo-text";
import { Field, Section, inputCls } from "./kit";

function symbolFor(code: string): string {
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency: code }).formatToParts(0).find((p) => p.type === "currency")?.value ?? "$";
  } catch {
    return "$";
  }
}

/** The city on the booking site's contact details (Website → Site settings → Contact), "Tampa, FL". */
export function useSiteCity(tenantId: string | null | undefined) {
  return useQuery({
    queryKey: ["v2-site-city", tenantId],
    enabled: !!tenantId,
    queryFn: async (): Promise<string | null> => {
      const { data } = await (supabase as any)
        .from("cms_pages")
        .select("cms_page_sections(section_key, content)")
        .eq("tenant_id", tenantId)
        .eq("slug", "site-settings")
        .eq("status", "published")
        .maybeSingle();
      const contact = ((data?.cms_page_sections ?? []) as { section_key: string; content: any }[]).find((s) => s.section_key === "contact")?.content ?? {};
      return [contact.city, contact.state].map((s: unknown) => (typeof s === "string" ? s.trim() : "")).filter(Boolean).join(", ") || null;
    },
  });
}

export function VehicleSeoSection({ vehicleId, make, model, year, daily, canEdit }: {
  vehicleId: string;
  make: string | null;
  model: string | null;
  year: number | string | null;
  daily: number;
  canEdit: boolean;
}) {
  const { tenant } = useTenant();
  const { toast } = useToast();
  const qc = useQueryClient();
  const city = useSiteCity(tenant?.id).data ?? null;
  const saved = useQuery({
    queryKey: ["v2-vehicle-seo", vehicleId],
    queryFn: async () => {
      const { data, error } = await (supabase as any).from("vehicles").select("seo_title, seo_description, seo_keywords").eq("id", vehicleId).single();
      if (error) throw error;
      return data as { seo_title: string | null; seo_description: string | null; seo_keywords: string | null };
    },
  });
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [keywords, setKeywords] = useState("");
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (!saved.data) return;
    setTitle(saved.data.seo_title ?? "");
    setDescription(saved.data.seo_description ?? "");
    setKeywords(saved.data.seo_keywords ?? "");
  }, [saved.data]);

  const auto = useMemo(
    () => vehicleSeoDefaults({ make, model, year, city, daily, currencySymbol: symbolFor(tenant?.currency_code || "USD"), company: tenant?.company_name ?? null }),
    [make, model, year, city, daily, tenant?.currency_code, tenant?.company_name],
  );
  const dirty = !!saved.data && (title !== (saved.data.seo_title ?? "") || description !== (saved.data.seo_description ?? "") || keywords !== (saved.data.seo_keywords ?? ""));

  const save = async () => {
    setSaving(true);
    const nul = (s: string) => (s.trim() ? s.trim() : null);
    const { error } = await (supabase as any).from("vehicles").update({ seo_title: nul(title), seo_description: nul(description), seo_keywords: nul(keywords) }).eq("id", vehicleId);
    setSaving(false);
    if (error) {
      toast({ title: "Couldn't save the search fields", description: error.message, variant: "destructive" });
      return;
    }
    await qc.invalidateQueries({ queryKey: ["v2-vehicle-seo", vehicleId] });
    toast({ title: "Search fields saved" });
  };

  return (
    <Section
      title="Search (Google)"
      hint="What Google shows for this car's page. Leave a field empty to use the automatic text, built from the car's details."
      action={canEdit ? (
        <Button type="button" variant="ghost" size="sm" className="gap-1.5" onClick={() => { setTitle(auto.title); setDescription(auto.description); setKeywords(auto.keywords); }}>
          <Sparkles className="size-3.5" /> Fill in automatically
        </Button>
      ) : undefined}
    >
      <div className="grid gap-4">
        <Field label="Meta title" hint={`${title.length || auto.title.length} characters · about 60 show on Google`}>
          <input className={inputCls} disabled={!canEdit} value={title} placeholder={auto.title} onChange={(e) => setTitle(e.target.value)} maxLength={120} />
        </Field>
        <Field label="Meta description" hint={`${description.length || auto.description.length} characters · about 155 show on Google`}>
          <textarea className={`${inputCls} h-20 py-2`} disabled={!canEdit} value={description} placeholder={auto.description} onChange={(e) => setDescription(e.target.value)} maxLength={300} />
        </Field>
        <Field label="Meta keywords" hint="Comma separated.">
          <input className={inputCls} disabled={!canEdit} value={keywords} placeholder={auto.keywords} onChange={(e) => setKeywords(e.target.value)} maxLength={300} />
        </Field>
        <div className="rounded-2xl bg-muted/40 p-4 text-sm">
          <p className="text-xs text-muted-foreground">Preview</p>
          <p className="mt-1 truncate font-medium text-[#1a0dab] dark:text-[#8ab4f8]">{title.trim() || auto.title}</p>
          <p className="line-clamp-2 text-muted-foreground">{description.trim() || auto.description}</p>
        </div>
        {canEdit && (
          <div className="flex justify-end">
            <Button type="button" disabled={!dirty || saving} onClick={() => void save()}>{saving ? "Saving…" : "Save search fields"}</Button>
          </div>
        )}
      </div>
    </Section>
  );
}
