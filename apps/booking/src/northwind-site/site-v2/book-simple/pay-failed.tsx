import { StepNotice } from "../book/steps/step-shell";

/** The card form could not be opened. `reason` is the server's own words, when it gave any. */
export function CardFormFailed({ reason }: { reason?: string }) {
  return (
    <StepNotice
      title="We couldn't open the card form"
      body={reason ?? "Nothing has been charged. Check your connection and try again."}
      action={{ label: "Try again", onClick: () => window.location.reload() }}
    />
  );
}
