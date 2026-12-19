'use client';

/**
 * feat-003 (companies on the v2 portal): the documents page's identity step as the Didit check.
 *
 * In place of photographing the licence here, the renter presses one button and goes to our own check
 * page (/id/<token>) on this booking site: who is asking, the consent, then Didit, then back here. The
 * step counts as done once the check comes back Verified or Needs a look (the server says so through
 * `identityStatus`). Trax speaks, first person, no emojis.
 */

import { useState } from 'react';
import { Loader2, ScanFace } from 'lucide-react-nw';

import { Button } from '@nw/components/ui/button';
import { useStartBookingVerificationV2 } from '@nw/hooks/use-booking-documents';
import type { BookingDocumentsSession } from '@nw/hooks/use-booking-documents';
import { StatusChip } from '@nw/portal-v2/status-chip';
import { ProblemBox, StepCard } from './documents-shared';

export function DiditIdentityStep({ token, session, stepLabel }: {
  token: string;
  session: BookingDocumentsSession;
  stepLabel: string;
}) {
  const start = useStartBookingVerificationV2();
  const [problem, setProblem] = useState<string | null>(null);
  const status = session.verificationV2.status;
  const standing = session.verificationV2.standing;
  const failed = status === 'failed';
  const running = status === 'link_sent' || status === 'in_progress';
  // spec 13.5: verified before, but the licence on file has run out (or has no expiry): a fresh check.
  const expired = standing === 'licence_expired' || standing === 'expiry_unknown';

  const go = async () => {
    setProblem(null);
    try {
      const { link } = await start.mutateAsync({ token });
      // Come back to this page afterwards (the check page shows a "Back to your booking" button).
      const back = `${window.location.pathname}${window.location.search}`;
      window.location.href = `${link}?return=${encodeURIComponent(back)}`;
    } catch (e) {
      setProblem((e as Error).message);
    }
  };

  return (
    <StepCard
      icon={ScanFace}
      tone={failed ? 'danger' : 'info'}
      title="Check your driver’s license"
      description={`${stepLabel}. About a minute on your phone: a photo of the front and back of your license, and a short selfie.`}
      chip={running ? <StatusChip tone="warning">In progress</StatusChip> : failed ? <StatusChip tone="danger">Try again</StatusChip> : expired ? <StatusChip tone="warning">License expired</StatusChip> : undefined}
    >
      <div className="flex flex-col gap-3">
        {expired && (
          <p className="text-[14px] text-pv-fg">
            {standing === 'licence_expired'
              ? 'The license I have on file for you has expired. Please check your current license.'
              : 'I do not have an expiry date for your license. Please check it again.'}
          </p>
        )}
        {failed && (
          <p className="text-[14px] text-pv-fg">
            I could not verify your license last time. Check it is your own, valid license and try again.
          </p>
        )}
        {running && (
          <p className="text-[14px] text-pv-muted-fg">
            You have started the check. Carry on where you stopped, or refresh this page once you have finished.
          </p>
        )}
        <Button size="lg" onClick={() => void go()} disabled={start.isPending}>
          {start.isPending ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
          {running ? 'Carry on with the check' : failed || expired ? 'Check my license again' : 'Check my license'}
        </Button>
        {problem && <ProblemBox message={problem} />}
      </div>
    </StepCard>
  );
}
