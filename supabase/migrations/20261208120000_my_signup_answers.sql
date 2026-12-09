-- The portal's first-run questions asked "How did you hear about Drive247?" and
-- "Where do you rent from?" again, though the signup had just asked both (QA of
-- Neema's 7 Dec changes, 8 Dec 2026). signup_attribution has RLS on and no
-- policies, so the portal cannot see those answers. This returns them for the
-- caller's own company only, so the wizard can skip what is already known.
--
-- Read-only. Returns nothing for a user with no company, or a company created
-- without a signup (staff-made tenants).

create or replace function public.my_signup_answers()
returns table (heard_about text, city_state text, fleet_size text)
language sql
stable
security definer
set search_path = public
as $$
  select sa.heard_about, sa.city_state, sa.fleet_size::text
  from public.signup_attribution sa
  where sa.tenant_id = public.get_user_tenant_id()
    and public.get_user_tenant_id() is not null
  order by sa.created_at desc
  limit 1;
$$;

revoke all on function public.my_signup_answers() from public, anon;
grant execute on function public.my_signup_answers() to authenticated;
