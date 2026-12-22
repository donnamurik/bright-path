-- =====================================================================
-- My Path, with My Portfolio (decided Nov 24).
-- Private to each student (Settled Plan): nobody else sees it in the app, not mentors, staff or
-- parents. (An admin using "View as" sees the demo student's, read only.)
--  - my_path: their first and second cluster choice, their stage (Discovering, Focusing or Going Deeper), the
--    career wheel areas that interest them, their roadmap (now, near future, longer term), their top
--    3 values and their mission statement.
--  - portfolio_items: their portfolio checklist (the pieces for their tier), each ticked when
--    done, with an optional short private note.
--  - Private text isn't held for unkind words or contact details (only they see it), but
--    safety signals are recorded (moderation_checks kind 'private') and alert staff, as with
--    private reminders. The page says so.
--  - Only our server saves, after checking they're a student and the item is theirs.
--
-- Run once in the Supabase SQL Editor, BEFORE policies.sql. Safe to run again.
-- =====================================================================

create table if not exists public.my_path (
  student_id     uuid primary key references public.profiles(id) on delete cascade,
  first_choice   text,
  second_choice  text,
  stage          text,
  interests      text[] not null default '{}',
  roadmap_now    text,
  roadmap_near   text,
  roadmap_later  text,
  values_chosen  text[] not null default '{}',
  mission        text,
  updated_at     timestamptz not null default now(),
  constraint my_path_choices check (
    (first_choice is null or first_choice in ('healthcare', 'business', 'tech', 'creative')) and
    (second_choice is null or second_choice in ('healthcare', 'business', 'tech', 'creative'))),
  constraint my_path_stage check (stage is null or stage in ('explorer', 'navigator', 'pathfinder')),
  constraint my_path_interests_count check (cardinality(interests) <= 100),
  constraint my_path_values_count check (cardinality(values_chosen) <= 3),
  constraint my_path_roadmap_length check (
    coalesce(char_length(roadmap_now), 0) <= 500 and
    coalesce(char_length(roadmap_near), 0) <= 500 and
    coalesce(char_length(roadmap_later), 0) <= 500),
  constraint my_path_mission_length check (mission is null or char_length(mission) <= 1000)
);

create table if not exists public.portfolio_items (
  student_id  uuid not null references public.profiles(id) on delete cascade,
  item_key    text not null,
  done_at     timestamptz,
  note        text,
  updated_at  timestamptz not null default now(),
  primary key (student_id, item_key),
  constraint portfolio_items_key_length check (char_length(item_key) between 1 and 60),
  constraint portfolio_items_note_length check (note is null or char_length(note) <= 500)
);

-- The whole career wheel can be ticked (72 areas today), with room to grow
alter table public.my_path drop constraint if exists my_path_interests_count;
alter table public.my_path add constraint my_path_interests_count check (cardinality(interests) <= 100);

-- The automatic check records safety signals in private text too
alter table public.moderation_checks drop constraint if exists moderation_checks_kind_check;
alter table public.moderation_checks add constraint moderation_checks_kind_check
  check (kind in ('profile', 'post', 'comment', 'message', 'group', 'private'));

-- Locked by default: only the rules in policies.sql let people read (only the student themselves).
-- Only our server (the secret key) adds or changes rows.
alter table public.my_path enable row level security;
alter table public.portfolio_items enable row level security;
revoke all on public.my_path, public.portfolio_items from anon, authenticated;
grant select on public.my_path, public.portfolio_items to authenticated;
grant select, insert, update, delete on public.my_path, public.portfolio_items to service_role;

-- No demo data: each demo student starts with an empty My Path.
select 'my_path ready' as result;
