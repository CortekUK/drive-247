"use client";

/**
 * Growth > Leads — the board's data (feat-035, Part 1).
 *
 * The real, Supabase-backed board. Replaces the preview localStorage store.
 * Everything a component touches is here: the stages, the cards, the numbers,
 * and the mutations, each of which calls the one DB function that owns its rule
 * (growth_move_lead, growth_mark_lost, growth_upsert_lead, …). RLS keeps a
 * tenant to its own board and a look-only user out of every write; the UI also
 * disables controls through `canEdit`, which mirrors the DB's growth_can_edit().
 *
 * Types are not regenerated until the migration reaches staging, so the new
 * tables and RPCs go through `supabaseUntyped` (`db`) for now.
 */

import { useCallback, useEffect, useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase, supabaseUntyped as db } from "@/integrations/supabase/client";
import { useTenant } from "@/contexts/TenantContext";
import { useAuth } from "@/stores/auth-store";
import { useManagerPermissions } from "@/hooks/use-manager-permissions";
import { isLeadQuiet } from "./quiet-rule";

// ── Types ───────────────────────────────────────────────────────────────────

export type StageRole = "new" | "booked" | "lost" | "custom";
export type GrowthSource = "meta" | "google" | "by_hand";
export type LostReason = "price" | "no_car" | "no_answer" | "went_elsewhere" | "other";

export const LOST_REASONS: { value: LostReason; label: string }[] = [
  { value: "price", label: "Price" },
  { value: "no_car", label: "No car free" },
  { value: "no_answer", label: "No answer" },
  { value: "went_elsewhere", label: "Went elsewhere" },
  { value: "other", label: "Other" },
];

export interface GrowthStage {
  id: string;
  name: string;
  position: number;
  role: StageRole;
  automationsOn: boolean;
}

export interface LeadAnswer {
  question: string;
  answer: string;
}

export interface GrowthLead {
  id: string;
  stageId: string;
  name: string | null;
  phone: string | null;
  email: string | null;
  source: GrowthSource;
  entryMethod: string | null;
  answers: LeadAnswer[];
  textsConsent: boolean;
  noEmails: boolean;
  noTexts: boolean;
  isTest: boolean;
  askedAgainCount: number;
  lostReason: LostReason | null;
  lostNote: string | null;
  rentalId: string | null;
  createdAt: string;
  lastActivityAt: string;
  lastHumanActivityAt: string | null;
}

export interface GrowthEvent {
  id: string;
  leadId: string;
  kind: string;
  body: string | null;
  detail: Record<string, unknown> | null;
  actorAppUserId: string | null;
  createdAt: string;
}

export interface GrowthCounts {
  new_leads: number;
  booked: number;
  lost: number;
  booked_rate: number | null;
  new_by_source: Record<string, number> | null;
  booked_by_source: Record<string, number> | null;
  lost_by_reason: Record<string, number> | null;
}

export interface AddLeadInput {
  name?: string | null;
  phone?: string | null;
  email?: string | null;
  entryMethod?: "phone_call" | "walk_in" | "other" | null;
  answers?: LeadAnswer[];
  textsConsent?: boolean;
  note?: string | null;
}

export const MAX_STAGES = 10;
export const MAX_STAGE_NAME = 30;

// ── Row mappers ──────────────────────────────────────────────────────────────

const STAGE_COLS = "id, name, position, role, automations_on";
const LEAD_COLS =
  "id, stage_id, name, phone, email, source, entry_method, answers, texts_consent, no_emails, no_texts, is_test, asked_again_count, lost_reason, lost_note, rental_id, created_at, last_activity_at, last_human_activity_at";

/* eslint-disable @typescript-eslint/no-explicit-any */
function mapStage(r: any): GrowthStage {
  return {
    id: r.id,
    name: r.name,
    position: r.position,
    role: r.role,
    automationsOn: !!r.automations_on,
  };
}

function mapLead(r: any): GrowthLead {
  return {
    id: r.id,
    stageId: r.stage_id,
    name: r.name,
    phone: r.phone,
    email: r.email,
    source: r.source,
    entryMethod: r.entry_method,
    answers: Array.isArray(r.answers) ? r.answers : [],
    textsConsent: !!r.texts_consent,
    noEmails: !!r.no_emails,
    noTexts: !!r.no_texts,
    isTest: !!r.is_test,
    askedAgainCount: r.asked_again_count ?? 0,
    lostReason: r.lost_reason ?? null,
    lostNote: r.lost_note ?? null,
    rentalId: r.rental_id ?? null,
    createdAt: r.created_at,
    lastActivityAt: r.last_activity_at,
    lastHumanActivityAt: r.last_human_activity_at ?? null,
  };
}

function mapEvent(r: any): GrowthEvent {
  return {
    id: r.id,
    leadId: r.lead_id,
    kind: r.kind,
    body: r.body ?? null,
    detail: r.detail ?? null,
    actorAppUserId: r.actor_app_user_id ?? null,
    createdAt: r.created_at,
  };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

// ── The hook ─────────────────────────────────────────────────────────────────

export interface GrowthBoard {
  ready: boolean;
  loading: boolean;
  canEdit: boolean;
  stages: GrowthStage[];
  leads: GrowthLead[];
  counts: GrowthCounts | null;
  // stages
  addStage: (name: string) => Promise<void>;
  renameStage: (id: string, name: string) => Promise<void>;
  setStageOrder: (orderedIds: string[]) => Promise<void>;
  removeStage: (id: string, moveToId?: string | null) => Promise<void>;
  // leads
  addLead: (input: AddLeadInput) => Promise<void>;
  sendTestLead: () => Promise<void>;
  moveLead: (leadId: string, toStageId: string) => Promise<void>;
  markLost: (leadId: string, reason: LostReason, note?: string | null) => Promise<void>;
  editLead: (leadId: string, patch: { name: string | null; phone: string | null; email: string | null }) => Promise<void>;
  addNote: (leadId: string, body: string) => Promise<void>;
  deleteLead: (leadId: string) => Promise<void>;
}

export function useGrowthBoard(): GrowthBoard {
  const { tenant } = useTenant();
  const tenantId = tenant?.id ?? null;
  const queryClient = useQueryClient();
  const { canEdit: canEditTab } = useManagerPermissions();
  const canEdit = canEditTab("growth");

  const stagesKey = ["growth-stages", tenantId] as const;
  const leadsKey = ["growth-leads", tenantId] as const;
  const countsKey = ["growth-counts", tenantId] as const;

  const stagesQ = useQuery({
    queryKey: stagesKey,
    enabled: !!tenantId,
    queryFn: async () => {
      // Seed the five starter stages once (idempotent in the DB).
      await db.rpc("growth_seed_stages", { p_tenant: tenantId });
      const { data, error } = await db
        .from("growth_lead_stages")
        .select(STAGE_COLS)
        .eq("tenant_id", tenantId)
        .order("position", { ascending: true });
      if (error) throw error;
      return (data ?? []).map(mapStage);
    },
  });

  const leadsQ = useQuery({
    queryKey: leadsKey,
    enabled: !!tenantId,
    queryFn: async () => {
      const { data, error } = await db
        .from("growth_leads")
        .select(LEAD_COLS)
        .eq("tenant_id", tenantId)
        .order("last_activity_at", { ascending: false });
      if (error) throw error;
      return (data ?? []).map(mapLead);
    },
  });

  const countsQ = useQuery({
    queryKey: countsKey,
    enabled: !!tenantId,
    queryFn: async () => {
      const { data, error } = await db.rpc("growth_lead_counts", {
        p_tenant: tenantId,
        p_now: new Date().toISOString(),
      });
      if (error) throw error;
      return (data ?? null) as GrowthCounts | null;
    },
  });

  // Live: a new or moved lead, or a stage change, shows in every open window
  // within seconds. Valid only because RLS is on (the filter is convenience).
  useEffect(() => {
    if (!tenantId) return;
    const invalidate = () => {
      queryClient.invalidateQueries({ queryKey: leadsKey });
      queryClient.invalidateQueries({ queryKey: countsKey });
    };
    const channel = supabase
      .channel(`growth-${tenantId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "growth_leads", filter: `tenant_id=eq.${tenantId}` }, invalidate)
      .on("postgres_changes", { event: "*", schema: "public", table: "growth_lead_stages", filter: `tenant_id=eq.${tenantId}` }, () =>
        queryClient.invalidateQueries({ queryKey: stagesKey }),
      )
      .on("postgres_changes", { event: "*", schema: "public", table: "growth_lead_events", filter: `tenant_id=eq.${tenantId}` }, () =>
        queryClient.invalidateQueries({ queryKey: ["growth-events"] }),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenantId, queryClient]);

  const refreshLeads = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: leadsKey });
    queryClient.invalidateQueries({ queryKey: countsKey });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queryClient, tenantId]);
  const refreshStages = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: stagesKey });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queryClient, tenantId]);

  // ── Mutations (each calls the one DB function that owns its rule) ───────────

  const addStageM = useMutation({
    mutationFn: async (name: string) => {
      const { error } = await db.rpc("growth_add_stage", { p_name: name.trim() });
      if (error) throw error;
    },
    onSuccess: refreshStages,
  });

  const renameStageM = useMutation({
    mutationFn: async ({ id, name }: { id: string; name: string }) => {
      const { error } = await db.rpc("growth_rename_stage", { p_id: id, p_name: name.trim() });
      if (error) throw error;
    },
    onSuccess: refreshStages,
  });

  const setOrderM = useMutation({
    mutationFn: async (orderedIds: string[]) => {
      const { error } = await db.rpc("growth_set_stage_order", { p_ids: orderedIds });
      if (error) throw error;
    },
    onSuccess: refreshStages,
  });

  const removeStageM = useMutation({
    mutationFn: async ({ id, moveToId }: { id: string; moveToId?: string | null }) => {
      const { error } = await db.rpc("growth_remove_stage", { p_id: id, p_move_to: moveToId ?? null });
      if (error) throw error;
    },
    onSuccess: () => {
      refreshStages();
      refreshLeads();
    },
  });

  const addLeadM = useMutation({
    mutationFn: async (input: AddLeadInput) => {
      const { error } = await db.rpc("growth_upsert_lead", {
        p_name: input.name ?? null,
        p_phone: input.phone ?? null,
        p_email: input.email ?? null,
        p_source: "by_hand",
        p_entry_method: input.entryMethod ?? "other",
        p_answers: input.answers ?? [],
        p_texts_consent: !!input.textsConsent,
        p_is_test: false,
        p_note: input.note ?? null,
      });
      if (error) throw error;
    },
    onSuccess: refreshLeads,
  });

  const { appUser } = useAuth();
  const sendTestM = useMutation({
    mutationFn: async () => {
      // Carries the signed-in person's own details so the alert and any stage
      // messages (Parts 2/3) reach them (spec 05.8). app_users has no phone, so
      // a test lead goes out with the person's name and email.
      const name = appUser?.name || appUser?.email || "Test lead";
      const email = appUser?.email ?? null;
      const phone = null;
      const { error } = await db.rpc("growth_upsert_lead", {
        p_name: name,
        p_phone: phone,
        p_email: email,
        p_source: "by_hand",
        p_entry_method: "other",
        p_answers: [
          { question: "Which car are you interested in?", answer: "Any" },
          { question: "When do you need it?", answer: "This week" },
        ],
        p_texts_consent: false,
        p_is_test: true,
      });
      if (error) throw error;
    },
    onSuccess: refreshLeads,
  });

  const moveLeadM = useMutation({
    mutationFn: async ({ leadId, toStageId }: { leadId: string; toStageId: string }) => {
      const { error } = await db.rpc("growth_move_lead", { p_lead: leadId, p_to_stage: toStageId });
      if (error) throw error;
    },
    onMutate: async ({ leadId, toStageId }) => {
      // Optimistic: move the card at once; revert in onError.
      await queryClient.cancelQueries({ queryKey: leadsKey });
      const prev = queryClient.getQueryData<GrowthLead[]>(leadsKey);
      queryClient.setQueryData<GrowthLead[]>(leadsKey, (old) =>
        (old ?? []).map((l) => (l.id === leadId ? { ...l, stageId: toStageId, lastActivityAt: new Date().toISOString() } : l)),
      );
      return { prev };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(leadsKey, ctx.prev);
    },
    onSettled: refreshLeads,
  });

  const markLostM = useMutation({
    mutationFn: async ({ leadId, reason, note }: { leadId: string; reason: LostReason; note?: string | null }) => {
      const { error } = await db.rpc("growth_mark_lost", { p_lead: leadId, p_reason: reason, p_note: note ?? null });
      if (error) throw error;
    },
    onSuccess: refreshLeads,
  });

  const editLeadM = useMutation({
    mutationFn: async ({ leadId, patch }: { leadId: string; patch: { name: string | null; phone: string | null; email: string | null } }) => {
      const { error } = await db.rpc("growth_edit_lead", { p_lead: leadId, p_name: patch.name, p_phone: patch.phone, p_email: patch.email });
      if (error) throw error;
    },
    onSuccess: refreshLeads,
  });

  const addNoteM = useMutation({
    mutationFn: async ({ leadId, body }: { leadId: string; body: string }) => {
      const { error } = await db.rpc("growth_add_note", { p_lead: leadId, p_body: body });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["growth-events"] });
      refreshLeads();
    },
  });

  const deleteLeadM = useMutation({
    mutationFn: async (leadId: string) => {
      // The table's own RLS delete policy restricts this to editors (growth_can_edit).
      // Child rows cascade (events/messages/report); a booking made from the lead
      // stays, only its growth_lead_id is set null.
      const { error } = await db.from("growth_leads").delete().eq("id", leadId);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["growth-events"] });
      refreshLeads();
    },
  });

  const ready = !!tenantId && stagesQ.isSuccess;
  const loading = stagesQ.isLoading || leadsQ.isLoading;

  return useMemo<GrowthBoard>(
    () => ({
      ready,
      loading,
      canEdit,
      stages: stagesQ.data ?? [],
      leads: leadsQ.data ?? [],
      counts: countsQ.data ?? null,
      addStage: async (name) => {
        await addStageM.mutateAsync(name);
      },
      renameStage: async (id, name) => {
        await renameStageM.mutateAsync({ id, name });
      },
      setStageOrder: async (orderedIds) => {
        await setOrderM.mutateAsync(orderedIds);
      },
      removeStage: async (id, moveToId) => {
        await removeStageM.mutateAsync({ id, moveToId });
      },
      addLead: async (input) => {
        await addLeadM.mutateAsync(input);
      },
      sendTestLead: async () => {
        await sendTestM.mutateAsync();
      },
      moveLead: async (leadId, toStageId) => {
        await moveLeadM.mutateAsync({ leadId, toStageId });
      },
      markLost: async (leadId, reason, note) => {
        await markLostM.mutateAsync({ leadId, reason, note });
      },
      editLead: async (leadId, patch) => {
        await editLeadM.mutateAsync({ leadId, patch });
      },
      addNote: async (leadId, body) => {
        await addNoteM.mutateAsync({ leadId, body });
      },
      deleteLead: async (leadId) => {
        await deleteLeadM.mutateAsync(leadId);
      },
    }),
    [
      ready,
      loading,
      canEdit,
      stagesQ.data,
      leadsQ.data,
      countsQ.data,
      addStageM,
      renameStageM,
      setOrderM,
      removeStageM,
      addLeadM,
      sendTestM,
      moveLeadM,
      markLostM,
      editLeadM,
      addNoteM,
      deleteLeadM,
    ],
  );
}

/** A lead's Activity/Notes list, newest first. Own query so a card opens fast. */
export function useLeadEvents(leadId: string | null) {
  const { tenant } = useTenant();
  const tenantId = tenant?.id ?? null;
  return useQuery({
    queryKey: ["growth-events", leadId],
    enabled: !!tenantId && !!leadId,
    queryFn: async () => {
      const { data, error } = await db
        .from("growth_lead_events")
        .select("id, lead_id, kind, body, detail, actor_app_user_id, created_at")
        .eq("lead_id", leadId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []).map(mapEvent);
    },
  });
}

// ── Display helpers (used by the card and the dialog) ─────────────────────────

/** The name a card shows: name, else phone, else email (spec 03.2). */
export function leadDisplayName(lead: GrowthLead): string {
  return lead.name?.trim() || lead.phone?.trim() || lead.email?.trim() || "No contact details";
}

/** A card is quiet when no person has touched it for two days (spec 06.7-06.11). */
export function isQuiet(lead: GrowthLead, stageRole: StageRole, now: number = Date.now()): boolean {
  return isLeadQuiet(lead.lastHumanActivityAt ?? lead.createdAt, stageRole, now);
}
