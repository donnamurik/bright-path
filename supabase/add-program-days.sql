-- =====================================================================
-- Bright Path Saturdays: what each program day is about, the same for every
-- group:
--   theme      the day's name ("Communication", "Teamwork")
--   session_name  the session's own name ("Find Your Voice"), added by add-session-names.sql
--   skill      the skill of the day (the day's skill badge)
--   spotlight  the career field in the spotlight (null: every field, or each team's own)
--   good_to_know  a short note for students and families (arrival, what to bring or wear)
-- Each group's session on that local day shows these. Program information, not personal
-- information: anyone logged in can read it. Only our server changes it (admins, on the
-- Schedule page).
--
-- Run once in the Supabase SQL Editor, then re-run test-policies.sql. Safe to run again (the demo
-- days are replaced).
-- =====================================================================

create table if not exists public.program_days (
  day          date primary key,
  theme        text check (theme is null or char_length(theme) <= 60),
  skill        text check (skill is null or char_length(skill) <= 60),
  spotlight    text check (spotlight is null or spotlight in ('healthcare', 'business', 'tech', 'creative')),
  good_to_know text check (good_to_know is null or char_length(good_to_know) <= 300),
  updated_at   timestamptz not null default now()
);

alter table public.program_days enable row level security;

drop policy if exists "read: anyone logged in" on public.program_days;
create policy "read: anyone logged in" on public.program_days
  for select to authenticated using (true);
-- No insert, update or delete rules: only our server (secret key) changes program days.
-- Reading for logged-in people (the rule above decides what), full access for our server.
-- Nothing for "anon" (logged-out visitors), on purpose.
grant select on public.program_days to authenticated;
grant select, insert, update, delete on public.program_days to service_role;

-- ---------------------------------------------------------------------
-- The 2026-2027 Saturdays (demo data). Admins can change any of it on the Schedule page, and
-- the badge follows. Sessions run 10:00 to 2:30, check-in at 10:00. Session names:
-- add-session-names.sql. These days also turn on Saturday quiet hours (src/lib/quiet-hours.ts).
-- ---------------------------------------------------------------------
insert into public.program_days (day, theme, skill, spotlight, good_to_know) values
  (date '2026-10-03', 'Kickoff', 'Growth Mindset', null,
     'Kickoff at the community center. Check-in is at 10:00 AM. We recommend arriving between 9:45 and 10:00 AM.'),
  (date '2026-10-24', 'Communication', 'Communication', 'tech',
     'Check-in is at 10:00 AM. We recommend arriving between 9:45 and 10:00 AM.'),
  (date '2026-11-21', 'Teamwork', 'Self-Advocacy', 'creative',
     'Check-in is at 10:00 AM. We recommend arriving between 9:45 and 10:00 AM.'),
  (date '2027-01-09', 'Problem Solving', 'Critical Thinking', 'healthcare',
     'Check-in is at 10:00 AM. We recommend arriving between 9:45 and 10:00 AM.'),
  (date '2027-02-06', 'Design Thinking', 'Teamwork', 'business',
     'Check-in is at 10:00 AM. We recommend arriving between 9:45 and 10:00 AM.'),
  (date '2027-03-13', 'Team Projects', 'Entrepreneurial Mindset', null,
     'Check-in is at 10:00 AM. We recommend arriving between 9:45 and 10:00 AM.'),
  (date '2027-04-17', 'Celebration', null, null,
     'The Showcase: families are welcome.')
on conflict (day) do update set
  theme = excluded.theme, skill = excluded.skill, spotlight = excluded.spotlight,
  good_to_know = excluded.good_to_know, updated_at = now();

-- Check
select day, theme, skill, spotlight, good_to_know from public.program_days order by day;
