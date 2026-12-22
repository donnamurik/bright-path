-- =====================================================================
-- Morning peer groups (Dec 15 and 16): about 10 to 12 students, mixed
-- grades and schools, the same all season, each led by a peer leader. The Kit calls the morning
-- group "the communication unit for the whole year."
--
-- A peer group is a group (classes row) with kind = 'peer', so its students (enrollments) can see
-- each other's names (profile_cards, the same rule as career groups; : the students
-- already know each other's full names) and share a group chat (chat_messages, the same rules,
-- Report and Review as career group chats; staff can always read it). leader_id is their peer
-- leader, who is also one of its students. Peer groups have no facilitators or mentors attached, so
-- nobody new can see a student's My Path. The app keeps them out of the Schedule, Projects, plan
-- tracking, Community, News, parent messages and My Students.
--
-- peer_checkins: the peer leader's attendance follow-up (Tuesday to Thursday before a Saturday,
-- "checked in with them"). Only the peer leader and admins see it. Only our server writes.
--
-- Run once in the Supabase SQL Editor, then re-run test-policies.sql. Safe to run again.
-- =====================================================================
alter table public.classes add column if not exists kind text not null default 'career'
  check (kind in ('career', 'peer'));
alter table public.classes add column if not exists leader_id uuid references public.profiles(id) on delete set null;

create table if not exists public.peer_checkins (
  class_id   uuid not null references public.classes(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  saturday   date not null,
  checked_by uuid references public.profiles(id) on delete set null,
  checked_at timestamptz not null default now(),
  primary key (class_id, student_id, saturday)
);

alter table public.peer_checkins enable row level security;

-- Is the signed-in person the peer leader of this group?
create or replace function private.leads_peer_group(class uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.classes c
    where c.id = class and c.kind = 'peer' and c.leader_id = private.my_profile_id()
  );
$$;

drop policy if exists "read: admins and the group's peer leader" on public.peer_checkins;
create policy "read: admins and the group's peer leader" on public.peer_checkins
  for select to authenticated using (private.is_admin() or private.leads_peer_group(class_id));
-- No insert, update or delete rules: only our server (secret key) changes check-ins.
revoke all on public.peer_checkins from anon, authenticated;
grant select on public.peer_checkins to authenticated;
grant select, insert, update, delete on public.peer_checkins to service_role;

-- A student is in one peer group at a time (from the code review): the database refuses a second
-- one, even if two admins add them at the same moment (the lock makes them take turns).
create or replace function private.one_peer_group()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.classes c where c.id = new.class_id and c.kind = 'peer') then
    perform pg_advisory_xact_lock(hashtext('peer-group:' || new.student_id::text));
    if exists (
      select 1 from public.enrollments e join public.classes c on c.id = e.class_id
      where e.student_id = new.student_id and c.kind = 'peer' and e.class_id <> new.class_id
    ) then
      raise exception 'They are already in a peer group' using errcode = '23505';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists enrollments_one_peer_group on public.enrollments;
create trigger enrollments_one_peer_group
  before insert or update on public.enrollments
  for each row execute function private.one_peer_group();
