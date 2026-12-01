"use client";

/**
 * The SEO panel behind the editor's "SEO" button.
 *
 * Two tabs:
 *
 *   This page   the page's own `seo` section: what Google shows, what a shared
 *               link shows, and whether Google may list the page at all. Saved
 *               as a DRAFT like every other edit in the editor, so the page's
 *               Publish releases it with the rest.
 *   Whole site  the tenant's own fields (site title, description, share picture,
 *               favicon). These are not page content and have no draft: they
 *               save straight away, as they do in Site settings.
 *
 * Every setting has a preview next to it, so the operator sees the Google
 * result, the shared-link card and the browser tab they are writing.
 */

import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Globe, ImageIcon, Loader2, Search, Share2 } from "lucide-react";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui-v2/button";
import { Switch } from "@/components/ui-v2/switch";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui-v2/sheet";
import { CmsImagePicker, type ImageTarget } from "@/components/cms-v2/cms-image-picker";
import { supabase } from "@/integrations/supabase/client";
import { useTenant } from "@/contexts/TenantContext";
import { useCmsDraftWrite } from "@/hooks/use-cms-draft-write";
import { useTenantBranding } from "@/hooks/use-tenant-branding";
import { useManagerPermissions } from "@/hooks/use-manager-permissions";
import { getSiteV2BaseUrl } from "@/lib/site-v2-url";

const sb = supabase as any;

/** Each website page's own title when its SEO title is blank (the booking site's route files). */
const LIVE_PAGE_TITLES: Record<string, string> = {
  about: "About",
  fleet: "Fleet and Pricing",
  reviews: "Reviews",
  promotions: "Promotions",
  contact: "Contact",
  blog: "Blog",
  privacy: "Privacy Policy",
  terms: "Terms & Conditions",
};
/** What the website says under its title when no description is set anywhere. */
const SITE_DEFAULT_DESCRIPTION = "Premium car rentals with exceptional service";

/** Google cuts titles near 60 characters and descriptions near 160. */
const TITLE_MAX = 60;
const DESCRIPTION_MAX = 160;

type PageSeo = {
  title: string;
  description: string;
  keywords: string;
  og_title: string;
  og_description: string;
  og_image: string;
  no_index: boolean;
};

const EMPTY: PageSeo = {
  title: "",
  description: "",
  keywords: "",
  og_title: "",
  og_description: "",
  og_image: "",
  no_index: false,
};

const inputCls =
  "flex h-9 w-full rounded-3xl border border-transparent bg-input/50 px-3.5 py-1 text-sm outline-none transition-[color,box-shadow,background-color] placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 disabled:opacity-60";
const areaCls =
  "flex w-full resize-none rounded-2xl border border-transparent bg-input/50 px-3.5 py-2 text-sm outline-none transition-[color,box-shadow,background-color] placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 disabled:opacity-60";

export function CmsSeoPanel({
  open,
  onOpenChange,
  slug,
  pageName,
  pagePath,
  readOnly,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The CMS page being edited. */
  slug: string;
  /** The page's own name, the title when none is written. */
  pageName: string;
  /** Where the page lives on the site, "/" for home. */
  pagePath: string;
  readOnly: boolean;
}) {
  const [tab, setTab] = useState<"page" | "site">("page");

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="w-full gap-0 overflow-y-auto p-0 sm:max-w-xl data-[side=right]:w-full data-[side=right]:sm:max-w-xl"
      >
        <SheetHeader className="border-b border-foreground/[0.07] px-6 pb-4 pt-6">
          <SheetTitle className="font-heading text-lg font-medium">SEO</SheetTitle>
          <SheetDescription>How {pageName} shows up on Google and when someone shares a link to it.</SheetDescription>
          <div className="mt-3 inline-flex w-fit rounded-full bg-muted p-1 text-[13px]">
            {(
              [
                ["page", "This page"],
                ["site", "Whole site"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => setTab(value)}
                className={cn(
                  "cursor-pointer rounded-full px-3.5 py-1.5 font-medium transition-colors",
                  tab === value ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </SheetHeader>

        <div className="px-6 py-6">
          {tab === "page" ? (
            <PageSeoForm slug={slug} pageName={pageName} pagePath={pagePath} readOnly={readOnly} />
          ) : (
            <SiteSeoForm pagePath={pagePath} />
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

/* ══════════════════════════════════════════════════════════════════════════
 * This page
 * ═════════════════════════════════════════════════════════════════════════ */

function PageSeoForm({
  slug,
  pageName,
  pagePath,
  readOnly,
}: {
  slug: string;
  pageName: string;
  pagePath: string;
  readOnly: boolean;
}) {
  const { tenant } = useTenant();
  const queryClient = useQueryClient();
  const { branding } = useTenantBranding();
  const { writeDraft } = useCmsDraftWrite(slug);
  const queryKey = ["cms-seo", tenant?.id, slug];

  /** The page's SEO as the editor sees it: the pending draft over the live copy. */
  const stored = useQuery({
    queryKey,
    queryFn: async (): Promise<PageSeo> => {
      const { data: page } = await sb
        .from("cms_pages")
        .select("id")
        .eq("slug", slug)
        .eq("tenant_id", tenant!.id)
        .maybeSingle();
      if (!page?.id) return EMPTY;
      const { data: row } = await sb
        .from("cms_page_sections")
        .select("content, draft_content")
        .eq("page_id", page.id)
        .eq("section_key", "seo")
        .eq("tenant_id", tenant!.id)
        .maybeSingle();
      return { ...EMPTY, ...(row?.draft_content ?? row?.content ?? {}) };
    },
    enabled: !!tenant?.id,
  });

  const [form, setForm] = useState<PageSeo>(EMPTY);
  const [saving, setSaving] = useState(false);
  const [picker, setPicker] = useState<ImageTarget | null>(null);

  // Seed once per page, so a refetch never overwrites what is being typed.
  const [seeded, setSeeded] = useState<string | null>(null);
  useEffect(() => {
    if (stored.data && seeded !== slug) {
      setForm(stored.data);
      setSeeded(slug);
    }
  }, [stored.data, seeded, slug]);

  const save = async (key: keyof PageSeo, value: PageSeo[keyof PageSeo]) => {
    if (readOnly || stored.data?.[key] === value) return;
    setSaving(true);
    try {
      await writeDraft({ path: `${slug}.seo.${key}`, value });
      await queryClient.invalidateQueries({ queryKey });
    } finally {
      setSaving(false);
    }
  };

  const set = <K extends keyof PageSeo>(key: K, value: PageSeo[K]) => setForm((f) => ({ ...f, [key]: value }));

  const siteName = branding?.app_name || tenant?.company_name || "Your site";
  const home = slug === "home";
  // The title each website page uses when this one is blank (booking's route files), so the preview matches Google.
  const routeTitle = LIVE_PAGE_TITLES[slug] ?? pageName;
  // What Google will show, after the site's own fallbacks (see booking's lib/cms/metadata.ts).
  const shownTitle = home
    ? form.title.trim() || branding?.meta_title || siteName
    : `${form.title.trim() || routeTitle} · ${siteName}`;
  const shownDescription = form.description.trim() || branding?.meta_description || SITE_DEFAULT_DESCRIPTION;
  const shareTitle = form.og_title.trim() || shownTitle;
  const shareDescription = form.og_description.trim() || shownDescription;
  const shareImage = form.og_image.trim() || branding?.og_image_url || "";
  const url = useSiteUrl(pagePath);

  if (stored.isLoading) {
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" /> Loading this page's SEO
      </p>
    );
  }

  return (
    <div className="space-y-9">
      <p className="rounded-2xl bg-muted/50 px-4 py-3 text-[12.5px] text-muted-foreground">
        Saved as a draft as you go. It goes live when you publish the page.
        {saving ? (
          <span className="ml-1.5 inline-flex items-center gap-1">
            <Loader2 className="size-3 animate-spin" /> Saving
          </span>
        ) : null}
      </p>

      {/* ── Google ─────────────────────────────────────────────────────── */}
      <Group icon={Search} title="On Google">
        <GooglePreview url={url} title={shownTitle} description={shownDescription} favicon={branding?.favicon_url} />

        <Field
          label="Title"
          count={form.title.length}
          max={TITLE_MAX}
          hint={home ? `Blank uses your site title.` : `Blank uses "${routeTitle}". Your site name is added after it.`}
        >
          <input
            className={inputCls}
            disabled={readOnly}
            value={form.title}
            placeholder={home ? siteName : routeTitle}
            onChange={(e) => set("title", e.target.value)}
            onBlur={() => save("title", form.title)}
          />
        </Field>

        <Field
          label="Description"
          count={form.description.length}
          max={DESCRIPTION_MAX}
          hint="The line under the title. Blank uses your site description."
        >
          <textarea
            rows={3}
            className={areaCls}
            disabled={readOnly}
            value={form.description}
            placeholder={branding?.meta_description || "Say what this page offers, in one or two sentences."}
            onChange={(e) => set("description", e.target.value)}
            onBlur={() => save("description", form.description)}
          />
        </Field>

        <Field label="Keywords" hint="Words people search for, separated by commas. Google gives these little weight.">
          <input
            className={inputCls}
            disabled={readOnly}
            value={form.keywords}
            placeholder="car hire, van rental, airport pick-up"
            onChange={(e) => set("keywords", e.target.value)}
            onBlur={() => save("keywords", form.keywords)}
          />
        </Field>

        <label className="flex items-start justify-between gap-4 rounded-2xl bg-muted/40 px-4 py-3">
          <span>
            <span className="block text-[13px] font-medium">Hide this page from Google</span>
            <span className="mt-0.5 block text-[12px] text-muted-foreground">
              Visitors can still open it. Google is asked not to list it.
            </span>
          </span>
          <Switch
            checked={form.no_index}
            disabled={readOnly}
            onCheckedChange={(checked) => {
              set("no_index", checked);
              void save("no_index", checked);
            }}
          />
        </label>
      </Group>

      {/* ── Sharing ────────────────────────────────────────────────────── */}
      <Group icon={Share2} title="When the link is shared">
        <SharePreview url={url} title={shareTitle} description={shareDescription} image={shareImage} />

        <Field label="Picture" hint="1200 × 630 works everywhere. Blank uses your site's share picture.">
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={readOnly}
              onClick={() => setPicker({ path: `${slug}.seo.og_image`, src: form.og_image, alt: "Share picture" })}
            >
              <ImageIcon className="size-3.5" />
              {form.og_image ? "Change picture" : "Choose picture"}
            </Button>
            {form.og_image && !readOnly ? (
              <Button
                variant="ghost"
                size="sm"
                className="text-muted-foreground"
                onClick={() => {
                  set("og_image", "");
                  void save("og_image", "");
                }}
              >
                Remove
              </Button>
            ) : null}
          </div>
        </Field>

        <Field label="Share title" count={form.og_title.length} max={TITLE_MAX} hint="Blank uses the Google title.">
          <input
            className={inputCls}
            disabled={readOnly}
            value={form.og_title}
            placeholder={shownTitle}
            onChange={(e) => set("og_title", e.target.value)}
            onBlur={() => save("og_title", form.og_title)}
          />
        </Field>

        <Field
          label="Share description"
          count={form.og_description.length}
          max={DESCRIPTION_MAX}
          hint="Blank uses the Google description."
        >
          <textarea
            rows={2}
            className={areaCls}
            disabled={readOnly}
            value={form.og_description}
            placeholder={shownDescription || "A line to go with the link."}
            onChange={(e) => set("og_description", e.target.value)}
            onBlur={() => save("og_description", form.og_description)}
          />
        </Field>
      </Group>

      <CmsImagePicker
        target={picker}
        onClose={() => setPicker(null)}
        onPick={async (picked) => {
          set("og_image", picked);
          await save("og_image", picked);
        }}
      />
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════════════════
 * Whole site
 * ═════════════════════════════════════════════════════════════════════════ */

function SiteSeoForm({ pagePath }: { pagePath: string }) {
  const { tenant } = useTenant();
  const { branding, updateBranding, isUpdating } = useTenantBranding();
  const { canEditSettings } = useManagerPermissions();
  const readOnly = !canEditSettings("branding");

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [picker, setPicker] = useState<(ImageTarget & { field: "og_image_url" | "favicon_url" }) | null>(null);

  useEffect(() => {
    setTitle(branding?.meta_title ?? "");
    setDescription(branding?.meta_description ?? "");
  }, [branding?.meta_title, branding?.meta_description]);

  const save = (patch: Record<string, string | null>) => {
    if (readOnly) return;
    void updateBranding(patch as any);
  };

  const siteName = branding?.app_name || tenant?.company_name || "Your site";
  const url = useSiteUrl("/");

  return (
    <div className="space-y-9">
      <p className="rounded-2xl bg-muted/50 px-4 py-3 text-[12.5px] text-muted-foreground">
        Used by every page that has not set its own. These save straight away.
        {isUpdating ? (
          <span className="ml-1.5 inline-flex items-center gap-1">
            <Loader2 className="size-3 animate-spin" /> Saving
          </span>
        ) : null}
      </p>

      <Group icon={Search} title="On Google">
        <GooglePreview
          url={url}
          title={title.trim() || siteName}
          description={description.trim()}
          favicon={branding?.favicon_url}
        />
        <Field label="Site title" count={title.length} max={TITLE_MAX} hint="Your home page's title, and the name after every other page's.">
          <input
            className={inputCls}
            disabled={readOnly}
            value={title}
            placeholder={siteName}
            onChange={(e) => setTitle(e.target.value)}
            onBlur={() => title !== (branding?.meta_title ?? "") && save({ meta_title: title })}
          />
        </Field>
        <Field label="Site description" count={description.length} max={DESCRIPTION_MAX}>
          <textarea
            rows={3}
            className={areaCls}
            disabled={readOnly}
            value={description}
            placeholder="What you rent, and where."
            onChange={(e) => setDescription(e.target.value)}
            onBlur={() => description !== (branding?.meta_description ?? "") && save({ meta_description: description })}
          />
        </Field>
      </Group>

      <Group icon={Globe} title="Browser tab">
        <TabPreview favicon={branding?.favicon_url} title={title.trim() || siteName} />
        <Field label="Favicon" hint="The small square icon in the browser tab. A square PNG, at least 64 × 64.">
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={readOnly}
              onClick={() =>
                setPicker({ field: "favicon_url", path: "site.favicon_url", src: branding?.favicon_url ?? "", alt: "Favicon" })
              }
            >
              <ImageIcon className="size-3.5" />
              {branding?.favicon_url ? "Change favicon" : "Choose favicon"}
            </Button>
            {branding?.favicon_url && !readOnly ? (
              <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={() => save({ favicon_url: null })}>
                Remove
              </Button>
            ) : null}
          </div>
        </Field>
      </Group>

      <Group icon={Share2} title="Share picture">
        <SharePreview
          url={url}
          title={title.trim() || siteName}
          description={description.trim()}
          image={branding?.og_image_url ?? ""}
        />
        <Field label="Picture" hint="Shown when a link to any page without its own picture is shared. 1200 × 630.">
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={readOnly}
              onClick={() =>
                setPicker({ field: "og_image_url", path: "site.og_image_url", src: branding?.og_image_url ?? "", alt: "Share picture" })
              }
            >
              <ImageIcon className="size-3.5" />
              {branding?.og_image_url ? "Change picture" : "Choose picture"}
            </Button>
            {branding?.og_image_url && !readOnly ? (
              <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={() => save({ og_image_url: null })}>
                Remove
              </Button>
            ) : null}
          </div>
        </Field>
      </Group>

      {readOnly ? (
        <p className="text-[12px] text-muted-foreground">You can look at these, but changing them needs Branding access.</p>
      ) : null}

      <CmsImagePicker
        target={picker}
        onClose={() => setPicker(null)}
        onPick={(picked) => {
          if (picker) save({ [picker.field]: picked || null });
        }}
      />
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════════════════
 * Pieces
 * ═════════════════════════════════════════════════════════════════════════ */

function useSiteUrl(path: string) {
  const { tenant } = useTenant();
  return useMemo(() => {
    const base = getSiteV2BaseUrl(tenant?.slug);
    return base ? `${base}${path === "/" ? "" : path}` : "";
  }, [tenant?.slug, path]);
}

function Group({
  icon: Icon,
  title,
  children,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-4">
      <h3 className="flex items-center gap-2 font-heading text-[15px] font-semibold tracking-tight">
        <Icon className="size-4 text-muted-foreground" />
        {title}
      </h3>
      {children}
    </section>
  );
}

function Field({
  label,
  hint,
  count,
  max,
  children,
}: {
  label: string;
  hint?: string;
  count?: number;
  max?: number;
  children: React.ReactNode;
}) {
  const over = count != null && max != null && count > max;
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-3">
        <span className="text-[13px] text-muted-foreground">{label}</span>
        {count != null && max != null ? (
          <span className={cn("text-[11px] tabular-nums", over ? "font-medium text-warning" : "text-muted-foreground/70")}>
            {count}/{max}
          </span>
        ) : null}
      </div>
      {children}
      {hint ? <p className="mt-1.5 text-[11.5px] text-muted-foreground/80">{hint}</p> : null}
      {over ? <p className="mt-1 text-[11.5px] text-warning">Google will cut this short.</p> : null}
    </div>
  );
}

/** A Google result, drawn the way Google draws it. Always light, like Google. */
function GooglePreview({
  url,
  title,
  description,
  favicon,
}: {
  url: string;
  title: string;
  description: string;
  favicon?: string | null;
}) {
  const host = url.replace(/^https?:\/\//, "");
  const [domain, ...rest] = host.split("/");
  return (
    <div data-keep-light className="rounded-2xl border border-black/10 bg-white p-4 font-[arial,sans-serif] text-left">
      <div className="flex items-center gap-2.5">
        <span className="grid size-7 shrink-0 place-items-center overflow-hidden rounded-full bg-[#f1f3f4]">
          {favicon ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={favicon} alt="" className="size-4 object-contain" />
          ) : (
            <Globe className="size-3.5 text-[#5f6368]" />
          )}
        </span>
        <span className="min-w-0 leading-tight">
          <span className="block truncate text-[14px] text-[#202124]">{domain || "your-site.com"}</span>
          <span className="block truncate text-[12px] text-[#4d5156]">
            {[`https://${domain}`, ...rest].join(" › ")}
          </span>
        </span>
      </div>
      <p className="mt-1.5 line-clamp-1 text-[20px] leading-snug text-[#1a0dab]">{title}</p>
      <p className="mt-0.5 line-clamp-2 text-[14px] leading-[1.58] text-[#4d5156]">
        {description || <span className="italic text-[#70757a]">Google picks a line from the page when there is no description.</span>}
      </p>
    </div>
  );
}

/** A shared link, the large-card way WhatsApp, Facebook and X show one. */
function SharePreview({
  url,
  title,
  description,
  image,
}: {
  url: string;
  title: string;
  description: string;
  image: string;
}) {
  const domain = url.replace(/^https?:\/\//, "").split("/")[0];
  return (
    <div data-keep-light className="overflow-hidden rounded-2xl border border-black/10 bg-[#f0f2f5] text-left">
      <div className="flex aspect-[1200/630] items-center justify-center bg-[#e4e6eb]">
        {image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={image} alt="" className="size-full object-cover" />
        ) : (
          <span className="flex flex-col items-center gap-1.5 text-[12px] text-[#65676b]">
            <ImageIcon className="size-5" />
            No picture yet
          </span>
        )}
      </div>
      <div className="border-t border-black/10 px-3.5 py-2.5">
        <p className="truncate text-[11.5px] uppercase text-[#65676b]">{domain}</p>
        <p className="mt-0.5 line-clamp-1 text-[15px] font-semibold text-[#050505]">{title}</p>
        {description ? <p className="line-clamp-1 text-[13px] text-[#65676b]">{description}</p> : null}
      </div>
    </div>
  );
}

/** A browser tab with the favicon and the title in it. */
function TabPreview({ favicon, title }: { favicon?: string | null; title: string }) {
  return (
    <div data-keep-light className="rounded-2xl border border-black/10 bg-[#dee1e6] px-3 pt-2.5">
      <div className="flex w-64 max-w-full items-center gap-2 rounded-t-xl bg-white px-3 py-2">
        {favicon ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={favicon} alt="" className="size-4 shrink-0 object-contain" />
        ) : (
          <Globe className="size-4 shrink-0 text-[#5f6368]" />
        )}
        <span className="truncate text-[12px] text-[#202124]">{title}</span>
      </div>
    </div>
  );
}
