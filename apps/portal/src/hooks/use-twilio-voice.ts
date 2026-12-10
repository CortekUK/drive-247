'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useTenant } from '@/contexts/TenantContext';
import { toast } from '@/hooks/use-toast';
import { useCommsProvider, type CommsProvider } from '@/lib/comms-provider';

export interface ForwardingUser {
  id: string;
  name: string | null;
  role: string;
  forwardingNumber: string | null;
}

export interface VoiceStatus {
  isEnabled: boolean;
  hasTwimlApp: boolean;
  twimlAppSid: string | null;
  hasApiKey: boolean;
  webhookConfigured: boolean;
  callForwardingEnabled: boolean;
  voicemailEnabled: boolean;
  voicemailGreetingUrl: string | null;
  forwardingNumber: string | null;
  forwardingUsers: ForwardingUser[];
  callRecordingEnabled: boolean;
  forwardingCallerIdMode: 'caller' | 'business_line';
  /** feat-023: 'telnyx' on the v2 portal, 'twilio' on v1. */
  provider: 'twilio' | 'telnyx';
}

/**
 * feat-023: a company calls through its own Telnyx account (manage-telnyx-voice);
 * one still on its old Twilio connection through Twilio (manage-twilio-voice)
 * until it connects Telnyx. Both take the same actions and answer in the same shapes.
 */
export function voiceFunctionName(provider: CommsProvider) {
  return provider === 'twilio' ? 'manage-twilio-voice' : 'manage-telnyx-voice';
}

async function invokeManageVoice(fn: string, action: string, params: Record<string, any> = {}) {
  const { data, error } = await supabase.functions.invoke(fn, {
    body: { action, ...params },
  });
  if (error) {
    // Extract detailed error from response body if available
    if ('context' in error && (error as any).context?.body) {
      try {
        const body = await (error as any).context.body.getReader().read();
        const text = new TextDecoder().decode(body.value);
        const parsed = JSON.parse(text);
        if (parsed?.error) throw new Error(parsed.error);
      } catch (parseErr: any) {
        if (parseErr?.message && parseErr.message !== error.message) throw parseErr;
      }
    }
    throw error;
  }
  if (data?.error) throw new Error(data.error);
  return data;
}

export function useTwilioVoice() {
  const queryClient = useQueryClient();
  const { tenant, refetchTenant } = useTenant();
  const provider = useCommsProvider();

  const invoke = (action: string, params: Record<string, any> = {}) =>
    invokeManageVoice(voiceFunctionName(provider ?? 'telnyx'), action, { tenantId: tenant?.id, ...params });

  const invalidateStatus = () => {
    queryClient.invalidateQueries({ queryKey: ['twilio-voice-status'] });
    refetchTenant();
  };

  const statusQuery = useQuery({
    queryKey: ['twilio-voice-status', tenant?.id, provider],
    queryFn: async () => {
      const data = await invoke('get-status');
      return {
        isEnabled: data.voiceEnabled ?? false,
        hasTwimlApp: !!data.twimlAppSid,
        twimlAppSid: data.twimlAppSid ?? null,
        hasApiKey: data.apiKeyConfigured ?? false,
        webhookConfigured: data.webhookConfigured ?? false,
        callForwardingEnabled: data.callForwardingEnabled ?? false,
        voicemailEnabled: data.voicemailEnabled ?? false,
        voicemailGreetingUrl: data.voicemailGreetingUrl ?? null,
        forwardingNumber: data.forwardingNumber ?? null,
        forwardingUsers: data.forwardingUsers ?? [],
        callRecordingEnabled: data.callRecordingEnabled ?? false,
        forwardingCallerIdMode: (data.forwardingCallerIdMode as 'caller' | 'business_line') ?? 'caller',
        provider: data.provider === 'telnyx' ? 'telnyx' : 'twilio',
      } as VoiceStatus;
    },
    enabled: !!tenant?.id && !!provider,
    staleTime: 0,
  });

  const setup = useMutation({
    mutationFn: () => invoke('setup'),
    onSuccess: () => {
      invalidateStatus();
      toast({
        title: 'Voice Calling Enabled',
        description: 'Browser-based calling is now set up and ready to use.',
      });
    },
    onError: (err: any) => {
      toast({ title: 'Error', description: err.message, variant: 'destructive' });
    },
  });

  const disable = useMutation({
    mutationFn: () => invoke('disable'),
    onSuccess: () => {
      invalidateStatus();
      toast({
        title: 'Voice Calling Disabled',
        description: 'Browser-based calling has been disabled.',
      });
    },
    onError: (err: any) => {
      toast({ title: 'Error', description: err.message, variant: 'destructive' });
    },
  });

  const getToken = useMutation({
    mutationFn: () => invoke('get-token'),
    onError: (err: any) => {
      toast({ title: 'Error', description: err.message, variant: 'destructive' });
    },
  });

  const updateForwarding = useMutation({
    mutationFn: (params: {
      callForwardingEnabled?: boolean;
      voicemailEnabled?: boolean;
      voicemailGreetingUrl?: string | null;
      forwardingNumber?: string | null;
      callRecordingEnabled?: boolean;
      forwardingCallerIdMode?: 'caller' | 'business_line';
    }) => invoke('update-forwarding', params),
    onSuccess: (_data, variables) => {
      invalidateStatus();
      if (typeof variables.callForwardingEnabled === 'boolean') {
        toast({
          title: variables.callForwardingEnabled ? 'Call Forwarding Enabled' : 'Call Forwarding Disabled',
          description: variables.callForwardingEnabled
            ? 'Inbound calls will now ring on team members\' phones too.'
            : 'Inbound calls will only ring in the browser.',
        });
      }
      if (typeof variables.voicemailEnabled === 'boolean') {
        toast({
          title: variables.voicemailEnabled ? 'Voicemail Enabled' : 'Voicemail Disabled',
          description: variables.voicemailEnabled
            ? 'Callers can leave a voicemail when no one answers.'
            : 'Voicemail has been turned off.',
        });
      }
    },
    onError: (err: any) => {
      toast({ title: 'Error', description: err.message, variant: 'destructive' });
    },
  });

  const setForwardingNumber = useMutation({
    mutationFn: (params: { userId: string; forwardingNumber: string | null }) =>
      invoke('set-forwarding-number', params),
    onSuccess: () => {
      invalidateStatus();
      toast({
        title: 'Forwarding Number Updated',
        description: 'The phone number has been saved.',
      });
    },
    onError: (err: any) => {
      toast({ title: 'Error', description: err.message, variant: 'destructive' });
    },
  });

  // Dev/testing: render the exact forwarding TwiML for a simulated inbound call
  // (no real call, no charges, no phone rings).
  const previewForwardCall = useMutation({
    mutationFn: (params: { fromNumber?: string; callerName?: string }) =>
      invoke('preview-forward-call', params),
    onError: (err: any) => {
      toast({ title: 'Preview failed', description: err.message, variant: 'destructive' });
    },
  });

  // Dev/testing: place a REAL call to the forwarding phone so it rings for real.
  const testForwardCall = useMutation({
    mutationFn: (params: { forwardingNumber?: string; callerName?: string; confirm: boolean }) =>
      invoke('test-forward-call', params),
    onSuccess: (data: any) => {
      toast({
        title: 'Test Call Placed',
        description: `Ringing ${data?.to ?? 'your phone'} now — answer to hear the announcement.`,
      });
    },
    onError: (err: any) => {
      toast({ title: 'Test call failed', description: err.message, variant: 'destructive' });
    },
  });

  return {
    status: statusQuery.data ?? null,
    isLoading: statusQuery.isLoading,
    isError: statusQuery.isError,
    setup,
    disable,
    getToken,
    updateForwarding,
    setForwardingNumber,
    previewForwardCall,
    testForwardCall,
    invalidateStatus,
  };
}
