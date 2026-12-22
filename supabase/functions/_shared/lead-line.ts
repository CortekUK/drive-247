// =============================================================================
// The Drive247 lead line (Ghulam, 22 Dec 2026): what lead-contact and
// lead-voice share. The line's Telnyx key, the token on every webhook URL the
// line gives Telnyx, Whisper transcripts and the AI summary on a lead's page.
// =============================================================================

import { chatCompletion, logExternalUsage } from "./openai.ts";
import { firstName } from "./lead-outreach.ts";

const LOG = "[lead-line]";

/** The line's Telnyx key: an Edge secret on staging, Vault on production (no room for another secret). */
// deno-lint-ignore no-explicit-any
export async function leadLineKey(supabase: any): Promise<string> {
  const env = Deno.env.get("LEAD_LINE_TELNYX_API_KEY") ?? "";
  if (env) return env;
  const { data, error } = await supabase.rpc("lead_line_get_key");
  if (error) console.error(LOG, "vault", error.message);
  return typeof data === "string" ? data : "";
}

/** A secret only this project knows: carried on every URL Telnyx calls back, checked on arrival. */
export async function lineToken(): Promise<string> {
  const raw = new TextEncoder().encode(`${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""}:drive247-lead-line-v1`);
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", raw));
  return Array.from(hash).map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 40);
}

export async function lineUrl(step: string, extra: Record<string, string> = {}): Promise<string> {
  const q = new URLSearchParams({ step, ...extra, t: await lineToken() });
  return `${Deno.env.get("SUPABASE_URL")}/functions/v1/lead-voice?${q}`;
}

// deno-lint-ignore no-explicit-any
export async function personIds(supabase: any, id: string, email: string | null): Promise<string[]> {
  if (!email) return [id];
  const { data } = await supabase.from("signup_leads_contact").select("id").ilike("email", email);
  const ids = (data ?? []).map((r: { id: string }) => r.id);
  return ids.length ? ids : [id];
}

export async function transcribe(file: File | Blob, leadId: string, fnName = "lead-contact", fileName = "call.mp3"): Promise<string | null> {
  const key = Deno.env.get("OPENAI_API_KEY");
  if (!key) return null;
  const startedAt = Date.now();
  const form = new FormData();
  form.append("file", file, (file as File).name || fileName);
  form.append("model", "whisper-1");
  form.append("response_format", "text");
  const res = await fetch("https://api.openai.com/v1/audio/transcriptions", { method: "POST", headers: { Authorization: `Bearer ${key}` }, body: form });
  const text = await res.text();
  await logExternalUsage({
    context: { functionName: fnName, metadata: { lead_id: leadId } },
    endpoint: "audio/transcriptions", model: "whisper-1",
    promptTokens: 0, completionTokens: 0, totalTokens: 0,
    status: res.ok ? "success" : "error", durationMs: Date.now() - startedAt,
    ...(res.ok ? {} : { errorMessage: `${res.status}: ${text.slice(0, 300)}` }),
  });
  if (!res.ok) {
    console.error(LOG, "whisper", res.status, text.slice(0, 300));
    return null;
  }
  return text.trim() || "[No speech heard]";
}

export type Summary = { summary: string; points: string[]; next: string; generated_at: string } | null;

const SKIP_KINDS = new Set(["ai_summary", "team_alert", "team_push"]);
const FACT_KEYS = ["full_name", "email", "phone", "city_state", "fleet_size", "last_step", "heard_about", "plan", "added_by", "created_at"];

/**
 * The summary on the lead's page: what has been said and where things stand,
 * written from the log (emails, texts, call notes and transcripts). Kept as one
 * hidden ai_summary event; written again only when the log has moved on.
 */
// deno-lint-ignore no-explicit-any
export async function refreshSummary(supabase: any, lead: Record<string, any>, by: string, force: boolean): Promise<Summary> {
  const ids = await personIds(supabase, lead.id, lead.email);
  const { data: rows } = await supabase
    .from("lead_events").select("kind, channel, status, summary, detail, created_at")
    .in("lead_id", ids).order("created_at", { ascending: true }).limit(300);
  const all = (rows ?? []) as Array<{ kind: string; channel: string | null; status: string; summary: string; detail: Record<string, unknown> | null; created_at: string }>;
  const prev = [...all].reverse().find((e) => e.kind === "ai_summary");
  const events = all.filter((e) => !SKIP_KINDS.has(e.kind));
  const upto = events.at(-1)?.created_at ?? "";
  const prevDetail = (prev?.detail ?? {}) as Record<string, unknown>;
  if (prev && prevDetail.upto === upto && !force) {
    return { summary: String(prevDetail.summary ?? ""), points: (prevDetail.points as string[]) ?? [], next: String(prevDetail.next ?? ""), generated_at: prev.created_at };
  }
  if (prev && prevDetail.upto === upto && force && Date.now() - new Date(prev.created_at).getTime() < 60_000) {
    // Pressed twice in a minute with nothing new: keep the one we have.
    return { summary: String(prevDetail.summary ?? ""), points: (prevDetail.points as string[]) ?? [], next: String(prevDetail.next ?? ""), generated_at: prev.created_at };
  }

  const cut = (v: unknown, n: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);
  const lines = events.map((e) => {
    const d = e.detail ?? {};
    const bits = [`${e.created_at.slice(0, 16).replace("T", " ")} UTC · ${e.kind} · ${e.status} · ${e.summary}`];
    if (d.subject) bits.push(`subject: ${cut(d.subject, 200)}`);
    if (d.text) bits.push(`message: ${cut(d.text, 800)}`);
    if (d.notes) bits.push(`call notes: ${cut(d.notes, 1500)}`);
    if (d.transcript) bits.push(`call transcript: ${cut(d.transcript, 8000)}`);
    if (d.note) bits.push(`note: ${cut(d.note, 600)}`);
    return bits.join(" | ");
  });
  const facts = Object.fromEntries(FACT_KEYS.filter((k) => lead[k] != null && lead[k] !== "").map((k) => [k, lead[k]]));

  let out: { summary?: string; points?: string[]; next?: string } = {};
  try {
    const r = await chatCompletion([
      { role: "system", content:
        "You help Bryan, who sells Drive247 (software for car rental companies) to people who started signing up and stopped. " +
        "From the lead's details and the log of everything sent and said, write for Bryan in plain, short English. " +
        "Reply as JSON: {\"summary\": 2 to 4 sentences on who they are, what has been said (calls especially) and where things stand, " +
        "\"points\": up to 5 short facts worth remembering (their needs, objections, promises made), " +
        "\"next\": one suggested next step}. Use only what is in the log; never invent. Call the lead by their first name, never he, she, him or her. Automatic messages are ones the system sent, not Bryan." },
      { role: "user", content: `Lead details: ${JSON.stringify(facts)}\n\nLog, oldest first:\n${lines.join("\n") || "(nothing yet)"}\n\nImportant: we do not know the lead's gender. Write "${lead.full_name ? firstName(String(lead.full_name)) : "the lead"}" or "they" wherever you would write he, she, him, her, his or hers.` },
    ], { model: "gpt-4o-mini", temperature: 0.3, max_tokens: 600, response_format: { type: "json_object" } },
    { functionName: "lead-contact", metadata: { lead_id: lead.id } });
    out = JSON.parse(r.choices[0]?.message?.content ?? "{}");
  } catch (e) {
    console.error(LOG, "summary", e);
    return prev ? { summary: String(prevDetail.summary ?? ""), points: (prevDetail.points as string[]) ?? [], next: String(prevDetail.next ?? ""), generated_at: prev.created_at } : null;
  }
  const summary = cut(out.summary, 1200);
  const points = (Array.isArray(out.points) ? out.points : []).map((p) => cut(p, 240)).filter(Boolean).slice(0, 5);
  const next = cut(out.next, 300);
  await supabase.from("lead_events").delete().in("lead_id", ids).eq("kind", "ai_summary");
  const { data: row } = await supabase.from("lead_events").insert({
    lead_id: lead.id, kind: "ai_summary", channel: "system", status: "ok", summary: "AI summary",
    detail: { summary, points, next, upto, by },
  }).select("created_at").single();
  return { summary, points, next, generated_at: row?.created_at ?? new Date().toISOString() };
}
