-- =====================================================================
-- Bright Path Links. The app is the students' community space; logistics stay in
-- the sign-up system and on the Bright Path site, and the app links to them instead of rebuilding them
-- (decided Nov 29). Each site shows the right view for whoever logs in (Dec 6), so the app
-- links to each site's login: everyone sees both on Resources, under Bright Path Links. Students, parents and
-- facilitators also see the mentor application there (they may know great mentors), and mentors see it as
-- "Share the application" on their home page.
--  - One row only (id is always true). Admins set the links on the admin home page; saved only
--    by our server, after checking the person is an admin.
--  - Only https:// addresses on example.org or one of its subdomains.
--  - Public pages, so anyone logged in may read them (the rule is in policies.sql).
--
-- Run once in the Supabase SQL Editor, BEFORE policies.sql. Safe to run again.
-- =====================================================================

create table if not exists public.program_links (
  id                boolean primary key default true check (id),
  signup_url     text,
  site_url          text,
  mentor_apply_url  text,
  updated_at        timestamptz not null default now(),
  updated_by        uuid references public.profiles(id) on delete set null
);

-- The same check on every link
do $$
declare col text;
begin
  foreach col in array array['signup_url', 'site_url', 'mentor_apply_url'] loop
    execute format('alter table public.program_links drop constraint if exists %I', 'program_links_' || col);
    execute format(
      'alter table public.program_links add constraint %I check (%I is null or (char_length(%I) <= 300 and %I ~* %L))',
      'program_links_' || col, col, col, col, '^https://([a-z0-9-]+\.)*example\.org(/\S*)?$');
  end loop;
end $$;

-- Locked by default: only the rule in policies.sql lets people read. Only our server writes.
alter table public.program_links enable row level security;
revoke all on public.program_links from anon, authenticated;
grant select on public.program_links to authenticated;
grant select, insert, update, delete on public.program_links to service_role;

-- ---------------------------------------------------------------------
-- Starting links: each site's front door, which leads to its login, and the official mentor
-- application. Admins can paste the exact login page instead.
-- ---------------------------------------------------------------------
insert into public.program_links (id, signup_url, site_url, mentor_apply_url)
values (
  true,
  'https://signup.example.org',
  'https://brightpath.example.org',
  'https://brightpath.example.org/mentors/apply'
)
on conflict (id) do nothing;

select * from public.program_links;
