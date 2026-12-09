'use client';

/**
 * feat-023: Settings → Messaging for a company on Telnyx (every new connection,
 * and every company once it moves off Twilio). It hosts the same Telnyx
 * Messages and Telnyx Calling screens the v2 Integrations board uses, so both
 * portals connect, test and manage Telnyx the same way.
 *
 * `MoveToTelnyxCard` is shown above the old Twilio screens to a company still on
 * Twilio. Connecting Telnyx there switches the company over: the Twilio
 * connection is forgotten (the Twilio account itself is untouched) and calling
 * is turned on again on Telnyx.
 */
import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight } from 'lucide-react';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { toast } from '@/hooks/use-toast';
import { useTenant } from '@/contexts/TenantContext';
import TelnyxMessagesPanel from '@/app/(dashboard)/integrations/_panels/twilio-messages';
import TelnyxCallingPanel from '@/app/(dashboard)/integrations/_panels/twilio-calling';
import { TelnyxNumberFlow, prettyNumber } from '@/app/(dashboard)/integrations/_panels/twilio-setup';

const noop = () => {};

export function TelnyxCommunicationSettings({ onBack }: { onBack?: () => void }) {
  const { tenant } = useTenant();
  if (!tenant) return null;
  const panelTenant = { ...tenant, id: tenant.id, slug: tenant.slug };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        {onBack && (
          <Button variant="ghost" size="icon" onClick={onBack} className="h-9 w-9 shrink-0">
            <ArrowLeft className="h-5 w-5" />
          </Button>
        )}
        <div>
          <h3 className="text-lg font-semibold text-foreground">Texts and calls</h3>
          <p className="text-sm text-muted-foreground">
            Your own Telnyx account and number. Telnyx bills you directly for the number, texts and calls.
          </p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Telnyx Messages</CardTitle>
          <CardDescription>Booking texts, reminders and two-way chat with customers.</CardDescription>
        </CardHeader>
        <CardContent>
          <TelnyxMessagesPanel tenant={panelTenant} onClose={noop} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Telnyx Calling</CardTitle>
          <CardDescription>Calls in the browser, forwarding, voicemail and recordings.</CardDescription>
        </CardHeader>
        <CardContent>
          <TelnyxCallingPanel tenant={panelTenant} onClose={noop} />
        </CardContent>
      </Card>
    </div>
  );
}

export function MoveToTelnyxCard() {
  const { tenant, refetchTenant } = useTenant();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  if (!tenant) return null;

  return (
    <Card className="border-primary/40">
      <CardHeader>
        <CardTitle>Move to Telnyx</CardTitle>
        <CardDescription>
          Drive247 now sends texts and calls through Telnyx. Your Twilio connection keeps working until you move.
          Once you connect Telnyx, texts go out from your Telnyx number and Twilio is no longer used. If you use
          calling, turn it on again afterwards on the Telnyx Calling screen. To keep your current number, move it to
          Telnyx first (in Telnyx: Numbers → Port Numbers).
        </CardDescription>
      </CardHeader>
      <CardContent>
        {open ? (
          <TelnyxNumberFlow
            tenant={{ ...tenant, id: tenant.id, slug: tenant.slug }}
            need="sms"
            onBack={() => setOpen(false)}
            onConnected={async (phoneNumber) => {
              await Promise.all([qc.invalidateQueries({ queryKey: ['comms-provider'] }), refetchTenant()]);
              toast({ title: 'Moved to Telnyx', description: `Texts now go out from ${prettyNumber(phoneNumber)}.` });
            }}
          />
        ) : (
          <Button onClick={() => setOpen(true)}>
            Connect Telnyx <ArrowRight className="ml-2 h-4 w-4" />
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
