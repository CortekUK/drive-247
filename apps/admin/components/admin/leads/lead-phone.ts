'use client';

/**
 * The lead line's phone on the lead page (Ghulam, 22 Dec 2026).
 *
 * Two ways to talk, both from the line number (+1 512-543-9684), both recorded
 * and transcribed by the lead-voice edge function:
 *   computer  Telnyx WebRTC in this tab (headset or laptop mic). The browser
 *             dials the line's TeXML SIP address, so the call passes through
 *             lead-voice, which dials the lead only for a call recorded first
 *             (lead-contact "line_call").
 *   mobile    Telnyx rings Bryan's mobile first; when he answers it dials the
 *             lead. The page follows the call by asking "line_status".
 *
 * The portal's browser phone (apps/portal/src/hooks/use-telnyx-voice-call.ts)
 * is the model; this one is only the outgoing half.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { leadAction } from './lead-dialogs';

export type LinePhase = 'idle' | 'starting' | 'ringing' | 'connected' | 'ended';
export type LineMode = 'computer' | 'mobile';

export interface LineCall {
  phase: LinePhase;
  /** What the strip says: "Ringing your mobile…", "No answer", … */
  label: string;
  seconds: number;
  muted: boolean;
  callId: string | null;
  mode: LineMode;
  /** The lead picked up at some point (an outcome of "Talked" is likely). */
  answered: boolean;
}

const IDLE: LineCall = { phase: 'idle', label: '', seconds: 0, muted: false, callId: null, mode: 'computer', answered: false };

type Login = { token: string; sipDomain: string; callerNumber: string };

export function useLeadLine(leadName: string) {
  const [call, setCall] = useState<LineCall>(IDLE);
  const clientRef = useRef<any>(null);
  const rtcCallRef = useRef<any>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopTimers = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    if (pollRef.current) clearInterval(pollRef.current);
    timerRef.current = null;
    pollRef.current = null;
  }, []);

  const startClock = useCallback(() => {
    if (timerRef.current) return;
    const t0 = Date.now();
    timerRef.current = setInterval(() => setCall((c) => ({ ...c, seconds: Math.floor((Date.now() - t0) / 1000) })), 1000);
  }, []);

  const end = useCallback(
    (label: string) => {
      stopTimers();
      rtcCallRef.current = null;
      setCall((c) => (c.phase === 'idle' ? c : { ...c, phase: 'ended', label, muted: false }));
    },
    [stopTimers],
  );

  useEffect(
    () => () => {
      stopTimers();
      try {
        rtcCallRef.current?.hangup?.();
        clientRef.current?.disconnect?.();
      } catch {
        /* the tab is going */
      }
      audioRef.current?.remove();
    },
    [stopTimers],
  );

  /** Logs this tab into the line's browser phone (once). */
  const login = useCallback(async (): Promise<{ client: any; info: Login }> => {
    const r = await leadAction<Login>({ action: 'line_token' });
    if (!r.ok || !r.data.token) throw new Error(r.data.error ?? 'Could not sign in to the lead line');
    const info = r.data as Login;
    if (clientRef.current) return { client: clientRef.current, info };
    const { TelnyxRTC } = await import('@telnyx/webrtc');
    if (!audioRef.current) {
      const el = document.createElement('audio');
      el.autoplay = true;
      el.setAttribute('playsinline', 'true');
      el.style.display = 'none';
      document.body.appendChild(el);
      audioRef.current = el;
    }
    const client: any = new TelnyxRTC({ login_token: info.token } as any);
    client.remoteElement = audioRef.current;
    await new Promise<void>((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('The lead line did not answer. Check your internet and try again.')), 20000);
      client.on('telnyx.ready', () => {
        clearTimeout(t);
        resolve();
      });
      client.on('telnyx.error', (e: unknown) => console.error('[lead line]', e));
      client.on('telnyx.notification', (n: any) => {
        if (n?.type !== 'callUpdate' || !n.call || n.call.id !== rtcCallRef.current?.id) return;
        const state: string = n.call.state;
        if (state === 'ringing' || state === 'early' || state === 'trying' || state === 'requesting') {
          setCall((c) => (c.phase === 'connected' ? c : { ...c, phase: 'ringing', label: `Ringing ${leadName}…` }));
        } else if (state === 'active') {
          startClock();
          setCall((c) => ({ ...c, phase: 'connected', label: 'On the call', answered: true }));
        } else if (state === 'hangup' || state === 'destroy') {
          setCall((c) => {
            if (c.phase === 'ended' || c.phase === 'idle') return c;
            stopTimers();
            rtcCallRef.current = null;
            return { ...c, phase: 'ended', label: c.answered ? 'Call ended' : 'No answer', muted: false };
          });
        }
      });
      client.connect();
    });
    clientRef.current = client;
    return { client, info };
  }, [leadName, startClock, stopTimers]);

  /** Mobile calls: follow the call on the server. */
  const follow = useCallback(
    (callId: string) => {
      if (pollRef.current) clearInterval(pollRef.current);
      pollRef.current = setInterval(async () => {
        const r = await leadAction<{ call: { status: string; duration_sec: number | null } }>({ action: 'line_status', callId });
        const s = r.ok ? r.data.call.status : null;
        if (!s) return;
        if (s === 'dialing') setCall((c) => ({ ...c, phase: 'ringing', label: c.label.startsWith('Ringing your') ? c.label : `Connecting to ${leadName}…` }));
        else if (s === 'ringing') setCall((c) => ({ ...c, phase: 'ringing', label: `Ringing ${leadName}…` }));
        else if (s === 'answered') {
          startClock();
          setCall((c) => ({ ...c, phase: 'connected', label: 'On the call (on your mobile)', answered: true }));
        } else if (s === 'completed') end('Call ended');
        else if (s === 'no_answer' || s === 'missed') end('No answer');
        else if (s === 'busy') end('Line busy');
        else if (s === 'failed') end('The call did not go through');
      }, 2000);
    },
    [end, leadName, startClock],
  );

  const start = useCallback(
    async (leadId: string, mode: LineMode, mobile: string): Promise<string | null> => {
      setCall({ ...IDLE, phase: 'starting', mode, label: mode === 'mobile' ? 'Ringing your mobile…' : 'Connecting…' });
      try {
        // The browser phone first, so the call is not recorded on the server
        // and then never placed because the microphone or login failed.
        let rtc: { client: any; info: Login } | null = null;
        if (mode === 'computer') {
          await navigator.mediaDevices.getUserMedia({ audio: true }).then((s) => s.getTracks().forEach((t) => t.stop()));
          rtc = await login();
        }
        const r = await leadAction<{ callId: string; dial: string; callerNumber: string }>({
          action: 'line_call',
          leadId,
          mode: mode === 'mobile' ? 'mobile' : 'browser',
          mobile,
        });
        if (!r.ok) throw new Error(r.data.error ?? 'The call did not start');
        setCall((c) => ({ ...c, callId: r.data.callId }));
        if (mode === 'mobile') {
          follow(r.data.callId);
          return null;
        }
        const c = rtc!.client.newCall({ destinationNumber: r.data.dial, callerNumber: r.data.callerNumber, audio: true, video: false });
        rtcCallRef.current = c;
        return null;
      } catch (e) {
        const msg =
          e instanceof DOMException && (e.name === 'NotAllowedError' || e.name === 'SecurityError')
            ? 'Allow the microphone for this site to call from the computer'
            : e instanceof Error
              ? e.message
              : 'The call did not start';
        stopTimers();
        setCall(IDLE);
        return msg;
      }
    },
    [follow, login, stopTimers],
  );

  const hangUp = useCallback(() => {
    try {
      rtcCallRef.current?.hangup?.();
    } catch {
      /* already gone */
    }
    if (call.mode === 'mobile') end('Hang up on your mobile to end the call');
  }, [call.mode, end]);

  const toggleMute = useCallback(() => {
    const c = rtcCallRef.current;
    if (!c) return;
    setCall((s) => {
      if (s.muted) c.unmuteAudio();
      else c.muteAudio();
      return { ...s, muted: !s.muted };
    });
  }, []);

  const reset = useCallback(() => {
    stopTimers();
    setCall(IDLE);
  }, [stopTimers]);

  return { call, start, hangUp, toggleMute, reset };
}

export function clock(s: number) {
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
