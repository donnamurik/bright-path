-- =====================================================================
-- One-on-one messages between students (Messages part 2, 15 and 25):
--  - Only between students. No private adult-to-student messages (Settled Plan; mentor
--    contact rule). Text only, no read receipts.
--  - OFF until a student turns them on (profiles.direct_messages_on), and two students can message
--    only when BOTH have turned them on.
--  - Blocks work both ways, like the group chats.
--  - Staff can read them, and the students are told so. Every message goes through the automatic
--    check first; only our server adds messages.
-- The messages themselves go in chat_messages (with a conversation instead of a group), so the
-- automatic check, Report, Review, admin Remove and the audit log all work the same way.
--
-- Run once in the Supabase SQL Editor (after add-group-chat.sql), then re-run policies.sql and
-- test-policies.sql. Safe to run again.
-- =====================================================================

-- Their choice, off by default. Only they change it (the app saves it for them; it isn't in the
-- profile guard's list of fields only admins may change, since it's their own setting).
alter table public.profiles add column if not exists direct_messages_on boolean not null default false;

create table if not exists public.direct_conversations (
  id          uuid primary key default gen_random_uuid(),
  -- The two students, in a fixed order, so a pair has only one conversation
  student_a      uuid not null references public.profiles(id) on delete cascade,
  student_b      uuid not null references public.profiles(id) on delete cascade,
  created_at  timestamptz not null default now(),
  constraint direct_conversations_order check (student_a < student_b),
  constraint direct_conversations_pair unique (student_a, student_b)
);

alter table public.direct_conversations enable row level security;

-- Is this one of my conversations, and are we both still students? If one of us
-- becomes, say, a college mentor, the conversation closes: never a private adult-to-student
-- channel (code review, Nov 25). Security definer, so the rules can use it.
create or replace function private.in_direct(conversation uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.direct_conversations d
    join public.profiles pa on pa.id = d.student_a
    join public.profiles pb on pb.id = d.student_b
    where d.id = conversation
      and private.my_profile_id() in (d.student_a, d.student_b)
      and pa.role = 'student' and pb.role = 'student')
$$;
revoke all on function private.in_direct(uuid) from public;
grant execute on function private.in_direct(uuid) to authenticated;

drop policy if exists "read: the two students, admins" on public.direct_conversations;
create policy "read: the two students, admins" on public.direct_conversations
  for select to authenticated
  using (private.in_direct(id) or private.is_admin());

grant select on public.direct_conversations to authenticated;
grant select, insert, update, delete on public.direct_conversations to service_role;

-- A message belongs to a group's chat OR a one-on-one conversation, never both
alter table public.chat_messages alter column class_id drop not null;
alter table public.chat_messages add column if not exists conversation_id uuid
  references public.direct_conversations(id) on delete cascade;
alter table public.chat_messages drop constraint if exists chat_messages_one_place;
alter table public.chat_messages add constraint chat_messages_one_place
  check ((class_id is null) <> (conversation_id is null));
create index if not exists chat_messages_conversation_idx on public.chat_messages (conversation_id, created_at desc);

-- Read: a group's chat (people in the group, cleared mentors) or my own one-on-one
-- conversation; admins read everything. Never messages by someone in a block with me, or by an
-- uncleared mentor (private.chat_author_visible, add-group-chat.sql).
drop policy if exists "read: people in the group" on public.chat_messages;
drop policy if exists "read: the group or the two students" on public.chat_messages;
create policy "read: the group or the two students" on public.chat_messages
  for select to authenticated
  using (
    (
      (class_id is not null and private.in_group(class_id) and private.mentor_cleared())
      or (conversation_id is not null and (private.in_direct(conversation_id) or private.is_admin()))
    )
    and private.chat_author_visible(author_id)
  );
