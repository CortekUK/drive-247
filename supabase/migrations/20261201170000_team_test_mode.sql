-- feat-016 · A test mode for the team (Bryan's document, item 9).
--
-- Team members testing the live signup were creating live trials on real cards. A signup whose email
-- matches the team list is now locked to Stripe TEST mode at account creation (signup-begin /
-- signup-begin-oauth), so no real card is charged and the company is created as tenant_type 'test',
-- which every report (health, newsletter, milestones) already leaves out. The Signups list marks them.
-- A rule is either '@domain' (every address there) or one full address.

create table if not exists public.team_email_rules (
  id uuid primary key default gen_random_uuid(),
  pattern text not null unique check (pattern = lower(pattern) and (pattern ~ '^@[a-z0-9.-]+\.[a-z]{2,}$' or pattern ~ '^[^@\s]+@[a-z0-9.-]+\.[a-z]{2,}$')),
  note text,
  created_at timestamptz not null default now()
);
alter table public.team_email_rules enable row level security;
drop policy if exists "super admins manage team rules" on public.team_email_rules;
create policy "super admins manage team rules" on public.team_email_rules
  for all to authenticated using (public.is_super_admin()) with check (public.is_super_admin());

insert into public.team_email_rules (pattern, note) values
  ('@cortek.uk', 'Cortek team'), ('@cortek.io', 'Cortek team'), ('@drive-247.com', 'Drive247 team')
on conflict (pattern) do nothing;

create or replace function public.is_team_email(p_email text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from public.team_email_rules r
    where lower(trim(p_email)) = r.pattern
       or (r.pattern like '@%' and lower(trim(p_email)) like '%' || r.pattern)
  );
$$;
revoke all on function public.is_team_email(text) from public, anon;
grant execute on function public.is_team_email(text) to authenticated, service_role;
