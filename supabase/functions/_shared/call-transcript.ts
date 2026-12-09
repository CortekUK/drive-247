/**
 * feat-023: transcript + AI summary for a recorded call, shared by the Telnyx
 * voice handler. Same steps, prompt and cost logging as process-call-recording
 * (v1, Twilio), which is left untouched:
 *   Whisper transcript → GPT summary + action items → call_logs, and the
 *   voice chat message gets has_transcript = true.
 */
import { chatCompletion, logExternalUsage } from './openai.ts';

// deno-lint-ignore no-explicit-any
type ServiceClient = any;

export async function transcribeAndSummarise(
  supabase: ServiceClient,
  callLog: { id: string; tenant_id: string; channel_id: string | null; direction: string },
  callSid: string,
  audio: Blob,
  durationSec: number,
): Promise<void> {
  const key = Deno.env.get('OPENAI_API_KEY');
  if (!key) {
    console.error('[call-transcript] OPENAI_API_KEY not set, skipping transcription');
    return;
  }

  let transcript = '';
  const startedAt = Date.now();
  try {
    const form = new FormData();
    form.append('file', audio, 'recording.mp3');
    form.append('model', 'whisper-1');
    form.append('response_format', 'text');
    const res = await fetch('https://api.openai.com/v1/audio/transcriptions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}` },
      body: form,
    });
    if (!res.ok) {
      const errText = await res.text();
      await logExternalUsage({
        context: { functionName: 'telnyx-voice', tenantId: callLog.tenant_id },
        endpoint: 'audio/transcriptions',
        model: 'whisper-1',
        promptTokens: 0,
        completionTokens: 0,
        totalTokens: 0,
        status: 'error',
        durationMs: Date.now() - startedAt,
        errorMessage: `${res.status}: ${errText.slice(0, 500)}`,
      });
      throw new Error(`Whisper API error: ${res.status}`);
    }
    transcript = (await res.text()).trim();
    await logExternalUsage({
      context: { functionName: 'telnyx-voice', tenantId: callLog.tenant_id, metadata: { call_log_id: callLog.id } },
      endpoint: 'audio/transcriptions',
      model: 'whisper-1',
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
      status: 'success',
      durationMs: Date.now() - startedAt,
      costOverride: (durationSec / 60) * 0.006,
    });
  } catch (e) {
    console.error('[call-transcript] transcription failed:', e instanceof Error ? e.message : e);
    await supabase.from('call_logs').update({ transcript: '[Transcription failed]' }).eq('id', callLog.id);
    return;
  }

  if (!transcript || transcript.length < 5) {
    await supabase.from('call_logs').update({ transcript: transcript || '[No speech detected]' }).eq('id', callLog.id);
    return;
  }

  let aiSummary = '';
  let aiActionItems: string[] = [];
  try {
    const directionLabel = callLog.direction === 'inbound' ? 'inbound (customer called)' : 'outbound (staff called customer)';
    const result = await chatCompletion(
      [
        {
          role: 'system',
          content: `You are a call summary assistant for a car rental business. Analyze the call transcript and provide:
1. A concise summary (2-3 sentences) of what was discussed
2. A list of action items that need follow-up

Respond in JSON format:
{
  "summary": "...",
  "action_items": ["item 1", "item 2"]
}

If there are no action items, return an empty array. Be specific and actionable. Focus on rental-related details: vehicle info, dates, payments, extensions, issues, etc.`,
        },
        {
          role: 'user',
          content: `This was a ${directionLabel} call lasting ${Math.floor(durationSec / 60)}m ${durationSec % 60}s.

Transcript:
${transcript}`,
        },
      ],
      { temperature: 0.3, max_tokens: 512 },
      { functionName: 'telnyx-voice', tenantId: callLog.tenant_id, metadata: { call_log_id: callLog.id, duration_sec: durationSec } },
    );
    const content = result.choices?.[0]?.message?.content || '';
    try {
      const m = content.match(/\{[\s\S]*\}/);
      if (m) {
        const parsed = JSON.parse(m[0]);
        aiSummary = parsed.summary || '';
        aiActionItems = Array.isArray(parsed.action_items) ? parsed.action_items : [];
      }
    } catch (_) {
      aiSummary = content;
    }
  } catch (e) {
    console.error('[call-transcript] summary failed:', e instanceof Error ? e.message : e);
  }

  await supabase
    .from('call_logs')
    .update({
      transcript,
      ai_summary: aiSummary || null,
      ai_action_items: aiActionItems.length > 0 ? aiActionItems : null,
    })
    .eq('id', callLog.id);

  if (callLog.channel_id) {
    const { data: msg } = await supabase
      .from('chat_channel_messages')
      .select('id, metadata')
      .eq('channel_id', callLog.channel_id)
      .eq('channel', 'voice')
      .filter('metadata->>call_sid', 'eq', callSid)
      .maybeSingle();
    if (msg) {
      await supabase
        .from('chat_channel_messages')
        .update({ metadata: { ...((msg.metadata as Record<string, unknown>) || {}), has_transcript: true } })
        .eq('id', msg.id);
    }
  }
}
