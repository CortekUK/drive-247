-- feat-015 · Operators' own web domains, for everyone and part of onboarding (Bryan's document, item 13).
--
-- The self-serve domain flow (portal: Integrations → Custom Domain; custom-domain + custom-domain-run)
-- was only open to the pilot company. It now opens to every company on the new portal. HTTPS is issued
-- by Vercel when the domain is added to the project; the drive-247.com subdomain keeps working as the
-- fallback (booking middleware finds the company by either host).
insert into public.custom_domain_settings (id, all_v2_enabled, pilot_tenant_slug, updated_at)
values (1, true, 'northwind', now())
on conflict (id) do update set all_v2_enabled = true, updated_at = now();

-- Part of onboarding: an item on the setup checklist every new company sees, linking to the screen.
insert into public.setup_checklist_items (item_key, title, description, guide_url, sort_order, is_published)
select 'custom_domain', 'Use your own web domain',
       'Put your booking site on your own address (yourname.com) so the Google rankings you build are yours. Your drive-247.com address keeps working. HTTPS is set up for you.',
       '/integrations?open=Custom%20Domain', 50, true
where not exists (select 1 from public.setup_checklist_items where item_key = 'custom_domain');
