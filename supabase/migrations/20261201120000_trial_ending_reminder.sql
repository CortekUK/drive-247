-- Bryan's document, item 8 (feat-010): the trial-ending reminder.
--
-- The renewal countdown (3, 2 and 1 days before the next payment) already ran for trials too, with
-- payment wording ("left to pay your subscription"). A company on its free trial now gets its own
-- emails instead: the trial end date, plan, price, and how to change plan or cancel. Sent from
-- support@drive-247.com (the runner's DRIVE247_SENDER), so replies reach Bryan.
--
--   on_trial       sent only while the company is on its free trial
--   not_on_trial   sent only once the company is past its trial (the existing payment reminders)

alter table public.customer_management_steps drop constraint if exists customer_management_steps_send_if_check;
alter table public.customer_management_steps add constraint customer_management_steps_send_if_check
  check (send_if in ('stripe_not_connected', 'bonzah_form_not_submitted', 'stripe_connected', 'bonzah_active', 'on_trial', 'not_on_trial'));

update public.customer_management_steps set send_if = 'not_on_trial'
 where automation = 'renewal' and step_key in ('renewal_3_days_before', 'renewal_2_days_before', 'renewal_1_day_before') and send_if is null;

insert into public.customer_management_steps (automation, step_key, label, offset_days, subject, body_html, enabled, sort_order, send_if)
select 'renewal', v.step_key, v.label, v.offset_days, 'Your Drive247 free trial ends in {{days_until_renewal_text}}', b.body, true, v.sort_order, 'on_trial'
from (values ('trial_3_days_before_end', 'Trial ends in 3 days', 3, 5),
             ('trial_2_days_before_end', 'Trial ends in 2 days', 2, 15),
             ('trial_1_day_before_end',  'Trial ends tomorrow',  1, 25)) as v(step_key, label, offset_days, sort_order)
cross join (select E'Hi {{tenant_admin_name}},\n\nYour Drive247 free trial ends in {{days_until_renewal_text}}, on {{trial_end_date}}.\n\n- Plan: {{plan_name}}\n- Price: {{plan_amount}} per {{plan_interval}}\n- First payment: {{trial_end_date}}\n\nThe card you added will be charged automatically on that date. There is nothing you need to do to keep your account.\n\nTo change your plan or cancel before then, open Subscription in your portal: {{billing_url}}\n\nQuestions? Just reply to this email.\n\nThe Drive247 team' as body) b
where not exists (select 1 from public.customer_management_steps s where s.automation = 'renewal' and s.step_key = v.step_key);
