"use client";

/**
 * feat-028 (Ghulam, 15 Dec 2026): staff read an unknown number's texts and
 * voicemails before linking it. Reading is allowed by the existing RLS policy
 * "Portal users can read tenant unknown messages"; nothing here writes.
 */

import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { Loader2, Voicemail } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { CallMedia } from "@/components/messages-v2/call-media";

interface UnknownMessage {
  id: number;
  direction: "inbound" | "outbound";
  channel: string | null;
  content: string | null;
  external_status: string | null;
  metadata: Record<string, any> | null;
  created_at: string;
}

export function UnknownThreadDialog({
  threadId, phoneNumber, open, onOpenChange, onLink, canLink,
}: {
  threadId: string;
  phoneNumber: string;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onLink: () => void;
  canLink: boolean;
}) {
  const { data, isLoading, error } = useQuery({
    queryKey: ["unknown-thread-messages", threadId],
    enabled: open,
    refetchInterval: open ? 15000 : false,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("sms_unknown_messages")
        .select("id, direction, channel, content, external_status, metadata, created_at")
        .eq("thread_id", threadId)
        .order("created_at", { ascending: true });
      if (error) throw error;
      return (data ?? []) as UnknownMessage[];
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[85vh] max-w-lg flex-col">
        <DialogHeader>
          <DialogTitle className="font-mono">{phoneNumber}</DialogTitle>
          <DialogDescription>Not matched to a customer yet. Link it to reply and keep the history.</DialogDescription>
        </DialogHeader>
        <div className="-mx-1 min-h-0 flex-1 space-y-2 overflow-y-auto px-1 py-2">
          {isLoading && <Loader2 className="mx-auto h-5 w-5 animate-spin text-muted-foreground" />}
          {error && <p className="text-sm text-destructive">The messages could not be loaded.</p>}
          {data?.length === 0 && <p className="text-sm text-muted-foreground">No messages yet.</p>}
          {data?.map((m) => {
            const own = m.direction === "outbound";
            if (m.channel === "voice") {
              return (
                <div key={m.id} className="flex flex-col items-center">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1 text-[12px] text-muted-foreground">
                    <Voicemail className="h-3.5 w-3.5" /> Voicemail · {format(new Date(m.created_at), "d MMM, h:mm a")}
                  </span>
                  <CallMedia meta={{ ...(m.metadata ?? {}), type: "voicemail" }} />
                </div>
              );
            }
            const files = Array.isArray(m.metadata?.attachments) ? m.metadata!.attachments.length : 0;
            return (
              <div key={m.id} className={`flex ${own ? "justify-end" : "justify-start"}`}>
                <div className={`max-w-[80%] rounded-2xl px-3 py-2 text-[13px] ${own ? "bg-primary/10" : "bg-emerald-50 dark:bg-emerald-950/40"}`}>
                  <p className="whitespace-pre-wrap">{m.content || (files ? "Sent a picture" : "")}</p>
                  {files > 0 && <p className="mt-1 text-[11px] text-muted-foreground">{files} picture{files === 1 ? "" : "s"}: link the number to open {files === 1 ? "it" : "them"}.</p>}
                  <p className="mt-1 text-[10px] text-muted-foreground">
                    {format(new Date(m.created_at), "d MMM, h:mm a")}
                    {own && m.external_status === "failed" ? " · Failed to send" : ""}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
        {canLink && (
          <div className="flex justify-end border-t pt-3">
            <Button onClick={onLink}>Link to a customer</Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
