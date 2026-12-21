-- =====================================================================
-- Mark demo accounts.
-- "Log in as a demo account" (on /login) and the admins' Demo logins page
-- only work for profiles marked is_demo = true AND with an @messagebird.dev
-- email (a demo address that can't receive real mail). Real accounts always
-- need a magic link.
--
-- Run once in the Supabase SQL Editor, after seed.sql and before policies.sql.
-- Safe to run again.
-- =====================================================================

alter table public.profiles
  add column if not exists is_demo boolean not null default false;

comment on column public.profiles.is_demo is
  'Prototype only: demo account that can log in without an email. Remove before real use.';

-- Every demo person in seed.sql uses an @messagebird.dev address
update public.profiles
set is_demo = true
where email like '%@messagebird.dev'
  and is_demo = false;

-- Check: the demo accounts
select first_name, last_name, role, email, is_demo, (user_id is not null) as has_login
from public.profiles
where is_demo
order by role, first_name;
