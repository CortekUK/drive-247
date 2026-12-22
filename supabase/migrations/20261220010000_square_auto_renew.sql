-- Square connections renew themselves, for every company on Square.
--
-- Square's permission to take payments ends 30 days after it is given. The job
-- that renewed it was unscheduled on 2026-09-03, when no company used Square
-- (ops/cron-rollback-20260903.sql). Luxurious connected later, its permission ran
-- out on 2026-12-19, and 7 payment links failed until its staff reconnected.
--
-- Two jobs, so one failing does not take payments down:
--   square-auto-renew     hourly: renews anything with 7 days or less left
--   square-renewal-watch  daily:  5 days or less left means the first job is not
--                                 working, so try again and warn the company
--
-- Needs two rows in private.platform_config: functions_base_url and
-- public_anon_key (the public key, enough to pass the function's login check).
-- Without them nothing is called, and the daily check still warns.
--
-- Rollback:
--   select cron.unschedule('square-auto-renew');
--   select cron.unschedule('square-renewal-watch');
--   drop function public.square_renewal_watch();
--   drop function public.square_auto_renew();

create or replace function public.square_auto_renew()
returns integer
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_due integer;
  v_url text;
  v_key text;
begin
  select count(*) into v_due
    from public.square_connections
   where status = 'active'
     and (token_expires_at is null or token_expires_at < now() + interval '7 days');
  if v_due = 0 then return 0; end if;

  select value into v_url from private.platform_config where key = 'functions_base_url';
  select value into v_key from private.platform_config where key = 'public_anon_key';
  if v_url is null or v_key is null then
    raise warning 'square_auto_renew: % due, but platform_config is not filled in', v_due;
    return 0;
  end if;

  perform net.http_post(
    url := rtrim(v_url, '/') || '/refresh-square-tokens',
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_key),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
  return v_due;
end
$function$;

create or replace function public.square_renewal_watch()
returns integer
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_warned integer;
begin
  insert into public.reminders
    (rule_code, object_type, object_id, title, message, due_on, remind_on, severity, status, context, tenant_id)
  select 'SQUARE_CONNECTION_EXPIRING', 'Integration', c.tenant_id,
         'Reconnect Square to keep taking payments',
         'Your Square connection needs renewing. Please reconnect Square in Settings, under Payments, so payments keep working.',
         current_date, current_date, 'critical', 'pending',
         jsonb_build_object('provider', 'square', 'square_mode', c.square_mode, 'ends_at', c.token_expires_at),
         c.tenant_id
    from public.square_connections c
   where c.status = 'active'
     and c.square_mode = 'live'
     and c.token_expires_at < now() + interval '5 days'
     and not exists (
       select 1 from public.reminders r
        where r.rule_code = 'SQUARE_CONNECTION_EXPIRING'
          and r.tenant_id = c.tenant_id
          and r.status in ('pending', 'sent'))
  on conflict do nothing;
  get diagnostics v_warned = row_count;

  perform public.square_auto_renew();
  return v_warned;
end
$function$;

revoke all on function public.square_auto_renew() from public, anon, authenticated;
revoke all on function public.square_renewal_watch() from public, anon, authenticated;

select cron.unschedule(jobname) from cron.job
 where jobname in ('refresh-square-tokens', 'square-auto-renew', 'square-renewal-watch');

select cron.schedule('square-auto-renew', '23 * * * *', 'select public.square_auto_renew();');
select cron.schedule('square-renewal-watch', '40 13 * * *', 'select public.square_renewal_watch();');
