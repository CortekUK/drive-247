-- feat-013 · Booking-site SEO: vehicle SEO fields and local pages (Bryan's document, item 2).

-- 1. Each car's own search fields. Empty means "use the automatic ones" (built from make, model,
--    year, city and price by the booking site and pre-filled in the portal).
alter table public.vehicles
  add column if not exists seo_title text,
  add column if not exists seo_description text,
  add column if not exists seo_keywords text;

-- 2. Local pages: one page per city, zip code or airport the company serves, shown in the site's
--    footer and sitemap at /car-rental/<slug>.
create table if not exists public.tenant_local_pages (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  kind text not null check (kind in ('city', 'zip', 'airport')),
  name text not null check (length(trim(name)) between 2 and 80),
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 80),
  meta_title text,
  meta_description text,
  meta_keywords text,
  body text not null default '',
  published boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, slug)
);
create index if not exists tenant_local_pages_tenant on public.tenant_local_pages (tenant_id, published);

alter table public.tenant_local_pages enable row level security;

drop policy if exists "public reads published local pages" on public.tenant_local_pages;
create policy "public reads published local pages" on public.tenant_local_pages
  for select to anon, authenticated using (published);

drop policy if exists "staff manage their local pages" on public.tenant_local_pages;
create policy "staff manage their local pages" on public.tenant_local_pages
  for all to authenticated
  using (tenant_id = public.get_user_tenant_id() or public.is_super_admin())
  with check (tenant_id = public.get_user_tenant_id() or public.is_super_admin());

create or replace function public.tenant_local_pages_touch() returns trigger language plpgsql as $$
begin NEW.updated_at := now(); return NEW; end $$;
drop trigger if exists tenant_local_pages_touch on public.tenant_local_pages;
create trigger tenant_local_pages_touch before update on public.tenant_local_pages
  for each row execute function public.tenant_local_pages_touch();
