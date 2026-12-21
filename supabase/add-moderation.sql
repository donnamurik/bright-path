-- =====================================================================
-- Automatic moderation. One row for every check of a post, comment,
-- message or profile field: what the result was and why. The Review tab
-- and the audit log read from here.
--  - The text itself is kept only when it was held or blocked (so staff can review it).
--    Text that went through ("sent") is never copied here.
--  - Only admins can read it. Nobody can add or change rows from the app's pages: only
--    our server (secret key) writes here.
--
-- Run once in the Supabase SQL Editor, BEFORE policies.sql (policies.sql adds the
-- security rule for this table). Safe to run again.
-- =====================================================================

create table if not exists public.moderation_checks (
  id             uuid primary key default gen_random_uuid(),
  created_at     timestamptz not null default now(),
  author_id      uuid references public.profiles(id) on delete set null,
  kind           text not null check (kind in ('profile', 'post', 'comment', 'message')),
  location       text,           -- which profile field, post or conversation
  outcome        text not null check (outcome in ('sent', 'held', 'blocked')),
  category       text not null check (category in ('ok', 'safety', 'contact', 'language', 'unkind', 'pattern')),
  reason         text,           -- what the writer was shown
  text           text,           -- only when held or blocked
  staff_alerted  boolean not null default false,
  -- Filled in by the Review tab
  reviewed_at    timestamptz,
  reviewed_by    uuid references public.profiles(id) on delete set null,
  review_action  text check (review_action in ('allow', 'hide', 'warn', 'suspend')),
  constraint moderation_text_only_when_needed check (outcome <> 'sent' or text is null)
);

create index if not exists moderation_checks_created_at_idx on public.moderation_checks (created_at desc);
-- The Review tab lists what's waiting for a staff member
create index if not exists moderation_checks_waiting_idx on public.moderation_checks (created_at desc)
  where outcome = 'held' and reviewed_at is null;

-- Locked by default: only the rule in policies.sql lets admins read
alter table public.moderation_checks enable row level security;
-- Remove any access Supabase gives new tables by default, then grant only what's needed
revoke all on public.moderation_checks from anon, authenticated;
grant select, insert, update on public.moderation_checks to service_role;
grant select on public.moderation_checks to authenticated;
-- Note: nothing is granted to "anon" (logged-out visitors), and logged-in people can't add,
-- change or delete rows (only our server can), on purpose.

-- Check: the table is there and empty or growing
select outcome, category, count(*) from public.moderation_checks group by 1, 2 order by 1, 2;
