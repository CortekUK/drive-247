-- feat-031 Q4 (Ghulam, 18 Dec 2026): the template staff pick for one rental is
-- kept on the rental, so every staff member and every browser sees the same
-- choice. NULL means the company's default template.
alter table public.rentals
  add column if not exists agreement_template_id uuid
    references public.agreement_templates(id) on delete set null;

comment on column public.rentals.agreement_template_id is
  'Template chosen for this rental''s next agreement send; NULL = the default.';
