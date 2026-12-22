-- =====================================================================
-- My Path: what staff see, and what students choose to share (to be
-- confirmed). Replaces the Nov 9 rule that My Path is private to the student alone.
--
--  - Their DIRECTION (stage, first and second career choice, Career Wheel interests): always seen by
--    their group's facilitators and admins, so staff can match students with mentors in their field.
--    If they turn on "Show my stage, career choices and interests on my profile", also by anyone
--    who can already see their profile (private.can_see_profile).
--  - Their ROADMAP, VALUES and MISSION (share_path) and their PORTFOLIO (share_portfolio): only they
--    sees them, unless they turn sharing on; then their group's facilitators, admins and their cleared
--    mentor (their group's mentor or their own mentor, once both clearance steps are done). NEVER
--    parents.
--  - Safety alerts from what they write still reach staff, whatever they choose (unchanged).
--
-- The my_path table itself stays readable only by the student (its rule is unchanged). Everyone
-- else reads through the my_path_cards view below, which shows each part only to the people
-- allowed to see it. Portfolio rows get one more rule for sharing. Only our server writes.
-- Safe to run again.
-- =====================================================================

alter table public.my_path add column if not exists show_on_profile boolean not null default false;
alter table public.my_path add column if not exists share_path boolean not null default false;
alter table public.my_path add column if not exists share_portfolio boolean not null default false;

-- Am I one of this student's staff: an admin, or a facilitator of a group they're in?
create or replace function private.is_her_staff(student uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.is_admin()
      or exists (
        select 1 from public.enrollments e
        join public.class_instructors ci on ci.class_id = e.class_id
        where e.student_id = student and ci.instructor_id = private.my_profile_id())
$$;

-- ...or their cleared mentor: their group's mentor or their own mentor, once both clearance steps are done
create or replace function private.is_her_staff_or_mentor(student uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.is_her_staff(student)
      or (
        exists (select 1 from public.profiles p where p.id = private.my_profile_id() and p.role = 'mentor' and p.training_complete)
        and (
          exists (
            select 1 from public.enrollments e
            join public.class_mentors cm on cm.class_id = e.class_id
            where e.student_id = student and cm.mentor_id = private.my_profile_id())
          or exists (
            select 1 from public.mentor_links ml
            where ml.student_id = student and ml.mentor_id = private.my_profile_id())
        ))
$$;

-- Has they shared their portfolio? (Read here, not through the my_path rule, which only they passe)
create or replace function private.shares_portfolio(student uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce((select m.share_portfolio from public.my_path m where m.student_id = student), false)
$$;

revoke all on function private.is_her_staff(uuid), private.is_her_staff_or_mentor(uuid), private.shares_portfolio(uuid) from public;
grant execute on function private.is_her_staff(uuid), private.is_her_staff_or_mentor(uuid), private.shares_portfolio(uuid) to authenticated;

-- What each person may see of a student's My Path: each part is null unless they may see it
create or replace view public.my_path_cards
with (security_invoker = false)
as
  select m.student_id,
         case when sees.direction then m.stage end as stage,
         case when sees.direction then m.first_choice end as first_choice,
         case when sees.direction then m.second_choice end as second_choice,
         case when sees.direction then m.interests end as interests,
         case when sees.path then m.roadmap_now end as roadmap_now,
         case when sees.path then m.roadmap_near end as roadmap_near,
         case when sees.path then m.roadmap_later end as roadmap_later,
         case when sees.path then m.values_chosen end as values_chosen,
         case when sees.path then m.mission end as mission,
         case when sees.self then m.show_on_profile end as show_on_profile,
         case when sees.self or sees.path then m.share_path end as share_path,
         case when sees.self or sees.portfolio then m.share_portfolio end as share_portfolio
  from public.my_path m
  cross join lateral (
    select
      m.student_id = private.my_profile_id() as self,
      m.student_id = private.my_profile_id()
        or private.is_her_staff(m.student_id)
        or (m.show_on_profile and private.can_see_profile(m.student_id)) as direction,
      m.student_id = private.my_profile_id()
        or (m.share_path and private.is_her_staff_or_mentor(m.student_id)) as path,
      m.student_id = private.my_profile_id()
        or (m.share_portfolio and private.is_her_staff_or_mentor(m.student_id)) as portfolio
  ) sees
  where sees.direction or sees.path or sees.portfolio;

revoke all on public.my_path_cards from anon, authenticated;
grant select on public.my_path_cards to authenticated;

-- Portfolio pieces: themselves, and (if they share them) their staff and cleared mentor. Never parents.
drop policy if exists "read: only the student themselves" on public.portfolio_items;
drop policy if exists "read: the student, and who they share with" on public.portfolio_items;
create policy "read: the student, and who they share with" on public.portfolio_items
  for select to authenticated
  using (student_id = private.my_profile_id()
         or (private.shares_portfolio(student_id) and private.is_her_staff_or_mentor(student_id)));
