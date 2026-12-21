-- =====================================================================
-- The review queue and the audit log.
--  - Staff can now ALLOW a post or comment that automatic moderation held ("being checked"):
--    it's published. The audit log records it as "allow".
--  - A held item's check (moderation_checks) records what staff decided: allow, hide or
--    remove (warn and suspend come with part 2).
-- Nothing else changes: no new tables, and the security rules stay the same.
--
-- Run once in the Supabase SQL Editor, after add-moderation.sql and add-reports.sql.
-- Safe to run again.
-- =====================================================================

alter table public.moderation_actions drop constraint if exists moderation_actions_action_check;
alter table public.moderation_actions add constraint moderation_actions_action_check
  check (action in ('hide', 'show', 'remove', 'dismiss', 'allow'));

alter table public.moderation_checks drop constraint if exists moderation_checks_review_action_check;
alter table public.moderation_checks add constraint moderation_checks_review_action_check
  check (review_action in ('allow', 'hide', 'remove', 'warn', 'suspend'));

-- The audit log lists actions newest first, filtered by admin or by action
create index if not exists moderation_actions_admin_idx on public.moderation_actions (admin_id, created_at desc);

-- Check: both rules are in place
select conname, pg_get_constraintdef(oid) as rule
from pg_constraint
where conname in ('moderation_actions_action_check', 'moderation_checks_review_action_check');
