-- =====================================================================
-- The Claude check (src/lib/moderate.ts): a new reason for holding something.
--  - check: the Claude check didn't answer, timed out, or declined to review the text, so it's
--    held for a staff member on Review instead of going out unchecked.
--
-- Run once in the Supabase SQL Editor. Safe to run again.
-- =====================================================================

alter table public.moderation_checks drop constraint if exists moderation_checks_category_check;
alter table public.moderation_checks add constraint moderation_checks_category_check
  check (category in ('ok', 'safety', 'contact', 'language', 'unkind', 'pattern', 'photo', 'check'));

select category, count(*) from public.moderation_checks group by 1 order by 1;
