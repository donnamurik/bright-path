-- =====================================================================
-- Huddles (Dec 15): the virtual huddle the week before a Saturday,
-- shown on the Schedule to mentors, peer leaders, facilitators and admins. Peer leaders meet
-- 6:00 to 6:30 p.m., then mentors 6:30 to 7:00 p.m. (the times are in src/lib/huddles.ts).
-- Admins set or change each Saturday's huddle date on the Schedule page.
-- Run once in the Supabase SQL Editor. Safe to run again. Needs add-program-days.sql first.
-- =====================================================================
alter table public.program_days add column if not exists huddle_day date
  check (huddle_day is null or huddle_day < day);

-- The 2026-27 huddles (Kickoff and Oct 24 have none). Only fills the new,
-- empty column (so the huddle dates show on the Schedule).
update public.program_days set huddle_day = v.huddle, updated_at = now()
from (values
  (date '2026-11-21', date '2026-11-16'),
  (date '2027-01-09', date '2027-01-06'),
  (date '2027-02-06', date '2027-02-01'),
  (date '2027-03-13', date '2027-03-08'),
  (date '2027-04-17', date '2027-04-12')
) as v(day, huddle)
where program_days.day = v.day and program_days.huddle_day is null;

-- Check
select day, theme, session_name, huddle_day from public.program_days order by day;
