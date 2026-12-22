-- =====================================================================
-- Group chats (Messages part 1): one chat for each Bright Path
-- group, for its students, its facilitators and its cleared mentors. Admins can read every chat.
-- Parents aren't in group chats.
--  - Text only for now (Settled Plan, Nov 10). Mentors reach students only here, where staff can
--    always read it: the in-app version of "email their program email address with programs@ copied"
--    (the mentor contact rule). No private adult-to-student messages.
--  - Every message goes through the automatic check first. A message the check stops is never
--    saved as a message: the writer is told why, and a held one's text waits for staff on Review
--    ("Plan, Private Text and Chat Alerts"), with safety signals emailed to admins right away.
--  - Only our server adds messages (after the check). Admins can remove one (logged).
--  - Reports: a message can be reported like a post or comment (kind 'message').
--
-- Run once in the Supabase SQL Editor, then re-run policies.sql and test-policies.sql.
-- Safe to run again.
-- =====================================================================

create table if not exists public.chat_messages (
  id                   uuid primary key default gen_random_uuid(),
  class_id             uuid not null references public.classes(id) on delete cascade,
  author_id            uuid references public.profiles(id) on delete set null,
  body                 text not null check (char_length(body) between 1 and 1000),
  created_at           timestamptz not null default now(),
  moderation_check_id  uuid references public.moderation_checks(id) on delete set null
);

-- A group's chat, newest first
create index if not exists chat_messages_class_idx on public.chat_messages (class_id, created_at desc);

alter table public.chat_messages enable row level security;

-- May I see messages by this person? (code review, Nov 25) Not a mentor whose clearance isn't
-- complete, and no block between us either way. Always: my own, and
-- admins see everything (to moderate it).
create or replace function private.chat_author_visible(author uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select author is null
      or author = private.my_profile_id()
      or private.is_admin()
      or (
        not exists (
          select 1 from public.profiles p
          where p.id = author and p.role = 'mentor' and not p.training_complete)
        and not exists (
          select 1 from public.blocks b
          where (b.blocker_id = private.my_profile_id() and b.blocked_id = author)
             or (b.blocked_id = private.my_profile_id() and b.blocker_id = author))
      )
$$;
revoke all on function private.chat_author_visible(uuid) from public;
grant execute on function private.chat_author_visible(uuid) to authenticated;

-- Read: people in the group (its students, facilitators and mentors) and admins, and a mentor only
-- once cleared (training and screening). Parents aren't in groups. Not messages by an
-- uncleared mentor, or by someone in a block with me.
drop policy if exists "read: people in the group" on public.chat_messages;
create policy "read: people in the group" on public.chat_messages
  for select to authenticated
  using (private.in_group(class_id) and private.mentor_cleared() and private.chat_author_visible(author_id));
-- No insert, update or delete rules: only our server adds or removes messages.

grant select on public.chat_messages to authenticated;
grant select, insert, update, delete on public.chat_messages to service_role;

-- Reports on a chat message, like posts and comments (one report per person per message)
alter table public.reports add column if not exists message_id uuid references public.chat_messages(id) on delete set null;
alter table public.reports drop constraint if exists reports_kind_check;
alter table public.reports add constraint reports_kind_check check (kind in ('post', 'comment', 'message'));
create unique index if not exists reports_one_per_message_idx on public.reports (reporter_id, message_id)
  where kind = 'message';

-- Admin actions on a chat message (removed by an admin), for the audit log
alter table public.moderation_actions drop constraint if exists moderation_actions_kind_check;
alter table public.moderation_actions add constraint moderation_actions_kind_check
  check (kind in ('post', 'comment', 'person', 'message'));
