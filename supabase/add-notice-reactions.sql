-- =====================================================================
-- Reactions on staff messages to families (Dec 10, approved the database change Dec 10).
--  - A parent can react to a message they received with one emoji (👍 ❤️ 👏 🙏), or take it back.
--  - Kept on their own row in parent_notice_recipients, so the existing read rules already fit:
--    they see only their own reaction; the sender, the group's facilitators and admins see everyone's
--    ("Who reacted"). Other families never see who reacted or how many (no public counts).
--  - Only our server changes it (secret key), after checking they received the message.
--  - Deleted with their row when the message or their account is deleted (on delete cascade).
--
-- Run once in the Supabase SQL Editor. Safe to run again.
-- =====================================================================

alter table public.parent_notice_recipients
  add column if not exists reaction text,
  add column if not exists reacted_at timestamptz;

alter table public.parent_notice_recipients drop constraint if exists parent_notice_recipients_reaction_check;
alter table public.parent_notice_recipients
  add constraint parent_notice_recipients_reaction_check
  check (reaction is null or reaction in ('thumbs_up', 'heart', 'clap', 'thanks'));

-- Check: the two new columns exist
select column_name, data_type
from information_schema.columns
where table_schema = 'public' and table_name = 'parent_notice_recipients' and column_name in ('reaction', 'reacted_at');
