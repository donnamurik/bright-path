-- =====================================================================
-- Demo project teams (Dec 17), for the prototype's demo data only (made-up people). Moves the two
-- demo projects onto two demo teams, with the brief's client and deliverable, each student's role,
-- the industry mentor and the facilitator, and the step roles. Applied Dec 17.
-- Safe to run again: makes the demo teams only if Team Lantern isn't there yet (both are made
-- together), and puts back the demo projects' step roles (an older test run once cleared them). Needs add-project-teams.sql first.
-- =====================================================================
do $$
declare tb uuid; ts uuid;
begin
  if not exists (select 1 from public.classes where kind = 'team' and name = 'Team Lantern') then
    insert into public.classes (name, kind) values ('Team Lantern', 'team') returning id into tb;
    insert into public.classes (name, kind) values ('Team Echo', 'team') returning id into ts;

    update public.projects set class_id = tb, client = 'Northside Library', deliverable = 'build' where title = 'Homework Helper App';
    update public.projects set class_id = ts, client = 'Example Youth Organization', deliverable = 'pitch' where title = 'Community Voices Day';

    insert into public.enrollments (class_id, student_id, team_role)
    select tb, p.id, case coalesce(p.nickname, p.first_name)
      when 'Ana' then 'project_manager' when 'Sofia' then 'researcher' when 'Nia' then 'builder' when 'Jada' then 'client_lead' end
    from public.profiles p
    where p.role = 'student' and p.is_demo and coalesce(p.nickname, p.first_name) in ('Ana', 'Sofia', 'Nia', 'Jada');

    insert into public.class_mentors (class_id, mentor_id) select tb, id from public.profiles where role = 'mentor' and is_demo and first_name = 'Riley';
    insert into public.class_mentors (class_id, mentor_id) select ts, id from public.profiles where role = 'mentor' and is_demo and first_name = 'Casey';
    insert into public.class_instructors (class_id, instructor_id) select tb, id from public.profiles where role = 'instructor' and is_demo and first_name = 'Maya';
    insert into public.class_instructors (class_id, instructor_id) select ts, id from public.profiles where role = 'instructor' and is_demo and first_name = 'Jordan';
  end if;

  -- Only the demo projects' steps (code review)
  update public.project_steps set role = 'builder' where title = 'Build the first page' and role is null
    and project_id = (select id from public.projects where title = 'Homework Helper App');
  update public.project_steps set role = 'researcher' where title = 'Test it with friends' and role is null
    and project_id = (select id from public.projects where title = 'Homework Helper App');
  update public.project_steps set role = 'project_manager' where title = 'Plan the event and choose roles' and role is null
    and project_id = (select id from public.projects where title = 'Community Voices Day');
end $$;

-- Check
select c.name, (select count(*) from public.enrollments e where e.class_id = c.id) as students,
       (select title || ' / ' || coalesce(client, '') || ' / ' || coalesce(deliverable, '') from public.projects where class_id = c.id) as brief
from public.classes c where c.kind = 'team' order by c.name;
