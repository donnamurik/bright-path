-- =====================================================================
-- Session names: each Bright Path Saturday's own name ("Find Your Voice"), shown under the
-- day's skill area on the Schedule and the Next Session cards. Admins can change it on the
-- Schedule page, like the theme. Also the arrival note: check-in is at 10:00, arriving 9:45 to
-- 10:00 recommended. Run once in the Supabase SQL Editor. Safe to run again. Needs
-- add-program-days.sql first.
-- =====================================================================
alter table public.program_days add column if not exists session_name text
  check (session_name is null or char_length(session_name) <= 60);

update public.program_days set session_name = v.name, updated_at = now()
from (values
  (date '2026-10-03', 'Getting Started'),
  (date '2026-10-24', 'Find Your Voice'),
  (date '2026-11-21', 'Working Together'),
  (date '2027-01-09', 'Spot the Problem'),
  (date '2027-02-06', 'Build the Prototype'),
  (date '2027-03-13', 'Make Your Pitch'),
  (date '2027-04-17', 'Showcase')
) as v(day, name)
where program_days.day = v.day;

-- Only the old sentence changes, so anything else an admin wrote in the note stays (code review)
update public.program_days
set good_to_know = replace(good_to_know, 'Arrive between 9:45 and 10:00 AM for check-in.',
      'Check-in is at 10:00 AM. We recommend arriving between 9:45 and 10:00 AM.'),
    updated_at = now()
where good_to_know like '%Arrive between 9:45 and 10:00 AM for check-in.%';

-- Check
select day, theme, session_name, skill, spotlight, good_to_know from public.program_days order by day;
