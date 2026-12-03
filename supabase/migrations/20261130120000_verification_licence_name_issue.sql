-- feat-003 (spec 13): the name and issue date read off the licence, saved on the customer
-- next to the number and expiry that are already there.
alter table public.customers
  add column if not exists licence_name text,
  add column if not exists licence_issue_date date;

comment on column public.customers.licence_name is 'feat-003: the full name as printed on the driving licence, read by the check (or typed)';
comment on column public.customers.licence_issue_date is 'feat-003: the licence issue date, read by the check (or typed)';
