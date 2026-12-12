'use client';

import { create } from 'zustand';
import type { useVoiceCall } from '@/hooks/use-voice-call';

type VoiceCall = ReturnType<typeof useVoiceCall>;

const useStore = create<{ call: VoiceCall | null }>(() => ({ call: null }));

/** Called only by GlobalVoiceCallProvider, which owns the one browser phone. */
export const publishVoiceCall = (call: VoiceCall | null) => useStore.setState({ call });

/**
 * The portal's one browser phone, for any screen that starts a call.
 *
 * Never call useVoiceCall() in a screen: each one logs in another phone with the
 * same staff login, and an incoming call can then ring the copy that shows
 * nothing. The call box itself is drawn once, by GlobalVoiceCallProvider.
 */
export function useSharedVoiceCall() {
  const call = useStore((s) => s.call);
  return {
    status: call?.status ?? ('idle' as const),
    makeCall: (phone: string) => call?.makeCall(phone),
  };
}
