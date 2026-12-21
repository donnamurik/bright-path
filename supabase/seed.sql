-- =====================================================================
-- GIM App Prototype — demo data
-- Run AFTER schema.sql. Uses only fake people and Bird sandbox emails,
-- plus the test students you already added (including yourself).
-- Safe to re-run: it skips anything that already exists.
-- =====================================================================

-- 1. Copy the existing test students into profiles
insert into profiles (role, first_name, last_name, email, phone, email_opt_in, sms_opt_in)
select 'student', s.first_name, 'Demo', s.email, s.phone, s.email_opt_in, s.sms_opt_in
from students s
on conflict (email) do nothing;

-- 2. Demo facilitators (role 'instructor'), parents and an admin for testing
--    (sandbox emails: always "delivered", never a real inbox)
insert into profiles (role, first_name, last_name, email) values
  ('admin',      'Avery',  'Admin',       'delivered+admin1@messagebird.dev'),
  ('instructor', 'Maya',   'Facilitator', 'delivered+instructor1@messagebird.dev'),
  ('instructor', 'Jordan', 'Facilitator', 'delivered+instructor2@messagebird.dev'),
  ('parent',     'Alex',   'Parent',     'delivered+parent1@messagebird.dev'),
  ('parent',     'Sam',    'Parent',     'delivered+parent2@messagebird.dev')
on conflict (email) do nothing;

-- 3. Demo classes
-- An older copy of the demo called the first group "Coding Club": rename it first, so running
-- this file again doesn't add a second copy of the group.
update public.classes set name = 'Tech Explorers' where name = 'Coding Club';

insert into classes (name, description, location, start_date, end_date)
select * from (values
  ('Tech Explorers',       'Build websites and apps together.', 'Room 101', date '2026-10-20', date '2026-12-17'),
  ('Leadership Circle', 'Public speaking and teamwork.',     'Room 204', date '2026-10-21', date '2026-12-16')
) as v(name, description, location, start_date, end_date)
where not exists (select 1 from classes c where c.name = v.name);

-- 4. Weekly sessions (times are Eastern time, converted correctly across the Nov 1 time change)
--    Tech Explorers: Tuesdays 4:00–5:30pm   ·   Leadership Circle: Wednesdays 4:30–6:00pm
insert into sessions (class_id, starts_at, ends_at)
select c.id,
       (d + time '16:00') at time zone 'America/New_York',
       (d + time '17:30') at time zone 'America/New_York'
from classes c,
     generate_series(date '2026-10-20', date '2026-12-15', interval '7 days') as d
where c.name = 'Tech Explorers'
  and not exists (select 1 from sessions s where s.class_id = c.id);

insert into sessions (class_id, starts_at, ends_at)
select c.id,
       (d + time '16:30') at time zone 'America/New_York',
       (d + time '18:00') at time zone 'America/New_York'
from classes c,
     generate_series(date '2026-10-21', date '2026-12-16', interval '7 days') as d
where c.name = 'Leadership Circle'
  and not exists (select 1 from sessions s where s.class_id = c.id);

-- 5. Facilitators teach classes
insert into class_instructors (class_id, instructor_id)
select c.id, p.id from classes c join profiles p
  on (c.name = 'Tech Explorers'       and p.email = 'delivered+instructor1@messagebird.dev')
  or (c.name = 'Leadership Circle' and p.email = 'delivered+instructor2@messagebird.dev')
on conflict do nothing;

-- 6. Enrollments: every demo student is in Tech Explorers;
--    the first two test students are also in Leadership Circle
insert into enrollments (class_id, student_id)
select c.id, p.id from classes c, profiles p
where c.name = 'Tech Explorers' and p.role = 'student'
on conflict do nothing;

insert into enrollments (class_id, student_id)
select c.id, p.id from classes c, profiles p
where c.name = 'Leadership Circle'
  and p.email in ('delivered+studentA@messagebird.dev', 'delivered+studentB@messagebird.dev')
on conflict do nothing;

-- 7. Parents and children (consent left empty for now)
--    Alex is the parent of Test Students A and B; Sam is the parent of Test Student C
insert into guardian_links (parent_id, student_id, relationship)
select par.id, kid.id, 'parent'
from profiles par join profiles kid
  on (par.email = 'delivered+parent1@messagebird.dev'
      and kid.email in ('delivered+studentA@messagebird.dev', 'delivered+studentB@messagebird.dev'))
  or (par.email = 'delivered+parent2@messagebird.dev'
      and kid.email = 'bounce+studentC@messagebird.dev')
on conflict 
do nothing;

-- 8. Demo mentors (run add-mentors.sql first)
--    Riley mentors Test Students A and B; Casey mentors every other demo student.
insert into profiles (role, first_name, last_name, email) values
  ('mentor', 'Riley', 'Mentor', 'delivered+mentor1@messagebird.dev'),
  ('mentor', 'Casey', 'Mentor', 'delivered+mentor2@messagebird.dev')
on conflict (email) do nothing;

insert into mentor_links (mentor_id, student_id)
select m.id, s.id
from profiles m join profiles s
  on m.email = 'delivered+mentor1@messagebird.dev'
 and s.email in ('delivered+studentA@messagebird.dev', 'delivered+studentB@messagebird.dev')
on conflict do nothing;

insert into mentor_links (mentor_id, student_id)
select m.id, s.id
from profiles m, profiles s
where m.email = 'delivered+mentor2@messagebird.dev'
  and s.role = 'student'
  and not exists (select 1 from mentor_links ml where ml.student_id = s.id)
on conflict do nothing;

-- 9. Quick check: how many of each?
select 'profiles' as table_name, count(*) from profiles
union all select 'classes',           count(*) from classes
union all select 'sessions',          count(*) from sessions
union all select 'enrollments',       count(*) from enrollments
union all select 'class_instructors', count(*) from class_instructors
union all select 'guardian_links',    count(*) from guardian_links
union all select 'mentor_links',      count(*) from mentor_links;


