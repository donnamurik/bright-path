-- =====================================================================
-- Project teams: students rank the
-- Capstone Challenge briefs from any career field, and staff form teams around them. Usually 3 to
-- 4 students, mixed grades, but larger teams (7 to 10) are allowed. The team's industry mentor plays
-- the client.
--
-- A team is a group (classes row) with kind = 'team': its students (enrollments), its industry mentor
-- (class_mentors) and, if staff add one, a facilitator (class_instructors). Its project (projects,
-- with the brief's client and deliverable type) has the project space, steps, notes, feedback and
-- the group chat, like a career group's. No Saturdays of its own (career groups keep those).
-- One project team per student (the same trigger as peer groups).
--
-- program_days.challenge: each Saturday's Capstone Challenge milestone; admins change it in a
-- Saturday's details.
--
-- Safe to run again. Needs
-- add-peer-groups.sql and add-program-days.sql first. Re-run test-policies.sql after.
-- =====================================================================
alter table public.classes drop constraint if exists classes_kind_check;
alter table public.classes add constraint classes_kind_check check (kind in ('career', 'peer', 'team'));

alter table public.projects add column if not exists client text check (client is null or char_length(client) <= 80);
alter table public.projects add column if not exists deliverable text check (deliverable is null or deliverable in ('build', 'pitch', 'present'));

alter table public.program_days add column if not exists challenge text check (challenge is null or char_length(challenge) <= 200);
update public.program_days set challenge = v.c, updated_at = now()
from (values
  (date '2026-11-21', 'Meet your client and get the project brief.'),
  (date '2027-01-09', 'Research check-in: what you learned and where you are headed.'),
  (date '2027-02-06', 'Progress check: show your first version.'),
  (date '2027-03-13', 'Practice run with your client.'),
  (date '2027-04-17', 'Showcase presentation.')
) as v(day, c)
where program_days.day = v.day and program_days.challenge is null;

-- One peer group and one project team per student (replaces the peer-only version in add-peer-groups.sql)
create or replace function private.one_peer_group()
returns trigger language plpgsql security definer set search_path = '' as $$
declare k text;
begin
  select c.kind into k from public.classes c where c.id = new.class_id;
  if k in ('peer', 'team') then
    perform pg_advisory_xact_lock(hashtext(k || ':' || new.student_id::text));
    if exists (
      select 1 from public.enrollments e join public.classes c on c.id = e.class_id
      where e.student_id = new.student_id and c.kind = k and e.class_id <> new.class_id
    ) then
      raise exception 'They are already in a %', case when k = 'peer' then 'peer group' else 'project team' end using errcode = '23505';
    end if;
  end if;
  return new;
end;
$$;

-- Team roles (Project Manager, Researcher, Builder and Client Lead):
-- a student's role on their project team (admins set it; a role can repeat in a bigger team), and which
-- role a project step is for (written "Builder: ..." in the steps box)
alter table public.enrollments add column if not exists team_role text
  check (team_role is null or team_role in ('project_manager', 'researcher', 'builder', 'client_lead'));
alter table public.project_steps add column if not exists role text
  check (role is null or role in ('project_manager', 'researcher', 'builder', 'client_lead'));
