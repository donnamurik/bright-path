-- =====================================================================
-- Badges. The sign-up system awards each Saturday's skill badge ("Attendance drives
-- the session record and the skill badges awarded 2 hours after the session ends", the Bright
-- Path site's Message Flow page). The app only shows them: it never awards badges.
--  - earned_badges: which student earned which Saturday's badge, and the link to that badge on
--    the sign-up system (where students 16 and older can "Add to LinkedIn"). Which badge it is comes from
--    the Saturday's skill in program_days, so if a skill changes on the Schedule page (the
-- Nov 21 skill is pending), the badge follows.
--  - profiles.show_badges: their choice to show their badges on their profile (off unless they turn it
--    on, decided Nov 30). In My Path they always see them themselves.
--  - A badge means they attended, so the rules in policies.sql let them, admins, and (only when
--    they turn it on) people who can see their profile read them.
--  - Only our server adds badges. For now: demo badges for the demo students. Later: from
--    the sign-up system.
--
-- Run once in the Supabase SQL Editor, BEFORE policies.sql. Safe to run again.
-- =====================================================================

create table if not exists public.earned_badges (
  student_id  uuid not null references public.profiles(id) on delete cascade,
  day         date not null,
  verify_url  text,
  earned_at   timestamptz not null default now(),
  primary key (student_id, day),
  constraint earned_badges_url check (verify_url is null or (verify_url ~ '^https://' and char_length(verify_url) <= 500))
);

alter table public.profiles add column if not exists show_badges boolean not null default false;

-- Locked by default: only the rules in policies.sql let people read. Only our server (the secret
-- key) adds or changes rows.
alter table public.earned_badges enable row level security;
revoke all on public.earned_badges from anon, authenticated;
grant select on public.earned_badges to authenticated;
grant select, insert, update, delete on public.earned_badges to service_role;

-- ---------------------------------------------------------------------
-- Demo data: every demo student earned the three Saturdays so far (Oct 3, Oct 24,
-- Nov 21) and shows them on their profile, so the demo looks like real use. The link goes to
-- the sign-up system's home page: real badge links come with the sign-up system connection.
-- ---------------------------------------------------------------------
insert into public.earned_badges (student_id, day, verify_url, earned_at)
select p.id, d.day, 'https://signup.example.org/', (d.day + time '16:30') at time zone 'America/New_York'
from public.profiles p
cross join (values (date '2026-10-03'), (date '2026-10-24'), (date '2026-11-21')) as d(day)
where p.role = 'student' and p.is_demo
on conflict (student_id, day) do nothing;

update public.profiles set show_badges = true where role = 'student' and is_demo;

-- Check
select count(*) as demo_badges from public.earned_badges;
