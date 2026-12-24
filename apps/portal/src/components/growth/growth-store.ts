"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { arrayMove } from "@dnd-kit/sortable";
import { useTenant } from "@/contexts/TenantContext";

/**
 * Growth > Leads — the board's data.
 *
 * PREVIEW (24 Dec 2026). Meta and Google are not wired yet: the developer
 * accounts they need are still being set up. Until then the board runs on
 * sample leads, and everything the operator changes (stages, moves, notes,
 * the two "connected" states) is kept in this browser's localStorage, one
 * entry per company. Swapping this hook for Supabase reads later leaves every
 * component untouched: they only see `GrowthBoard`.
 */

export type StageColor =
  | "gray"
  | "brown"
  | "orange"
  | "yellow"
  | "green"
  | "blue"
  | "purple"
  | "pink"
  | "red";

export interface Stage {
  id: string;
  name: string;
  color: StageColor;
}

export type LeadSource = "meta" | "google" | "manual";

export interface LeadNote {
  id: string;
  text: string;
  at: string;
}

export interface Lead {
  id: string;
  stageId: string;
  name: string;
  phone: string;
  email: string;
  source: LeadSource;
  /** The ad campaign the lead came from ("" for a lead typed in by hand). */
  campaign: string;
  /** The lead form's name in Meta / Google. */
  formName: string;
  createdAt: string;
  answers: { question: string; answer: string }[];
  notes: LeadNote[];
}

export interface MetaConnection {
  pageId: string;
  pageName: string;
  connectedAt: string;
}

export interface GoogleConnection {
  connectedAt: string;
}

export interface GrowthState {
  stages: Stage[];
  leads: Lead[];
  meta: MetaConnection | null;
  google: GoogleConnection | null;
  /** The key the operator pastes into Google's lead form. Made once, kept. */
  googleKey: string;
}

const STORAGE_VERSION = "v1";

export const uid = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

function makeKey() {
  const bytes = new Uint8Array(18);
  if (typeof crypto !== "undefined" && crypto.getRandomValues) crypto.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  return "d247_" + Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export const DEFAULT_STAGES: Stage[] = [
  { id: "new", name: "New", color: "blue" },
  { id: "contacted", name: "Contacted", color: "yellow" },
  { id: "booked", name: "Booked", color: "green" },
  { id: "lost", name: "Lost", color: "gray" },
];

const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();

const CARS = ["Toyota Camry", "Tesla Model 3", "Honda Accord", "Kia Sportage", "Ford Explorer", "Toyota Corolla"];

function sampleAnswers(car: string, when: string, days: string, gig: string) {
  return [
    { question: "Which car are you interested in?", answer: car },
    { question: "When do you need it?", answer: when },
    { question: "For how long?", answer: days },
    { question: "Do you drive for Uber or Lyft?", answer: gig },
  ];
}

/** Sample leads, spread over the default stages so the board reads as real. */
export function sampleLeads(): Lead[] {
  const rows: Array<[string, string, string, LeadSource, string, number, [string, string, string, string]]> = [
    ["Marcus Reid", "+1 (512) 555-0142", "marcus.reid@example.com", "meta", "new", 4, [CARS[1], "This weekend", "3 days", "No"]],
    ["Aisha Khan", "+1 (512) 555-0187", "aisha.k@example.com", "google", "new", 38, [CARS[0], "Next Monday", "1 week", "Yes, Uber"]],
    ["Daniel Ortiz", "+1 (737) 555-0110", "d.ortiz@example.com", "meta", "new", 160, [CARS[3], "Tomorrow", "2 days", "No"]],
    ["Priya Patel", "+1 (512) 555-0163", "priya.patel@example.com", "meta", "contacted", 60 * 7, [CARS[2], "Dec 28", "1 month", "Yes, Lyft"]],
    ["Jordan Brooks", "+1 (737) 555-0129", "jbrooks@example.com", "google", "contacted", 60 * 26, [CARS[4], "New Year's Eve", "4 days", "No"]],
    ["Sofia Alvarez", "+1 (512) 555-0175", "sofia.alvarez@example.com", "meta", "booked", 60 * 50, [CARS[5], "Dec 22", "1 week", "Yes, Uber"]],
    ["Ethan Cole", "+1 (737) 555-0158", "ethan.cole@example.com", "google", "lost", 60 * 24 * 4, [CARS[1], "Not sure yet", "1 day", "No"]],
  ];
  return rows.map(([name, phone, email, source, stageId, mins, a]) => ({
    id: uid(),
    stageId,
    name,
    phone,
    email,
    source,
    campaign: source === "meta" ? "Holiday rentals — Austin" : "Car rental near me",
    formName: source === "meta" ? "Rent a car — quick form" : "Get a quote",
    createdAt: ago(mins),
    answers: sampleAnswers(...a),
    notes:
      stageId === "contacted"
        ? [{ id: uid(), text: "Called, wants a quote by text. Sent the weekly price.", at: ago(Math.max(1, mins - 30)) }]
        : [],
  }));
}

/** A lead like the ones a connected Meta page or Google form sends. */
export function testLead(source: "meta" | "google", stageId: string): Lead {
  const first = ["Liam", "Olivia", "Noah", "Emma", "Mia", "Lucas", "Ava", "Zoe"];
  const last = ["Harper", "Nguyen", "Bennett", "Rivera", "Shah", "Foster", "Kim", "Price"];
  const f = first[Math.floor(Math.random() * first.length)];
  const l = last[Math.floor(Math.random() * last.length)];
  const car = CARS[Math.floor(Math.random() * CARS.length)];
  return {
    id: uid(),
    stageId,
    name: `${f} ${l}`,
    phone: `+1 (512) 555-01${String(Math.floor(Math.random() * 90) + 10)}`,
    email: `${f}.${l}@example.com`.toLowerCase(),
    source,
    campaign: source === "meta" ? "Holiday rentals — Austin" : "Car rental near me",
    formName: source === "meta" ? "Rent a car — quick form" : "Get a quote",
    createdAt: new Date().toISOString(),
    answers: sampleAnswers(car, "This week", "1 week", "No"),
    notes: [],
  };
}

function freshState(): GrowthState {
  return { stages: DEFAULT_STAGES, leads: sampleLeads(), meta: null, google: null, googleKey: makeKey() };
}

function readState(key: string): GrowthState {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return freshState();
    const parsed = JSON.parse(raw) as Partial<GrowthState>;
    if (!Array.isArray(parsed.stages) || parsed.stages.length === 0 || !Array.isArray(parsed.leads)) return freshState();
    return {
      stages: parsed.stages,
      leads: parsed.leads,
      meta: parsed.meta ?? null,
      google: parsed.google ?? null,
      googleKey: parsed.googleKey || makeKey(),
    };
  } catch {
    return freshState();
  }
}

export interface GrowthBoard {
  ready: boolean;
  state: GrowthState;
  // stages
  addStage: (name: string) => void;
  renameStage: (id: string, name: string) => void;
  recolorStage: (id: string, color: StageColor) => void;
  moveStage: (id: string, toIndex: number) => void;
  removeStage: (id: string) => void;
  // leads
  setLeads: (updater: (leads: Lead[]) => Lead[]) => void;
  addLead: (lead: Lead) => void;
  updateLead: (id: string, patch: Partial<Lead>) => void;
  removeLead: (id: string) => void;
  addNote: (leadId: string, text: string) => void;
  removeNote: (leadId: string, noteId: string) => void;
  // connections
  connectMeta: (c: MetaConnection | null) => void;
  connectGoogle: (c: GoogleConnection | null) => void;
}

const NEXT_COLORS: StageColor[] = ["purple", "orange", "pink", "brown", "red", "blue", "green", "yellow", "gray"];

export function useGrowthBoard(): GrowthBoard {
  const { tenant } = useTenant();
  const storageKey = tenant?.id ? `drive247.growth.${STORAGE_VERSION}.${tenant.id}` : null;
  const [state, setState] = useState<GrowthState>(() => ({
    stages: DEFAULT_STAGES,
    leads: [],
    meta: null,
    google: null,
    googleKey: "",
  }));
  const [loadedKey, setLoadedKey] = useState<string | null>(null);

  // Read once per company; a company switch reads that company's board.
  useEffect(() => {
    if (!storageKey) return;
    setState(readState(storageKey));
    setLoadedKey(storageKey);
  }, [storageKey]);

  // Write every change back, but never before the read: that would overwrite
  // a saved board with the empty first render.
  useEffect(() => {
    if (!storageKey || loadedKey !== storageKey) return;
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(state));
    } catch {
      /* full or blocked storage: the board still works for this visit */
    }
  }, [state, storageKey, loadedKey]);

  const addStage = useCallback((name: string) => {
    setState((s) => {
      const used = new Set(s.stages.map((x) => x.color));
      const color = NEXT_COLORS.find((c) => !used.has(c)) ?? "gray";
      return { ...s, stages: [...s.stages, { id: uid(), name: name.trim() || "Untitled", color }] };
    });
  }, []);

  const renameStage = useCallback((id: string, name: string) => {
    const clean = name.trim();
    if (!clean) return;
    setState((s) => ({ ...s, stages: s.stages.map((x) => (x.id === id ? { ...x, name: clean } : x)) }));
  }, []);

  const recolorStage = useCallback((id: string, color: StageColor) => {
    setState((s) => ({ ...s, stages: s.stages.map((x) => (x.id === id ? { ...x, color } : x)) }));
  }, []);

  const moveStage = useCallback((id: string, toIndex: number) => {
    setState((s) => {
      const from = s.stages.findIndex((x) => x.id === id);
      if (from < 0) return s;
      const to = Math.max(0, Math.min(s.stages.length - 1, toIndex));
      return { ...s, stages: arrayMove(s.stages, from, to) };
    });
  }, []);

  /** Removing a stage never loses a lead: its leads move to the first stage left. */
  const removeStage = useCallback((id: string) => {
    setState((s) => {
      if (s.stages.length <= 1) return s;
      const stages = s.stages.filter((x) => x.id !== id);
      const fallback = stages[0].id;
      return { ...s, stages, leads: s.leads.map((l) => (l.stageId === id ? { ...l, stageId: fallback } : l)) };
    });
  }, []);

  const setLeads = useCallback((updater: (leads: Lead[]) => Lead[]) => {
    setState((s) => ({ ...s, leads: updater(s.leads) }));
  }, []);

  const addLead = useCallback((lead: Lead) => {
    // Newest first inside its stage: it goes in front of the whole list.
    setState((s) => ({ ...s, leads: [lead, ...s.leads] }));
  }, []);

  const updateLead = useCallback((id: string, patch: Partial<Lead>) => {
    setState((s) => ({ ...s, leads: s.leads.map((l) => (l.id === id ? { ...l, ...patch } : l)) }));
  }, []);

  const removeLead = useCallback((id: string) => {
    setState((s) => ({ ...s, leads: s.leads.filter((l) => l.id !== id) }));
  }, []);

  const addNote = useCallback((leadId: string, text: string) => {
    const clean = text.trim();
    if (!clean) return;
    setState((s) => ({
      ...s,
      leads: s.leads.map((l) =>
        l.id === leadId ? { ...l, notes: [{ id: uid(), text: clean, at: new Date().toISOString() }, ...l.notes] } : l
      ),
    }));
  }, []);

  const removeNote = useCallback((leadId: string, noteId: string) => {
    setState((s) => ({
      ...s,
      leads: s.leads.map((l) => (l.id === leadId ? { ...l, notes: l.notes.filter((n) => n.id !== noteId) } : l)),
    }));
  }, []);

  const connectMeta = useCallback((c: MetaConnection | null) => setState((s) => ({ ...s, meta: c })), []);
  const connectGoogle = useCallback((c: GoogleConnection | null) => setState((s) => ({ ...s, google: c })), []);

  const ready = !!storageKey && loadedKey === storageKey;

  return useMemo(
    () => ({
      ready,
      state,
      addStage,
      renameStage,
      recolorStage,
      moveStage,
      removeStage,
      setLeads,
      addLead,
      updateLead,
      removeLead,
      addNote,
      removeNote,
      connectMeta,
      connectGoogle,
    }),
    [ready, state, addStage, renameStage, recolorStage, moveStage, removeStage, setLeads, addLead, updateLead, removeLead, addNote, removeNote, connectMeta, connectGoogle]
  );
}
