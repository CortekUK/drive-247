// Bryan's document, item 8: which renewal emails a company gets. A company on its free trial gets the
// trial-ending emails (send_if 'on_trial'); a company past its trial gets the payment reminders
// ('not_on_trial'). A step with neither goes to both, as before. No imports: Vitest runs it
// (docs/application/feat-010-trial-ending-reminder/evals).

//
// feat-021 ("Skip for now"): a trial with NO card gets none of these. They say "the card you added
// will be charged", and that company has its own "Add card" emails (card-reminder-run).
export function renewalStepsFor<T extends { send_if?: string | null }>(
  steps: readonly T[],
  subscriptionStatus: string | null | undefined,
  cardOnFile: boolean | null = null,
): T[] {
  const onTrial = subscriptionStatus === "trialing";
  if (onTrial && cardOnFile === false) return [];
  return steps.filter((s) => (s.send_if === "on_trial" ? onTrial : s.send_if === "not_on_trial" ? !onTrial : true));
}
