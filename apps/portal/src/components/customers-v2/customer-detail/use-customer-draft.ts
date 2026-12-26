"use client";

/* ─────────────────────────────────────────────────────────────────────────────
 * Customer record v2 — editing without a Save button.
 *
 * The record already exists. There is nothing to submit, no draft to discard
 * and no half-created row to lose, so asking an operator to press Save after
 * correcting a phone number is asking them to confirm a decision they already
 * made. This hook is what makes "it applies as you type" true rather than a
 * slogan:
 *
 *   1. the change lands in the React Query cache immediately, so the middle
 *      column and the right-hand rail both move on the keystroke;
 *   2. the write is debounced, so a fifteen-character name is one UPDATE and
 *      not fifteen;
 *   3. a failed write says so and re-reads the row, so the screen never keeps
 *      showing a value the database refused.
 *
 * ⚠️ EVERY write carries `tenant_id`.
 *
 * RLS is disabled on `customers` (V2_PLAN §5): the policies exist but are
 * inert, so `.eq("id", …)` alone is a query that will happily update another
 * tenant's row if an id is ever guessed, mistyped or replayed. The v1 page's
 * inline name and date-of-birth edits do exactly that today. The guard below is
 * the only thing standing between this screen and a cross-tenant write, so it
 * is applied once, here, where it cannot be forgotten per call site.
 * ────────────────────────────────────────────────────────────────────────── */

import { useCallback, useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://hviqoaokxvlancmftwuo.supabase.co";
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";
import { useTenant } from "@/contexts/TenantContext";
import { useToast } from "@/hooks/use-toast";
import { useAuditLog } from "@/hooks/use-audit-log";
import type { EditableColumn } from "./types";
import { patchProblems, type Problem } from "./customer-patch-rules";
import { cleanName } from "@/lib/customer-rules";

export type CustomerPatch = Partial<Record<EditableColumn, string | boolean | null>>;

/** Columns typed as `date`/`timestamptz`, where "" is not a legal value. */
const NULLABLE_WHEN_BLANK = new Set<EditableColumn>(["date_of_birth", "sms_consent_at", "rejected_at"]);

const normalise = (patch: CustomerPatch): CustomerPatch => {
  const out: CustomerPatch = {};
  (Object.keys(patch) as EditableColumn[]).forEach((k) => {
    const v = patch[k];
    out[k] = NULLABLE_WHEN_BLANK.has(k) && v === "" ? null : v;
  });
  return out;
};

/** How long to wait after the last keystroke before writing. */
const DEBOUNCE_MS = 700;

export function useCustomerDraft(id: string) {
  const { tenant } = useTenant();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { logAction } = useAuditLog();

  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  /*
   * QA C5: re-render in the same keystroke. The boxes are controlled inputs fed
   * from the query cache, and React Query tells its readers about setQueryData
   * a tick later. Until then React put the box back to the old text after each
   * keystroke, so fast typing kept only the last character ("QA-LIC-7788" -> "8").
   * A state change here re-renders the owner now, and useQuery reads the
   * updated cache during that render.
   */
  const [, bump] = useState(0);

  /** Accumulated but not yet written. Merged, so the last value of each field wins. */
  const queued = useRef<CustomerPatch>({});
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rowKey = ["customer-v2-row", tenant?.id, id] as const;

  /*
   * feat-024 spec 02.10 (QA C5): typed values the database has not confirmed
   * yet — queued or in flight. A refetch of the row (realtime, another section
   * invalidating it, a remount) used to replace the cache with the server's
   * older value mid-typing, so the next keystroke was appended to the old text
   * and "QA-LIC-7788" saved as "18". Whenever a FETCH (not our own
   * setQueryData) lands, these are laid back on top, so what is on screen is
   * always what was typed.
   */
  const pending = useRef<CustomerPatch>({});
  useEffect(() => {
    if (!tenant?.id) return;
    const unsub = queryClient.getQueryCache().subscribe((event: any) => {
      if (event?.type !== "updated" || event.action?.type !== "success" || event.action?.manual) return;
      const k = event.query?.queryKey;
      if (!Array.isArray(k) || k[0] !== "customer-v2-row" || k[1] !== tenant.id || k[2] !== id) return;
      if (Object.keys(pending.current).length === 0) return;
      const keep = { ...pending.current };
      queryClient.setQueryData(rowKey, (prev: any) => (prev ? { ...prev, ...keep } : prev));
    });
    return unsub;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queryClient, tenant?.id, id]);

  /** Forget pending values once they are written (or refused), unless typed over since. */
  const settle = (written: CustomerPatch) => {
    for (const k of Object.keys(written) as EditableColumn[]) {
      if (pending.current[k] === written[k]) delete pending.current[k];
    }
  };

  const runFlush = useCallback(async () => {
    const patch: CustomerPatch = { ...queued.current };
    const asTyped: CustomerPatch = { ...patch };
    queued.current = {};
    if (Object.keys(patch).length === 0 || !tenant?.id) return;

    /*
     * Rules first (QA sheet C3). A field that breaks one is kept off the write
     * and the operator is told why; the rest of the edit still saves.
     */
    const row = queryClient.getQueryData<Record<string, unknown>>(rowKey) ?? null;
    const problems: Problem[] = patchProblems(patch as Record<string, any>, row as Record<string, any>);

    // Licence / ID: never one that is blocked here, or already another customer's.
    for (const key of ["license_number", "id_number"] as const) {
      const value = typeof patch[key] === "string" ? (patch[key] as string).trim() : "";
      if (!value) continue;
      const { data: hit } = await (supabase as any)
        .from("blocked_identities")
        .select("reason")
        .eq("tenant_id", tenant.id)
        .eq("identity_number", value)
        .eq("is_active", true)
        .limit(1)
        .maybeSingle();
      if (hit) {
        problems.push({ fields: [key], message: `${value} is on your blocklist (${hit.reason || "no reason given"}), so it was not saved.` });
        continue;
      }
      const { data: dup } = await (supabase as any)
        .from("customers")
        .select("name")
        .eq("tenant_id", tenant.id)
        .eq(key, value)
        .neq("id", id)
        .limit(1)
        .maybeSingle();
      if (dup) {
        problems.push({ fields: [key], message: `${value} already belongs to ${dup.name}, so it was not saved.` });
      }
    }

    if (problems.length) {
      const refused: CustomerPatch = {};
      for (const p of problems) {
        for (const f of p.fields as EditableColumn[]) {
          refused[f] = asTyped[f];
          delete patch[f];
        }
      }
      // The page shows plain text, not the box it was typed in, so a refused
      // value goes back to what is stored instead of looking saved.
      settle(refused);
      queryClient.invalidateQueries({ queryKey: rowKey });
      toast({ title: "Not saved", description: problems.map((p) => p.message).join(" "), variant: "destructive" });
      if (Object.keys(patch).length === 0) {
        settle(asTyped);
        return;
      }
    }
    // Spec 02.2: a name is stored trimmed, with single spaces.
    if (typeof patch.name === "string") patch.name = cleanName(patch.name);

    // feat-003 (D4, spec 02.8, 02.13): details typed by hand are marked "typed, not verified".
    const typedFields = ["date_of_birth", "license_number", "license_state", "licence_expiry_date"].filter((k) => k in patch);
    if (typedFields.length) (patch as Record<string, unknown>).identity_details_source = "typed";

    setSaving(true);
    const { error } = await (supabase as any)
      .from("customers")
      .update(patch)
      .eq("id", id)
      // The tenant guard. See the note at the top of this file — without it
      // this is a cross-tenant write, not a slow one.
      .eq("tenant_id", tenant.id);
    setSaving(false);
    settle(asTyped);

    if (error) {
      toast({
        title: "That change did not save",
        description: error.message || "The record has been reloaded so you can see where it actually stands.",
        variant: "destructive",
      });
      // Never leave a value on screen the database rejected.
      queryClient.invalidateQueries({ queryKey: rowKey });
      return;
    }

    setSavedAt(Date.now());
    if (typedFields.length) {
      logAction({ action: "customer_details_typed", entityType: "customer", entityId: id, details: { fields: typedFields } }); // spec 02.14
    }
    // Other screens read this customer through the v1 keys. They are not
    // invalidated on every keystroke — only once a write actually lands.
    queryClient.invalidateQueries({ queryKey: ["customer", id] });
    queryClient.invalidateQueries({ queryKey: ["customers"] });
    queryClient.invalidateQueries({ queryKey: ["customers-list"] });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, tenant?.id, queryClient, toast]);

  /*
   * One write at a time (QA C5). The licence checks above await the network,
   * so two overlapping flushes could finish out of order and an older value
   * land last. Chained, each flush starts after the previous one finished and
   * takes whatever is queued at that moment.
   */
  const chain = useRef<Promise<void>>(Promise.resolve());
  const flush = useCallback(() => {
    chain.current = chain.current.then(runFlush, runFlush);
    return chain.current;
  }, [runFlush]);

  const set = useCallback(
    (patch: CustomerPatch) => {
      if (!tenant?.id) return;
      const clean = normalise(patch);

      // 1. On screen immediately. `useCustomerRecord` reads this cache entry,
      //    so both columns and the rail move on the keystroke.
      queryClient.setQueryData(rowKey, (prev: any) => (prev ? { ...prev, ...clean } : prev));
      pending.current = { ...pending.current, ...clean };
      bump((n) => n + 1);

      // 2. Queued for one write.
      queued.current = { ...queued.current, ...clean };
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), DEBOUNCE_MS);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    },
    [flush, queryClient, tenant?.id, id]
  );

  /** Don't lose the last keystroke to a navigation. */
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
      void flush();
    },
    [flush]
  );

  /*
   * ...nor to a refresh or a closed tab (QA sheet C3.5). React's cleanup above
   * does not run when the page itself unloads, and an ordinary request started
   * then is cancelled — so an edit made in the last 700ms simply vanished. On
   * `pagehide` the queued edit is sent as a keepalive request, which the
   * browser completes after the page is gone. Same rules as `flush`; licence
   * and ID changes are left to `flush` because they need the blocklist check.
   */
  const token = useRef<string | null>(null);
  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => (token.current = data.session?.access_token ?? null));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      token.current = session?.access_token ?? null;
    });
    const onHide = () => {
      const patch: CustomerPatch = { ...queued.current };
      delete patch.license_number;
      delete patch.id_number;
      if (Object.keys(patch).length === 0 || !tenant?.id || !token.current) return;
      const row = queryClient.getQueryData<Record<string, unknown>>(rowKey) ?? null;
      for (const p of patchProblems(patch as Record<string, any>, row as Record<string, any>)) {
        for (const f of p.fields) delete (patch as Record<string, unknown>)[f];
      }
      if (Object.keys(patch).length === 0) return;
      queued.current = {};
      if (timer.current) clearTimeout(timer.current);
      const url = `${SUPABASE_URL}/rest/v1/customers?id=eq.${encodeURIComponent(id)}&tenant_id=eq.${encodeURIComponent(tenant.id)}`;
      void fetch(url, {
        method: "PATCH",
        keepalive: true,
        headers: {
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${token.current}`,
          "Content-Type": "application/json",
          Prefer: "return=minimal",
        },
        body: JSON.stringify(patch),
      }).catch(() => {});
    };
    window.addEventListener("pagehide", onHide);
    return () => {
      window.removeEventListener("pagehide", onHide);
      sub.subscription.unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, tenant?.id, queryClient]);

  return { set, saving, savedAt };
}
