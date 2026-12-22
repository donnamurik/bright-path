-- =====================================================================
-- Plan and Steps tracking (Dec 12)
--
--  - plan_items: a group's plan as a checklist, in phases ("Getting Started"...). Each item is
--    either 'each' (every student does it and ticks it themselves) or 'event' (a whole-group event,
--    such as a workshop: completed automatically once its Saturday has passed). due_on is the
--    Saturday it's due or happens. done_at: a facilitator or admin marked it completed for the
--    whole group.
--  - plan_item_ticks and project_step_ticks: each student's own ticks. An 'each' item or a project
--    step is completed once every student in the group has ticked it (or done_at is set). Until then
--    a student sees only their own tick, never a count or names (so nobody feels singled out);
--    facilitators, the group's cleared mentors and admins see who is still working on it.
--  - project_steps.done_at keeps its column, now meaning "marked completed for the whole group".
--
-- Only our server writes these (after its checks), so there are no insert, update or delete
-- rules. Rows go with their group, project step, or the person (on delete cascade).
-- Safe to run again.
-- =====================================================================

create table if not exists public.plan_items (
  id          uuid primary key default gen_random_uuid(),
  class_id    uuid not null references public.classes(id) on delete cascade,
  phase       text not null default '' check (char_length(phase) <= 80),
  title       text not null check (char_length(title) between 1 and 200),
  kind        text not null default 'each' check (kind in ('each', 'event')),
  due_on      date,
  position    integer not null,
  done_at     timestamptz,
  done_by     uuid references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now()
);
create index if not exists plan_items_class_idx on public.plan_items (class_id, position);

create table if not exists public.plan_item_ticks (
  item_id  uuid not null references public.plan_items(id) on delete cascade,
  student_id  uuid not null references public.profiles(id) on delete cascade,
  done_at  timestamptz not null default now(),
  primary key (item_id, student_id)
);
create index if not exists plan_item_ticks_student_idx on public.plan_item_ticks (student_id);

create table if not exists public.project_step_ticks (
  step_id  uuid not null references public.project_steps(id) on delete cascade,
  student_id  uuid not null references public.profiles(id) on delete cascade,
  done_at  timestamptz not null default now(),
  primary key (step_id, student_id)
);
create index if not exists project_step_ticks_student_idx on public.project_step_ticks (student_id);

alter table public.plan_items enable row level security;
alter table public.plan_item_ticks enable row level security;
alter table public.project_step_ticks enable row level security;

-- The plan: anyone who can see the group
drop policy if exists "read: people who can see the group" on public.plan_items;
create policy "read: people who can see the group" on public.plan_items
  for select to authenticated using (private.can_see_class(class_id));

-- Ticks: their own, and the group's facilitators, its cleared mentors and admins (never other students
-- or parents, so a student never sees who hasn't finished)
drop policy if exists "read: mine, the group's staff and mentors" on public.plan_item_ticks;
create policy "read: mine, the group's staff and mentors" on public.plan_item_ticks
  for select to authenticated
  using (
    student_id = private.my_profile_id()
    or exists (
      select 1 from public.plan_items i
      where i.id = item_id
        and (private.is_admin() or private.teaches(i.class_id) or (private.mentors_group(i.class_id) and private.mentor_cleared()))
    )
  );

drop policy if exists "read: mine, the group's staff and mentors" on public.project_step_ticks;
create policy "read: mine, the group's staff and mentors" on public.project_step_ticks
  for select to authenticated
  using (
    student_id = private.my_profile_id()
    or exists (
      select 1 from public.project_steps s join public.projects p on p.id = s.project_id
      where s.id = step_id
        and (private.is_admin() or private.teaches(p.class_id) or (private.mentors_group(p.class_id) and private.mentor_cleared()))
    )
  );

revoke all on public.plan_items, public.plan_item_ticks, public.project_step_ticks from anon, authenticated;
grant select on public.plan_items, public.plan_item_ticks, public.project_step_ticks to authenticated;
grant select, insert, update, delete on public.plan_items, public.plan_item_ticks, public.project_step_ticks to service_role;

-- Demo data: Tech Explorers' and Leadership Circle' plans as checklists, with Saturdays
-- (only if the group has no checklist yet)
insert into public.plan_items (class_id, phase, title, kind, due_on, position)
select c.id, v.phase, v.title, v.kind, v.due_on::date, v.position
from public.classes c
cross join (values
  ('Getting Started', 'Meet the group and choose a problem to solve', 'each', '2026-10-24', 1),
  ('Getting Started', 'Sketch the app screens on paper first', 'each', '2026-11-21', 2),
  ('Building It', 'Learn the basics of HTML and CSS', 'each', '2027-01-09', 3),
  ('Building It', 'Build the first page together', 'each', '2027-02-06', 4),
  ('Building It', 'Workshop: a local tech company shows how they plan a website', 'event', '2026-11-21', 5),
  ('Finishing Strong', 'Test it with friends and improve it', 'each', '2027-03-13', 6),
  ('Finishing Strong', 'Celebration: share it with families', 'event', '2027-04-17', 7)
) as v(phase, title, kind, due_on, position)
where c.name = 'Tech Explorers'
  and not exists (select 1 from public.plan_items i where i.class_id = c.id);

insert into public.plan_items (class_id, phase, title, kind, due_on, position)
select c.id, v.phase, v.title, v.kind, v.due_on::date, v.position
from public.classes c
cross join (values
  ('', 'Practice speaking in small groups', 'each', '2027-01-09', 1),
  ('', 'Site visit: see how a local organization runs its events', 'event', '2027-02-06', 2),
  ('', 'Plan the event together, with a role for everyone', 'each', '2027-03-13', 3),
  ('', 'Celebration: run the event and share what we learned', 'event', '2027-04-17', 4)
) as v(phase, title, kind, due_on, position)
where c.name = 'Leadership Circle'
  and not exists (select 1 from public.plan_items i where i.class_id = c.id);

-- Saving a checklist all at once (from the code review): delete the removed items (their ticks go
-- with them), update the kept ones and add the new ones in one transaction, so a failure can't
-- leave half a list. Only our server calls it (after its checks and the automatic check).
create or replace function public.save_plan_checklist(p_class uuid, p_items jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  r jsonb;
  n integer := 0;
  keep uuid[];
begin
  select coalesce(array_agg((e->>'id')::uuid), '{}') into keep
  from jsonb_array_elements(p_items) e
  where e->>'id' is not null
    and exists (select 1 from public.plan_items x where x.id = (e->>'id')::uuid and x.class_id = p_class);
  delete from public.plan_items where class_id = p_class and not (id = any(keep));
  for r in select * from jsonb_array_elements(p_items) loop
    n := n + 1;
    if r->>'id' is not null and (r->>'id')::uuid = any(keep) then
      update public.plan_items
        set phase = r->>'phase', title = r->>'title', kind = r->>'kind', due_on = nullif(r->>'dueOn', '')::date, position = n
        where id = (r->>'id')::uuid;
    else
      insert into public.plan_items (class_id, phase, title, kind, due_on, position)
        values (p_class, r->>'phase', r->>'title', r->>'kind', nullif(r->>'dueOn', '')::date, n);
    end if;
  end loop;
end
$$;
revoke all on function public.save_plan_checklist(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.save_plan_checklist(uuid, jsonb) to service_role;
