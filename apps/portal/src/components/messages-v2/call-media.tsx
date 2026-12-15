"use client";

/**
 * feat-028: the real recording, transcript and summary of a call or voicemail.
 *
 * Recordings live in the private `voicemails` bucket (since 2026-10-19), so the
 * URL saved with the call no longer plays. The file path is read from it, and a
 * short-lived signed link is made for staff of the company that owns it (the
 * bucket's own policy decides). The transcript and summary come from call_logs,
 * written by _shared/call-transcript.ts after a recorded call.
 */

import { useQuery } from "@tanstack/react-query";
import { ChevronDown, Sparkles } from "lucide-react";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";

/** The storage path inside the voicemails bucket, from a saved public or signed URL. */
export function recordingPath(url: string | null | undefined): string | null {
  const m = String(url ?? "").match(/\/storage\/v1\/object\/(?:public|sign|authenticated)\/voicemails\/([^?#]+)/);
  return m ? decodeURIComponent(m[1]) : null;
}

interface CallMeta { recording_url?: string; call_sid?: string; type?: string }

export function useCallMedia(meta: CallMeta) {
  return useQuery({
    queryKey: ["call-media", meta.call_sid ?? null, meta.recording_url ?? null],
    enabled: !!(meta.call_sid || meta.recording_url),
    staleTime: 50 * 60 * 1000,
    queryFn: async () => {
      let url = meta.recording_url ?? null;
      let log: { transcript: string | null; ai_summary: string | null; ai_action_items: unknown; recording_url: string | null } | null = null;
      if (meta.call_sid) {
        const { data } = await supabase
          .from("call_logs")
          .select("transcript, ai_summary, ai_action_items, recording_url")
          .eq("twilio_call_sid", meta.call_sid)
          .maybeSingle();
        log = data as typeof log;
        url = url ?? log?.recording_url ?? null;
      }
      const path = recordingPath(url);
      let audio: string | null = null;
      if (path) {
        const { data } = await supabase.storage.from("voicemails").createSignedUrl(path, 3600);
        audio = data?.signedUrl ?? null;
      }
      const actions = Array.isArray(log?.ai_action_items) ? (log!.ai_action_items as unknown[]).map(String) : [];
      // _shared/call-transcript.ts stores this marker when speech-to-text fails.
      const failed = (log?.transcript ?? "").trim() === "[Transcription failed]";
      return { audio, hadRecording: !!url, transcriptFailed: failed, transcript: failed ? null : log?.transcript ?? null, summary: log?.ai_summary ?? null, actions };
    },
  });
}

export function CallMedia({ meta }: { meta: CallMeta }) {
  const { data, isLoading } = useCallMedia(meta);
  const [open, setOpen] = useState(false);
  if (isLoading || !data) return null;
  const { audio, hadRecording, transcript, transcriptFailed, summary, actions } = data;
  if (!audio && !hadRecording && !transcript && !summary) return null;
  return (
    <div className="mx-auto mt-2 w-full max-w-[min(32rem,90%)] rounded-2xl bg-muted/60 px-4 py-3 text-[12px]">
      {audio ? (
        <audio controls preload="none" src={audio} className="h-8 w-full" aria-label={meta.type === "voicemail" ? "Play voicemail" : "Play call recording"} />
      ) : hadRecording ? (
        <p className="text-muted-foreground">The recording could not be loaded.</p>
      ) : null}
      {summary && (
        <p className="mt-2 flex gap-1.5 text-foreground/85">
          <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
          <span>{summary}</span>
        </p>
      )}
      {actions.length > 0 && (
        <ul className="mt-1.5 list-disc pl-6 text-foreground/80">
          {actions.map((a, i) => <li key={i}>{a}</li>)}
        </ul>
      )}
      {transcriptFailed && !transcript && (
        <p className="mt-2 text-muted-foreground">No transcript: it could not be made for this call.</p>
      )}
      {transcript && (
        <>
          <button type="button" onClick={() => setOpen((o) => !o)} className="mt-2 inline-flex items-center gap-1 font-medium text-primary">
            {open ? "Hide transcript" : "Show transcript"}
            <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`} />
          </button>
          {open && <p className="mt-1.5 whitespace-pre-wrap leading-relaxed text-foreground/80">{transcript}</p>}
        </>
      )}
    </div>
  );
}
