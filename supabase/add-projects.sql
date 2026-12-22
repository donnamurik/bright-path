-- =====================================================================
-- Bright Path projects (decided Nov 23). Each group (a career field project group)
-- has its project, shown on the group's page and on the Projects tab. Students don't
-- choose separately: they pick their field when they register in the sign-up system, and work on
-- their group's project. The app shows one project per group; the database allows more later
-- (decided Nov 7).
--  - projects: a name, a field tag (the sign-up system career fields) and a short description.
--  - project_steps: a short checklist, so progress shows positively ("3 of 5 steps done").
--  - project_feedback: notes from the group's mentors, facilitators and admins.
--  - Who sees: anyone who can see the group (its students, facilitators and mentors, and admins).
--  - Who changes: nobody from the browser. Our server saves changes only for the group's
--    facilitators, its mentors and admins, after the automatic check (every text, by anyone).
--    Held texts are recorded as kind 'group', so they show on Review as group plan alerts.
--
-- Run once in the Supabase SQL Editor, after add-group-pages.sql and BEFORE policies.sql
-- (policies.sql adds the read rules). Safe to run again.
-- =====================================================================

create table if not exists public.projects (
  id          uuid primary key default gen_random_uuid(),
  class_id    uuid not null references public.classes(id) on delete cascade,
  title       text not null,
  field       text not null,
  description text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  updated_by  uuid references public.profiles(id) on delete set null,
  constraint projects_title_length check (char_length(title) between 1 and 100),
  constraint projects_field_check check (field in ('healthcare', 'business', 'tech', 'creative')),
  constraint projects_description_length check (description is null or char_length(description) <= 2000)
);
-- One project per group for now (decided Nov 23). To allow more later (decided Nov 7), drop
-- this index; the tables already allow it.
create unique index if not exists projects_one_per_group on public.projects (class_id);
-- (The field values match CAREER_FIELDS in src/lib/profile-fields.ts, without "Not sure yet")
alter table public.projects drop constraint if exists projects_field_check;
alter table public.projects add constraint projects_field_check check (field in ('healthcare', 'business', 'tech', 'creative'));

create table if not exists public.project_steps (
  id          uuid primary key default gen_random_uuid(),
  project_id  uuid not null references public.projects(id) on delete cascade,
  title       text not null,
  position    int not null default 0,
  done_at     timestamptz,
  done_by     uuid references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now(),
  constraint project_steps_title_length check (char_length(title) between 1 and 200)
);
create index if not exists project_steps_project_idx on public.project_steps (project_id, position);

create table if not exists public.project_feedback (
  id          uuid primary key default gen_random_uuid(),
  project_id  uuid not null references public.projects(id) on delete cascade,
  author_id   uuid not null references public.profiles(id) on delete cascade,
  body        text not null,
  created_at  timestamptz not null default now(),
  constraint project_feedback_body_length check (char_length(body) between 1 and 1000)
);
create index if not exists project_feedback_project_idx on public.project_feedback (project_id, created_at);

-- Locked by default: only the rules in policies.sql let people read. Only our server
-- (the secret key) adds or changes rows.
alter table public.projects enable row level security;
alter table public.project_steps enable row level security;
alter table public.project_feedback enable row level security;
revoke all on public.projects, public.project_steps, public.project_feedback from anon, authenticated;
grant select on public.projects, public.project_steps, public.project_feedback to authenticated;
grant select, insert, update, delete on public.projects, public.project_steps, public.project_feedback to service_role;

-- ---------------------------------------------------------------------
-- Demo data (fake, for the prototype). Safe to run again.
-- ---------------------------------------------------------------------
insert into public.projects (class_id, title, field, description)
select c.id, v.title, v.field, v.description
from (values
  ('Tech Explorers', 'Homework Helper App', 'tech',
   'Capstone Challenge brief for our client, Northside Library. Design a homework help app that shows students the library's tutoring hours and quiet study spaces. Research check-in on Jan 9.'),
  ('Leadership Circle', 'Community Voices Day', 'creative',
   'A short event, planned and run by the group, where younger students practice speaking up with confidence.')
) as v(class_name, title, field, description)
join public.classes c on c.name = v.class_name
where not exists (select 1 from public.projects p where p.class_id = c.id);

insert into public.project_steps (project_id, title, position, done_at)
select p.id, v.title, v.position, case when v.done then now() end
from (values
  ('Homework Helper App', 'Choose the problem to solve', 1, true),
  ('Homework Helper App', 'Sketch the screens on paper', 2, true),
  ('Homework Helper App', 'Build the first page', 3, false),
  ('Homework Helper App', 'Test it with friends', 4, false),
  ('Homework Helper App', 'Share it at the celebration', 5, false),
  ('Community Voices Day', 'Practice speaking in small groups', 1, true),
  ('Community Voices Day', 'Plan the event and choose roles', 2, false),
  ('Community Voices Day', 'Run the event', 3, false)
) as v(project_title, title, position, done)
join public.projects p on p.title = v.project_title
where not exists (select 1 from public.project_steps s where s.project_id = p.id);

insert into public.project_feedback (project_id, author_id, body)
select p.id, m.id, 'Great sketches! Next week, pick the one page that matters most and build that first.'
from public.projects p
join public.profiles m on lower(m.email) = 'delivered+mentor1@messagebird.dev'  -- Riley Mentor
where p.title = 'Homework Helper App'
  and not exists (select 1 from public.project_feedback f where f.project_id = p.id);

-- Check: each group's project, its steps and feedback
select c.name as group_name, p.title, p.field,
  (select count(*) from public.project_steps s where s.project_id = p.id) as steps,
  (select count(*) from public.project_steps s where s.project_id = p.id and s.done_at is not null) as done,
  (select count(*) from public.project_feedback f where f.project_id = p.id) as feedback
from public.projects p join public.classes c on c.id = p.class_id order by c.name;
