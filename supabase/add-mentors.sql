-- =====================================================================
-- GIM App Prototype — add mentors
-- Every student gets a mentor: a working professional in their project's field (corrected Nov 10). Mentors and students will
-- message inside the app only, after a parent consents.
--
-- Run AFTER schema.sql (and before policies.sql). Safe to re-run.
-- Only ADDS things: no existing data is changed or removed.
-- =====================================================================

-- 1. Allow a fifth role: mentor
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check
  check (role in ('student', 'parent', 'instructor', 'admin', 'mentor'));

-- 2. Mentor ↔ student pairings (admins create them, like guardian_links)
--    Each student has ONE mentor at a time; a mentor can have many students.
create table if not exists public.mentor_links (
  mentor_id   uuid not null references public.profiles(id) on delete cascade,
  student_id  uuid not null references public.profiles(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (mentor_id, student_id),
  unique (student_id),
  check (mentor_id <> student_id)
);
create index if not exists mentor_links_mentor_idx on public.mentor_links (mentor_id);

-- 3. Only pair a real mentor with a real student (catches mix-ups)
create or replace function public.check_mentor_link()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if not exists (select 1 from public.profiles where id = new.mentor_id and role = 'mentor') then
    raise exception 'mentor_id must be a profile with the role "mentor"';
  end if;
  if not exists (select 1 from public.profiles where id = new.student_id and role = 'student') then
    raise exception 'student_id must be a profile with the role "student"';
  end if;
  return new;
end;
$$;

drop trigger if exists check_mentor_link on public.mentor_links;
create trigger check_mentor_link
  before insert or update on public.mentor_links
  for each row execute function public.check_mentor_link();

-- 4. Lock the table, like every other table (rules are in policies.sql)
alter table public.mentor_links enable row level security;
grant select, insert, update, delete on public.mentor_links to service_role, authenticated;
-- Note: nothing is granted to "anon" (logged-out visitors), on purpose.

