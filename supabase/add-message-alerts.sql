-- =====================================================================
-- Notification Settings and new-message alerts.
--  - profiles.message_alerts: does this person get an email when there's a new message in one of
--    their chats? null means "the default for their role": OFF for students, mentors and parents (they
--    turns it on themselves: no pull-back, teen guidelines), ON for facilitators and admins.
--    Each person can change their own (the profile guard in policies.sql doesn't lock it), like
--    email_opt_in.
--  - message_alert_state: when each person was last alerted about each conversation, and when they
--    last opened it, so they get at most one alert per conversation until they open it.
--    place is 'group:<group id>' or 'direct:<conversation id>'. Only our server reads and writes
--    it (secret key); each person may read their own rows.
--  - Alerts never include the message, and none are sent during quiet hours (src/lib/quiet-hours.ts).
--
-- Run once in the Supabase SQL Editor, then the message alerts section of policies.sql
-- (or all of policies.sql, which is safe to re-run). Safe to run again.
-- =====================================================================

alter table public.profiles add column if not exists message_alerts boolean;

create table if not exists public.message_alert_state (
  profile_id  uuid not null references public.profiles(id) on delete cascade,
  place       text not null check (place ~ '^(group|direct):[0-9a-f-]{36}$'),
  alerted_at  timestamptz,
  opened_at   timestamptz,
  primary key (profile_id, place)
);

alter table public.message_alert_state enable row level security;
grant select on public.message_alert_state to authenticated;
grant select, insert, update, delete on public.message_alert_state to service_role;
-- Note: nothing is granted to "anon" (logged-out visitors), on purpose.

-- Check: the new column and the locked table
select
  exists (select 1 from information_schema.columns
          where table_schema = 'public' and table_name = 'profiles' and column_name = 'message_alerts') as has_setting,
  (select relrowsecurity from pg_class where relname = 'message_alert_state') as table_locked;
