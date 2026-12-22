-- =====================================================================
-- Demo data for Demo 1: makes the demo look like a real Bright Path season.
-- Every name and message here is made up; no real students, families or channels.
--  - The demo groups get Bright Path names and the community center room: "Tech Explorers"
--    (11th–12th, Technology & Innovation; not just "Technology & Innovation", which the page
--    already shows as its cluster) and "Leadership Circle" (9th–10th).
-- - Demo student A goes by Ana; students B, C and D get nicknames (Jada, Sofia, Nia) and friendly
--    avatars. Their logins and emails don't change, so the tests and demo logins keep working.
--    (Not "Maya": that's the demo facilitator's name, from the code review.)
--  - The 11th–12th team's project becomes the demo Capstone Challenge brief:
--    "Homework Helper App" for the client Northside Library (Capstone Challenge).
--  - A few friendly group chat messages and Community posts, so home pages look lively.
--  - The three "This is a test" posts are hidden (not deleted: set status back to 'visible' to
--    bring them back).
--
-- Run in the Supabase SQL Editor after the other setup files. Safe to run again: renames use the
-- old or new names, and messages and posts are only added once (matched by their text).
-- =====================================================================

-- Groups: Bright Path names and the season's room
update public.classes set name = 'Tech Explorers', location = 'Community Center, Room 140'
  where name in ('Coding Club', 'Tech Explorers');
update public.classes set name = 'Leadership Circle', location = 'Community Center, Room 140'
  where name = 'Leadership Circle';

-- The facilitator's post and the News post that name the group (from the code review)
update public.posts set body = replace(body, 'Coding Club:', 'Tech Explorers:') where body like 'Coding Club:%';
update public.news set title = replace(title, 'Coding Club:', 'Tech Explorers:') where title like 'Coding Club:%';

-- The team's plan, to match its Capstone Challenge brief
update public.classes set curriculum = replace(curriculum,
  'Build a small website that helps students find free study spots near them.',
  'Capstone Challenge: design a homework help app for our client, Northside Library, so students can find tutoring hours and quiet study spaces.')
  where name = 'Tech Explorers';

-- Demo students: nicknames and avatars (Avataaars choices from src/lib/avatar-options.ts)
update public.profiles set nickname = 'Ana' where role = 'student' and is_demo and first_name = 'Test Student A';
update public.profiles set nickname = 'Jada', avatar =
  '{"top":"fro","hairColor":"2c1b18","hatColor":"ff488e","skin":"614335","eyes":"happy","eyebrows":"defaultNatural","mouth":"smile","glasses":"none","clothes":"hoodie","clothesColor":"ff488e","background":"0f766e"}'::jsonb
  where role = 'student' and is_demo and first_name = 'Test Student B';
update public.profiles set nickname = 'Sofia', avatar =
  '{"top":"straight01","hairColor":"4a312c","hatColor":"65c9ff","skin":"edb98a","eyes":"default","eyebrows":"defaultNatural","mouth":"smile","glasses":"none","clothes":"collarAndSweater","clothesColor":"929598","background":"d97706"}'::jsonb
  where role = 'student' and is_demo and first_name = 'Test Student C';
update public.profiles set nickname = 'Nia', avatar =
  '{"top":"hijab","hairColor":"2c1b18","hatColor":"5199e4","skin":"d08b5b","eyes":"happy","eyebrows":"defaultNatural","mouth":"smile","glasses":"prescription02","clothes":"shirtCrewNeck","clothesColor":"5199e4","background":"7e22ce"}'::jsonb
  where role = 'student' and is_demo and first_name = 'Test Student D';

-- The team project: the demo Capstone Challenge brief
update public.projects set
  title = 'Homework Helper App',
  description = 'Capstone Challenge brief for our client, Northside Library. Design a homework help app that shows students the library's tutoring hours and quiet study spaces. Research check-in on Jan 9.'
  where title in ('Study Spot Finder', 'Homework Helper App');

-- Group chat: a few friendly messages in the 11th–12th team, over the last few days
insert into public.chat_messages (class_id, author_id, body, created_at)
select c.id, p.id, v.body, now() - (v.hours_ago || ' hours')::interval
from (values
  ('Riley',          'mentor',     'Welcome back from the break, team! For Jan 9, pick the one question Northside Library cares about most.', 70),
  ('Test Student B', 'student',    'I found two articles about how students choose where to study. Adding them to the plan!', 50),
  ('Test Student C', 'student',    'Love it. I can interview my study group this week.', 46),
  ('Maya',           'instructor', 'Great teamwork, everyone. Bring your notes on Jan 9 so we can write the problem statement together.', 26),
  ('Test Student D', 'student',    'Can someone share the brief again? I want to reread the client''s goals.', 5)
) as v(first, role, body, hours_ago)
join public.profiles p on p.first_name = v.first and p.role = v.role and p.is_demo
cross join public.classes c
where c.name = 'Tech Explorers'
  and not exists (select 1 from public.chat_messages m where m.class_id = c.id and m.body = v.body);

-- Community: hide the "test" posts, and add two friendly ones from students
update public.posts set status = 'hidden' where status = 'visible' and body in ('Hello! This is a test :)', 'This is a test! :)');
insert into public.posts (author_id, class_id, body, status, created_at)
select p.id, null, v.body, 'visible', now() - (v.hours_ago || ' hours')::interval
from (values
  ('Test Student B', 'Our team met our client on Nov 21 and it felt like a real job! Who else is working on a Build?', 30),
  ('Test Student C', 'Shout out to everyone who presented their ideas last Saturday. So much courage in that room!', 20)
) as v(first, body, hours_ago)
join public.profiles p on p.first_name = v.first and p.role = 'student' and p.is_demo
where not exists (select 1 from public.posts x where x.body = v.body);

-- Check
select (select string_agg(name, ', ' order by name) from public.classes) as groups,
       (select count(*) from public.chat_messages) as chat_messages,
       (select count(*) from public.posts where status = 'visible') as visible_posts;
