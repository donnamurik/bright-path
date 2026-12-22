-- =====================================================================
-- Project Spaces (decided Nov 23). Each project's page is the group's space: the
-- project and its steps, shared notes the whole group edits, and the group's discussion (its
-- Community posts, so reporting, blocking, suspensions and the automatic check all apply).
--  - projects.notes: the shared notes (simple text: headings, bullets, links), with who last
--    updated them and when. The group's students, mentors, facilitators and admins edit them;
--    suspended students can read but not edit. Every save goes through the automatic check.
--  - Who reads: the same as the project (policies.sql, "read: people in the group"), so the
--    read rules don't change. Only our server saves, after its checks.
--
-- Run once in the Supabase SQL Editor, after add-projects.sql. Safe to run again.
-- =====================================================================

alter table public.projects add column if not exists notes text;
alter table public.projects add column if not exists notes_updated_at timestamptz;
alter table public.projects add column if not exists notes_updated_by uuid references public.profiles(id) on delete set null;
alter table public.projects drop constraint if exists projects_notes_length;
alter table public.projects add constraint projects_notes_length check (notes is null or char_length(notes) <= 10000);

-- ---------------------------------------------------------------------
-- Demo data (fake, for the prototype). Safe to run again.
-- ---------------------------------------------------------------------
update public.projects set notes = $notes$# Ideas So Far
- Libraries close at different times: show the hours
- Add a "quiet or chatty" tag for each place

# Questions for Our Mentor
- How do real teams decide what to build first?$notes$
where title = 'Homework Helper App' and notes is null;

-- Check: which projects have notes
select title, left(notes, 30) as notes from public.projects order by title;
