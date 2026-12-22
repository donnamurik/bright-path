-- =====================================================================
-- Warnings and suspensions, for students only (decided Nov 19).
--  - Warn: the student sees a short reminder of the community rules the next time they open
--    the app, and taps OK (seen_at).
--  - Suspend: for a set time (placeholder lengths: 1 day or 1 week, src/lib/consequences.ts).
--    They can still read everything and use Report, but can't post, comment or react until it
--    ends (ends_at) or an admin lifts it (lifted_at).
--  - Only the student themselves and admins can read these rows. Only our server (secret key)
--    adds or changes them, after checking an admin is asking.
--  - Every warning, suspension and lift is also in the audit log (moderation_actions, with
--    kind 'person').
--
-- Run once in the Supabase SQL Editor, after add-reports.sql and add-review-queue.sql, and
-- BEFORE policies.sql (policies.sql adds the rule that lets people read their own rows).
-- Safe to run again.
-- =====================================================================

create table if not exists public.account_actions (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  -- The student. If their account is deleted, these go too.
  person_id   uuid not null references public.profiles(id) on delete cascade,
  admin_id    uuid references public.profiles(id) on delete set null,
  action      text not null check (action in ('warn', 'suspend')),
  -- Suspensions: when it ends, and whether an admin lifted it early
  ends_at     timestamptz,
  lifted_at   timestamptz,
  lifted_by   uuid references public.profiles(id) on delete set null,
  -- Warnings: when they tapped OK
  seen_at     timestamptz,
  -- What it was about, if anything (kept if that report or check is removed later)
  report_id   uuid references public.reports(id) on delete set null,
  check_id    uuid references public.moderation_checks(id) on delete set null,
  constraint account_actions_suspension_ends check (action <> 'suspend' or ends_at is not null)
);
create index if not exists account_actions_person_idx on public.account_actions (person_id, created_at desc);

-- Locked by default: only the rule in policies.sql lets people read
alter table public.account_actions enable row level security;
revoke all on public.account_actions from anon, authenticated;
grant select, insert, update, delete on public.account_actions to service_role;
grant select on public.account_actions to authenticated;

-- The audit log records warnings, suspensions and lifts too: about a person, not a post
alter table public.moderation_actions drop constraint if exists moderation_actions_action_check;
alter table public.moderation_actions add constraint moderation_actions_action_check
  check (action in ('hide', 'show', 'remove', 'dismiss', 'allow', 'warn', 'suspend', 'lift'));
alter table public.moderation_actions drop constraint if exists moderation_actions_kind_check;
alter table public.moderation_actions add constraint moderation_actions_kind_check
  check (kind in ('post', 'comment', 'person'));

-- Check: the table is there
select 'account_actions' as table_name, count(*) from public.account_actions;
