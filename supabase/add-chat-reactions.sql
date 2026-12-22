-- =====================================================================
-- Reactions on chat messages: the same four as on staff notices to
-- parents (👍 ❤️ 👏 🙏), in group chats and students' one-on-one conversations. One reaction per
-- person per message; pressing it again takes it back.
--
-- Who can see a reaction: anyone who can see the message (the chat_messages rule decides), and
-- never a reaction by someone in a block with them or by an uncleared mentor
-- (private.chat_author_visible, the same as the messages). Admins see everything.
-- Only our server adds or removes reactions, after the same checks as sending a message
-- (src/app/messages/chat-reaction-actions.ts), so there are no insert, update or delete rules.
-- Removed with the message (on delete cascade) and with the person (the data clean-up deletes
-- the profile, which cascades).
-- Safe to run again.
-- =====================================================================

create table if not exists public.chat_reactions (
  message_id  uuid not null references public.chat_messages(id) on delete cascade,
  person_id   uuid not null references public.profiles(id) on delete cascade,
  kind        text not null check (kind in ('thumbs_up', 'heart', 'clap', 'thanks')),
  created_at  timestamptz not null default now(),
  primary key (message_id, person_id)
);

-- Who reacted, for the data clean-up and "remove everything about a person"
create index if not exists chat_reactions_person_idx on public.chat_reactions (person_id);

alter table public.chat_reactions enable row level security;

drop policy if exists "read: people who can see the message" on public.chat_reactions;
create policy "read: people who can see the message" on public.chat_reactions
  for select to authenticated
  using (
    exists (select 1 from public.chat_messages m where m.id = message_id)
    and private.chat_author_visible(person_id)
  );

revoke all on public.chat_reactions from anon, authenticated;
grant select on public.chat_reactions to authenticated;
grant select, insert, update, delete on public.chat_reactions to service_role;
