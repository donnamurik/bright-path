-- =====================================================================
-- Demo data: the 2026-2027 Bright Path Saturdays from the sign-up system,
-- for the two demo groups, replacing the old weekday demo sessions. 10:00 a.m. to 2:30 p.m.
-- Eastern time (the database stores UTC; "at time zone" handles daylight saving).
--   Sat Oct 3 (Kickoff), Oct 24 (Communication), Nov 21 (Teamwork), Jan 9, Feb 6, Mar 13,
--   Apr 17 (Celebration).
-- Tech Explorers keeps its demo workshop (Feb 6) and site visit (Mar 13).
-- Nothing else in the database points to sessions, so replacing them affects nothing else.
-- From now on, admins add, move or cancel sessions on the admin Sessions page.
--
-- Run in the Supabase SQL Editor. Safe to run again (it replaces the demo groups' sessions).
-- =====================================================================

delete from public.sessions s
using public.classes c
where c.id = s.class_id and c.name in ('Tech Explorers', 'Leadership Circle');

insert into public.sessions (class_id, starts_at, ends_at, kind, location, notes)
select c.id,
       (v.day + time '10:00') at time zone 'America/New_York',
       (v.day + time '14:30') at time zone 'America/New_York',
       case when c.name = 'Tech Explorers' then v.coding_kind else 'project' end,
       case when c.name = 'Tech Explorers' then v.coding_place end,
       coalesce(case when c.name = 'Tech Explorers' then v.coding_note end, v.note)
from (values
  (date '2026-10-03', 'Kickoff: meet your group and your mentor.', 'project', null, null),
  (date '2026-10-24', 'Communication: choose the problem your project will solve.', 'project', null, null),
  (date '2026-11-21', 'Teamwork: plan the project together.', 'project', null, null),
  (date '2027-01-09', null, 'project', null, null),
  (date '2027-02-06', null, 'workshop', null, 'A local tech company hosts a workshop on planning a website.'),
  (date '2027-03-13', null, 'visit', 'A local tech company (address sent before the visit)',
     'Site visit: see how a real team builds apps. Wear comfortable shoes.'),
  (date '2027-04-17', 'Celebration: share your project with families.', 'project', null, null)
) as v(day, note, coding_kind, coding_place, coding_note)
cross join public.classes c
where c.name in ('Tech Explorers', 'Leadership Circle');

-- Check: each demo group's Saturdays, in Eastern time
select c.name, to_char(s.starts_at at time zone 'America/New_York', 'Dy Mon DD, YYYY HH12:MI AM') as starts,
       s.kind, left(s.notes, 30) as note
from public.sessions s join public.classes c on c.id = s.class_id
where c.name in ('Tech Explorers', 'Leadership Circle')
order by c.name, s.starts_at;
