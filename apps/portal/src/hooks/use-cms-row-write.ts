import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { useTenant } from "@/contexts/TenantContext";
import { useAuditLog } from "@/hooks/use-audit-log";

/**
 * The second write path behind the visual editor: TABLE ROWS, not CMS sections.
 *
 * Most of what a visitor reads on the home page is a field in
 * `cms_page_sections.content`, and `use-cms-draft-write.ts` stages those into
 * `draft_content` so the operator can look before they publish. Two things on
 * that page are not: the FAQ questions (`faqs`) and the customer quotes
 * (`testimonials`) are rows in their own tables, with their own portal screens
 * and NO draft column to stage into.
 *
 * Rather than leave those uneditable in the preview — they are some of the most
 * visible text on the page — they carry a `table:` address
 * (`table:faqs.<id>.question`) and land here. The trade is honest and worth
 * stating: **this write is live immediately.** There is nothing to publish,
 * because that is already true of the FAQ and Reviews screens the operator uses
 * today; a draft column on those tables would be a schema change to solve a
 * problem the operator does not currently have.
 *
 * ── why the allow-list ────────────────────────────────────────────────────
 *
 * The path arrives over `postMessage` from the site. The origin check in the
 * editor is the real boundary, but a table name and a column name taken from a
 * message and interpolated into a query is exactly the shape of thing that
 * should not be open-ended. Two tables, four columns, nothing else — and every
 * update is scoped by `tenant_id`, which on this database is the ONLY thing
 * standing between one operator's data and another's (see V2_PLAN §5).
 */

const sb = supabase as any;

/** table -> the columns the preview is allowed to write. */
const WRITABLE: Record<string, readonly string[]> = {
  faqs: ["question", "answer"],
  testimonials: ["review", "author", "company_name", "stars"],
  // `category` is the category's name; the write finds or makes that category.
  blog_posts: ["title", "excerpt", "content", "featured_image_url", "status", "category", "meta_title", "meta_description"],
};

/** "Post 3" -> "post-3", for a new category's address. */
const slugify = (text: string) =>
  text.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "category";

/** Columns that hold a number, not text. */
const NUMERIC: Record<string, (value: unknown) => number | null> = {
  stars: (value) => {
    const n = Math.round(Number(value));
    return Number.isFinite(n) && n >= 1 && n <= 5 ? n : null;
  },
};

/**
 * A new row as the editor adds it: blank. The site leaves out a review or a
 * question with no words, so visitors never see it half-written; the editor
 * shows it with grey hint text to type over.
 */
const NEW_ROW: Record<string, () => Record<string, unknown>> = {
  testimonials: () => ({ author: "", company_name: "", review: "", stars: 5 }),
  faqs: () => ({ question: "", answer: "", is_active: true }),
  // A draft: visitors see it only once it is published.
  blog_posts: () => ({
    title: "New post",
    slug: `new-post-${Date.now().toString(36)}`,
    excerpt: "",
    content: "",
    status: "draft",
  }),
};

/** Which client query key to refresh once the row has changed. */
const QUERY_KEY: Record<string, string> = {
  faqs: "faqs",
  testimonials: "testimonials",
  blog_posts: "blog-posts",
};

export type RowPath = { table: string; id: string; column: string };

/**
 * `table:faqs.<uuid>.question` -> its parts, or null if it is not one of ours.
 *
 * Returns null rather than throwing for anything unrecognised: an unknown path
 * is a bug or a hostile message, and in both cases the right answer is to
 * ignore it, not to abort the editor.
 */
export function parseRowPath(path: string): RowPath | null {
  if (!path.startsWith("table:")) return null;
  const [table, id, column, ...rest] = path.slice("table:".length).split(".");
  if (!table || !id || !column || rest.length > 0) return null;
  if (!WRITABLE[table]?.includes(column)) return null;
  return { table, id, column };
}

export function useCmsRowWrite() {
  const { tenant } = useTenant();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { logAction } = useAuditLog();

  /** The tenant's blog category with this name, made if there is none. Blank means no category. */
  const categoryId = async (name: string): Promise<string | null> => {
    const clean = name.trim();
    if (!clean) return null;
    const { data: found } = await sb
      .from("blog_categories")
      .select("id")
      .eq("tenant_id", tenant!.id)
      .ilike("name", clean)
      .limit(1)
      .maybeSingle();
    if (found?.id) return found.id;
    const { data: made, error } = await sb
      .from("blog_categories")
      .insert({ tenant_id: tenant!.id, name: clean, slug: `${slugify(clean)}-${Date.now().toString(36)}` })
      .select("id")
      .single();
    if (error) throw error;
    return made.id;
  };

  const write = useMutation({
    mutationFn: async ({ path, value }: { path: string; value: unknown }) => {
      const parsed = parseRowPath(path);
      if (!parsed) throw new Error(`Not an editable row: ${path}`);
      if (!tenant?.id) throw new Error("No tenant");
      const toNumber = NUMERIC[parsed.column];
      const stored = toNumber ? toNumber(value) : String(value ?? "");
      if (stored === null) throw new Error("That value is not allowed.");

      let update: Record<string, unknown> = { [parsed.column]: stored };
      if (parsed.table === "blog_posts" && parsed.column === "status") {
        if (stored !== "draft" && stored !== "published") throw new Error("That value is not allowed.");
        update = { status: stored, ...(stored === "published" ? { published_at: new Date().toISOString() } : {}) };
      }
      if (parsed.table === "blog_posts" && parsed.column === "category") {
        update = { category_id: await categoryId(String(stored)) };
      }

      const { data, error } = await sb
        .from(parsed.table)
        .update(update)
        .eq("id", parsed.id)
        // The isolation boundary. Without it this updates any tenant's row.
        .eq("tenant_id", tenant.id)
        .select("id");
      if (error) throw error;
      // An update that matched nothing is not a success: the row belongs to
      // someone else, or has been deleted since the page was rendered.
      if (!data?.length) throw new Error("That item could not be found any more.");
      return parsed;
    },
    onSuccess: (parsed) => {
      const key = QUERY_KEY[parsed.table];
      if (key) queryClient.invalidateQueries({ queryKey: [key] });
      logAction({
        action: "cms_row_updated",
        entityType: parsed.table,
        entityId: parsed.id,
        details: { column: parsed.column, via: "visual-editor" },
      });
    },
    onError: (err: any) =>
      toast({
        title: "Not saved",
        description: err?.message ?? "That edit could not be saved.",
        variant: "destructive",
      }),
  });

  /** "Add review" / "Add question": a new blank row. It shows on the site once it has words. */
  const add = useMutation({
    mutationFn: async ({ table }: { table: string }) => {
      const make = NEW_ROW[table];
      if (!make) throw new Error(`Rows cannot be added to ${table}`);
      if (!tenant?.id) throw new Error("No tenant");
      const row: Record<string, unknown> = { ...make(), tenant_id: tenant.id };
      if (table === "faqs") {
        // At the end of the list.
        const { data: last } = await sb
          .from("faqs")
          .select("display_order")
          .eq("tenant_id", tenant.id)
          .order("display_order", { ascending: false, nullsFirst: false })
          .limit(1)
          .maybeSingle();
        row.display_order = (last?.display_order ?? 0) + 1;
      }
      const { data, error } = await sb.from(table).insert(row).select("id").single();
      if (error) throw error;
      return { table, id: data.id as string };
    },
    onSuccess: ({ table, id }) => {
      const key = QUERY_KEY[table];
      if (key) queryClient.invalidateQueries({ queryKey: [key] });
      logAction({ action: "cms_row_created", entityType: table, entityId: id, details: { via: "visual-editor" } });
    },
    onError: (err: any) =>
      toast({ title: "Not added", description: err?.message ?? "That could not be added.", variant: "destructive" }),
  });

  /** "Remove" on a review or a question. Deletes the row, scoped to this tenant. */
  const remove = useMutation({
    mutationFn: async ({ path }: { path: string }) => {
      // `table:testimonials.<id>`: the same address as a field, without the column.
      const [table, id, ...rest] = path.replace(/^table:/, "").split(".");
      if (!table || !id || rest.length > 0 || !NEW_ROW[table]) throw new Error(`Not a removable row: ${path}`);
      if (!tenant?.id) throw new Error("No tenant");
      const { data, error } = await sb.from(table).delete().eq("id", id).eq("tenant_id", tenant.id).select("id");
      if (error) throw error;
      if (!data?.length) throw new Error("That item could not be found any more.");
      return { table, id };
    },
    onSuccess: ({ table, id }) => {
      const key = QUERY_KEY[table];
      if (key) queryClient.invalidateQueries({ queryKey: [key] });
      logAction({ action: "cms_row_deleted", entityType: table, entityId: id, details: { via: "visual-editor" } });
    },
    onError: (err: any) =>
      toast({ title: "Not removed", description: err?.message ?? "That could not be removed.", variant: "destructive" }),
  });

  /** "Take off website" on a promo code: unticks "Show on my website". The code keeps working at checkout. */
  const hidePromo = useMutation({
    mutationFn: async (id: string) => {
      if (!tenant?.id) throw new Error("No tenant");
      const { data, error } = await sb
        .from("promocodes")
        .update({ show_on_site: false })
        .eq("id", id)
        .eq("tenant_id", tenant.id)
        .select("id");
      if (error) throw error;
      if (!data?.length) throw new Error("That promo code could not be found any more.");
      return id;
    },
    onSuccess: (id) => {
      queryClient.invalidateQueries({ queryKey: ["promocodes"] });
      logAction({ action: "promotion_updated", entityType: "promotion", entityId: id, details: { show_on_site: false, via: "visual-editor" } });
    },
    onError: (err: any) =>
      toast({ title: "Not changed", description: err?.message ?? "That could not be changed.", variant: "destructive" }),
  });

  return {
    hidePromoCode: hidePromo.mutateAsync,
    writeRow: write.mutateAsync,
    isWritingRow: write.isPending,
    addRow: add.mutateAsync,
    removeRow: remove.mutateAsync,
  };
}
