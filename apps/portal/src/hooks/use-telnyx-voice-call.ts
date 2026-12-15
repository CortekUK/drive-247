'use client';

// feat-023: the browser phone for a v2 company, on Telnyx WebRTC.
//
// Returns exactly what the Twilio browser phone (use-voice-call.ts) returns, so
// the call bar, the inbox call button and the rental rail work unchanged;
// `useVoiceCall()` picks this one for companies on Telnyx.
//
//   Twilio Voice SDK             → Telnyx WebRTC (@telnyx/webrtc)
//   Device(token) + register()   → new TelnyxRTC({ login_token }) + connect()
//   device 'incoming'            → 'telnyx.notification' callUpdate, inbound, ringing
//   device.connect({To})         → client.newCall({ destinationNumber, callerNumber })
//   call.accept/reject/disconnect→ call.answer() / call.hangup()
//   call.mute(bool)              → call.muteAudio() / unmuteAudio()
//   tokenWillExpire              → warning TOKEN_EXPIRING_SOON → client.login(new token)
//
// Calls out are dialled to the company's TeXML SIP address
// (sip:+1XXXXXXXXXX@<sub>.sip.telnyx.com) so they pass through telnyx-voice,
// which logs them, records them when recording is on, and shows the business
// number. When the server says outboundRoute = 'direct', the browser dials the
// number itself and the call is logged through manage-telnyx-voice.

import { useState, useRef, useCallback, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useTenant } from '@/contexts/TenantContext';
import { useTwilioVoice } from '@/hooks/use-twilio-voice';
import type { CallStatus, VoiceCallState } from '@/hooks/use-voice-call';

type TokenInfo = {
  token: string;
  identity: string;
  outboundRoute: 'texml' | 'direct';
  sipDomain: string | null;
  callerNumber: string | null;
};

const REFRESH_MS = 23 * 60 * 60 * 1000; // tokens live 24h

function digits(n: string | null | undefined) {
  return String(n ?? '').replace(/[^\d]/g, '');
}

/** `active: false` = mounted but idle: never logs the browser phone in (the company is on Twilio). */
export function useTelnyxVoiceCall(active = true) {
  const { tenant } = useTenant();
  const { getToken, status: voiceStatus } = useTwilioVoice();
  const clientRef = useRef<any>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const infoRef = useRef<TokenInfo | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const refreshRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeIdRef = useRef<string | null>(null);
  const [isReady, setIsReady] = useState(false);

  const [callState, setCallState] = useState<VoiceCallState>({
    status: 'idle',
    duration: 0,
    isMuted: false,
    isOnHold: false,
    activeCall: null,
    incomingCall: null,
    callerNumber: null,
  });

  const startTimer = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    const start = Date.now();
    timerRef.current = setInterval(() => {
      setCallState((prev) => ({ ...prev, duration: Math.floor((Date.now() - start) / 1000) }));
    }, 1000);
  }, []);

  const stopTimer = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const endedThenIdle = useCallback(() => {
    stopTimer();
    activeIdRef.current = null;
    setCallState((prev) => ({ ...prev, status: 'ended', activeCall: null, isMuted: false, isOnHold: false }));
    setTimeout(() => {
      setCallState((prev) => (prev.status === 'ended' ? { ...prev, status: 'idle', duration: 0, callerNumber: null } : prev));
    }, 3000);
  }, [stopTimer]);

  const fetchToken = useCallback(async (): Promise<TokenInfo | null> => {
    const r = await getToken.mutateAsync();
    if (!r?.token) return null;
    const info: TokenInfo = {
      token: r.token,
      identity: r.identity,
      outboundRoute: r.outboundRoute === 'direct' ? 'direct' : 'texml',
      sipDomain: r.sipDomain ?? null,
      callerNumber: r.callerNumber ?? null,
    };
    infoRef.current = info;
    return info;
  }, [getToken]);

  /** In "show business line" mode the browser sees the business number; ask who is really calling. */
  const resolveCaller = useCallback(
    async (shown: string): Promise<string> => {
      const business = infoRef.current?.callerNumber;
      if (!business || digits(shown) !== digits(business) || !digits(shown)) return shown || 'Unknown';
      try {
        const { data } = await supabase.functions.invoke('manage-telnyx-voice', {
          body: { action: 'ringing-caller', tenantId: tenant?.id },
        });
        return (data as { from?: string | null })?.from || 'Unknown';
      } catch {
        return 'Unknown';
      }
    },
    [tenant?.id],
  );

  const onNotification = useCallback(
    async (n: any) => {
      if (n?.type !== 'callUpdate' || !n.call) return;
      const call = n.call;
      const state: string = call.state;

      if (call.direction === 'inbound' && state === 'ringing' && activeIdRef.current !== call.id) {
        const shown = call.options?.remoteCallerNumber || call.options?.callerNumber || '';
        const from = await resolveCaller(shown);
        setCallState((prev) => ({ ...prev, incomingCall: { from, callInstance: call } }));
        return;
      }

      // The caller gave up before anyone answered.
      if (call.direction === 'inbound' && activeIdRef.current !== call.id && (state === 'hangup' || state === 'destroy')) {
        setCallState((prev) => (prev.incomingCall?.callInstance?.id === call.id ? { ...prev, incomingCall: null } : prev));
        return;
      }

      if (activeIdRef.current !== call.id) return;
      if (state === 'ringing' || state === 'early') {
        setCallState((prev) => (prev.status === 'connected' ? prev : { ...prev, status: 'ringing' as CallStatus }));
      } else if (state === 'active') {
        setCallState((prev) => {
          if (prev.status !== 'connected') startTimer();
          return { ...prev, status: 'connected' };
        });
      } else if (state === 'hangup' || state === 'destroy') {
        endedThenIdle();
      }
    },
    [resolveCaller, startTimer, endedThenIdle],
  );

  const initializeDevice = useCallback(async () => {
    try {
      const info = await fetchToken();
      if (!info) {
        console.error('[TelnyxCall] No token received');
        return null;
      }
      const { TelnyxRTC } = await import('@telnyx/webrtc');

      if (clientRef.current) {
        try {
          clientRef.current.disconnect();
        } catch {
          /* already gone */
        }
      }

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
        const t = setTimeout(() => reject(new Error('Telnyx did not log the browser phone in')), 20000);
        client.on('telnyx.ready', () => {
          clearTimeout(t);
          resolve();
        });
        client.on('telnyx.error', (e: any) => {
          console.error('[TelnyxCall] client error:', e);
        });
        client.on('telnyx.notification', (n: any) => void onNotification(n));
        client.on('telnyx.warning', async (w: any) => {
          const text = JSON.stringify(w ?? {});
          if (text.includes('TOKEN_EXPIRING') || text.includes('34001')) {
            try {
              const fresh = await fetchToken();
              if (fresh) await client.login({ creds: { login_token: fresh.token } });
            } catch (err) {
              console.error('[TelnyxCall] token refresh failed:', err);
            }
          }
        });
        client.connect();
      });

      clientRef.current = client;
      setIsReady(true);

      if (refreshRef.current) clearTimeout(refreshRef.current);
      refreshRef.current = setTimeout(async () => {
        try {
          const fresh = await fetchToken();
          if (fresh && clientRef.current) await clientRef.current.login({ creds: { login_token: fresh.token } });
        } catch (err) {
          console.error('[TelnyxCall] scheduled token refresh failed:', err);
        }
      }, REFRESH_MS);

      return client;
    } catch (err) {
      console.error('[TelnyxCall] Failed to start the browser phone:', err);
      setIsReady(false);
      return null;
    }
  }, [fetchToken, onNotification]);

  const makeCall = useCallback(
    async (phoneNumber: string) => {
      if (callState.status !== 'idle') return;
      setCallState((prev) => ({ ...prev, status: 'connecting', duration: 0, callerNumber: phoneNumber, isMuted: false, isOnHold: false }));
      try {
        let client = clientRef.current;
        if (!client) client = await initializeDevice();
        const info = infoRef.current;
        if (!client || !info) {
          setCallState((prev) => ({ ...prev, status: 'idle', callerNumber: null }));
          return;
        }
        // A bare 10-digit number is a US/Canada number.
        const d = digits(phoneNumber);
        const e164 = !phoneNumber.trim().startsWith('+') && d.length === 10 ? `+1${d}` : `+${d}`;
        const viaTexml = info.outboundRoute === 'texml' && !!info.sipDomain;
        if (viaTexml) {
          // The server dials out only for a call a signed-in staff member recorded first.
          const { error } = await supabase.functions.invoke('manage-telnyx-voice', {
            body: { action: 'log-outbound', tenantId: tenant?.id, to: e164, pending: true },
          });
          if (error) throw error;
        }
        const call = client.newCall({
          destinationNumber: viaTexml ? `sip:${e164}@${info.sipDomain}` : e164,
          callerNumber: info.callerNumber ?? undefined,
          audio: true,
          video: false,
        });
        activeIdRef.current = call.id;
        setCallState((prev) => ({ ...prev, activeCall: call }));
        if (!viaTexml) {
          void supabase.functions.invoke('manage-telnyx-voice', {
            body: { action: 'log-outbound', tenantId: tenant?.id, to: e164, callId: call.id },
          });
        }
      } catch (err) {
        console.error('[TelnyxCall] makeCall error:', err);
        activeIdRef.current = null;
        setCallState((prev) => ({ ...prev, status: 'idle', callerNumber: null }));
      }
    },
    [callState.status, initializeDevice, tenant?.id],
  );

  const endCall = useCallback(() => {
    callState.activeCall?.hangup?.();
  }, [callState.activeCall]);

  const toggleMute = useCallback(() => {
    const call = callState.activeCall;
    if (!call) return;
    const next = !callState.isMuted;
    if (next) call.muteAudio();
    else call.unmuteAudio();
    setCallState((prev) => ({ ...prev, isMuted: next }));
  }, [callState.activeCall, callState.isMuted]);

  // Same as Twilio's: hold is a local mute, so the bar behaves identically.
  const toggleHold = useCallback(() => {
    const call = callState.activeCall;
    if (!call) return;
    const next = !callState.isOnHold;
    if (next) call.muteAudio();
    else if (!callState.isMuted) call.unmuteAudio();
    setCallState((prev) => ({ ...prev, isOnHold: next, isMuted: next ? true : prev.isMuted }));
  }, [callState.activeCall, callState.isOnHold, callState.isMuted]);

  const acceptCall = useCallback(() => {
    const incoming = callState.incomingCall;
    if (!incoming) return;
    const call = incoming.callInstance;
    activeIdRef.current = call.id;
    void call.answer({ video: false });
    setCallState((prev) => ({
      ...prev,
      status: 'connecting',
      activeCall: call,
      callerNumber: prev.incomingCall?.from || null,
      incomingCall: null,
      duration: 0,
      isMuted: false,
      isOnHold: false,
    }));
  }, [callState.incomingCall]);

  const rejectCall = useCallback(() => {
    const incoming = callState.incomingCall;
    if (!incoming) return;
    void incoming.callInstance.hangup();
    setCallState((prev) => ({ ...prev, incomingCall: null }));
  }, [callState.incomingCall]);

  // Log the browser phone in as soon as calling is on, so incoming calls ring.
  const startedRef = useRef(false);
  useEffect(() => {
    if (active && voiceStatus?.isEnabled && !clientRef.current && !startedRef.current) {
      startedRef.current = true;
      initializeDevice().then((c) => {
        if (!c) startedRef.current = false;
      });
    }
  }, [active, voiceStatus?.isEnabled, initializeDevice]);

  useEffect(() => {
    return () => {
      stopTimer();
      if (refreshRef.current) clearTimeout(refreshRef.current);
      try {
        clientRef.current?.disconnect();
      } catch {
        /* already gone */
      }
      clientRef.current = null;
      audioRef.current?.remove();
      audioRef.current = null;
    };
  }, [stopTimer]);

  return {
    ...callState,
    makeCall,
    endCall,
    toggleMute,
    toggleHold,
    acceptCall,
    rejectCall,
    initializeDevice,
    isDeviceReady: isReady,
  };
}
