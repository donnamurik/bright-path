-- =====================================================================
-- Bright Path groups (decided Nov 22). The groups are the career field project
-- groups: each student spends the Saturdays on their group's project with the field's mentor and
-- the other students. Some Saturdays are workshops (a partner company hosts them) or site visits.
--  - class_mentors: the mentors assigned to a group (like class_instructors for facilitators).
--    Group mentors can see the group's page, Saturdays and students (first name and last
--    initial), and edit its summary, plan and Saturday details, like its facilitators.
--    (Mentors are still linked to individual students too, in mentor_links.)
--  - classes.curriculum: the group's plan for the season (simple text: headings, bullets,
--    links), with who last updated it and when.
--  - sessions.kind: project work, workshop or site visit. sessions.notes ("This week: ...")
--    and sessions.location already exist.
--  - Edits are saved only by our server, after checking the person is the group's
--    facilitator, mentor or an admin, and after the automatic check (every edit, by anyone).
--    They can change only the summary, plan and Saturday details: never the name, dates,
--    times or who's in the group.
--
-- Run once in the Supabase SQL Editor, after add-moderation.sql and BEFORE policies.sql
-- (policies.sql adds the read rules). Safe to run again.
-- =====================================================================

create table if not exists public.class_mentors (
  class_id   uuid not null references public.classes(id) on delete cascade,
  mentor_id  uuid not null references public.profiles(id) on delete cascade,
  primary key (class_id, mentor_id)
);
create index if not exists class_mentors_mentor_idx on public.class_mentors (mentor_id);

alter table public.classes add column if not exists curriculum text;
alter table public.classes add column if not exists plan_updated_at timestamptz;
alter table public.classes add column if not exists plan_updated_by uuid references public.profiles(id) on delete set null;
alter table public.classes drop constraint if exists classes_curriculum_length;
alter table public.classes add constraint classes_curriculum_length check (curriculum is null or char_length(curriculum) <= 10000);
alter table public.classes drop constraint if exists classes_description_length;
alter table public.classes add constraint classes_description_length check (description is null or char_length(description) <= 500);

alter table public.sessions add column if not exists kind text not null default 'project';
alter table public.sessions drop constraint if exists sessions_kind_check;
alter table public.sessions add constraint sessions_kind_check check (kind in ('project', 'workshop', 'visit'));
alter table public.sessions drop constraint if exists sessions_notes_length;
alter table public.sessions add constraint sessions_notes_length check (notes is null or char_length(notes) <= 1000);
alter table public.sessions drop constraint if exists sessions_location_length;
alter table public.sessions add constraint sessions_location_length check (location is null or char_length(location) <= 200);

-- The automatic check records group edits too
alter table public.moderation_checks drop constraint if exists moderation_checks_kind_check;
alter table public.moderation_checks add constraint moderation_checks_kind_check
  check (kind in ('profile', 'post', 'comment', 'message', 'group'));

-- Locked by default: only the rules in policies.sql let people read
alter table public.class_mentors enable row level security;
revoke all on public.class_mentors from anon, authenticated;
grant select, insert, update, delete on public.class_mentors to service_role;
grant select on public.class_mentors to authenticated;

-- ---------------------------------------------------------------------
-- Demo data (fake, for the prototype). Safe to run again.
-- ---------------------------------------------------------------------
insert into public.class_mentors (class_id, mentor_id)
select c.id, p.id
from (values
  ('Tech Explorers', 'delivered+mentor1@messagebird.dev'),       -- Riley Mentor
  ('Leadership Circle', 'delivered+mentor2@messagebird.dev')  -- Casey Mentor
) as v(class_name, email)
join public.classes c on c.name = v.class_name
join public.profiles p on lower(p.email) = lower(v.email)
on conflict do nothing;

-- The plan's phases and items are the checklist in add-plan-tracking.sql (Dec 12)
update public.classes set curriculum = $plan$# Our Project
Capstone Challenge: design a homework help app for our client, Northside Library, so students can find tutoring hours and quiet study spaces.

Helpful link: https://developer.mozilla.org/en-US/docs/Learn$plan$
where name = 'Tech Explorers' and curriculum is null;

update public.classes set curriculum = $plan$# Our Project
Plan and run a short event that helps younger students feel confident speaking up.$plan$
where name = 'Leadership Circle' and curriculum is null;

-- Two of Tech Explorers' sessions are a workshop and a site visit, with "This week" notes
update public.sessions s set kind = 'workshop', notes = 'A local tech company hosts a workshop on planning a website.'
where s.id = (select s2.id from public.sessions s2 join public.classes c on c.id = s2.class_id
              where c.name = 'Tech Explorers' order by s2.starts_at offset 5 limit 1)
  and s.notes is null;
update public.sessions s set kind = 'visit', location = 'A local tech company (address sent before the visit)',
  notes = 'Site visit: see how a real team builds apps. Wear comfortable shoes.'
where s.id = (select s2.id from public.sessions s2 join public.classes c on c.id = s2.class_id
              where c.name = 'Tech Explorers' order by s2.starts_at offset 7 limit 1)
  and s.notes is null;

-- Check: the group mentors and plans are there
select c.name, (select string_agg(p.first_name || ' ' || p.last_name, ', ') from public.class_mentors cm
  join public.profiles p on p.id = cm.mentor_id where cm.class_id = c.id) as mentors,
  left(c.curriculum, 40) as plan
from public.classes c order by c.name;
