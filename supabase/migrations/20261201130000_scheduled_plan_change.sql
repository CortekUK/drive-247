-- feat-005 D9: a downgrade is booked for the end of the paid period. The
-- portal shows "Moving to <plan> on <date>" and the next bill at that plan,
-- so the booking is kept on the subscription row. Cleared when the switch
-- happens (subscription-webhook) or when the company changes plan again.
ALTER TABLE public.tenant_subscriptions
  ADD COLUMN IF NOT EXISTS scheduled_plan_name text,
  ADD COLUMN IF NOT EXISTS scheduled_plan_amount integer,
  ADD COLUMN IF NOT EXISTS scheduled_change_at timestamptz;

COMMENT ON COLUMN public.tenant_subscriptions.scheduled_plan_name IS 'Plan the subscription moves to at scheduled_change_at (a booked downgrade); null when none.';
COMMENT ON COLUMN public.tenant_subscriptions.scheduled_plan_amount IS 'List price in minor units of scheduled_plan_name.';
COMMENT ON COLUMN public.tenant_subscriptions.scheduled_change_at IS 'When the booked plan change takes effect (end of the paid period).';
