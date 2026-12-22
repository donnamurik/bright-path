-- =====================================================================
-- Community rules on first login:
--  - Everyone sees the community rules the first time they log in, and agrees before using
--    the app. The app records when they agreed and which version of the rules they saw.
--  - When the rules change in a way that matters (for example once the program director approves the
--    final wording, or new promises are added), RULES_VERSION in
--    src/lib/community-rules-text.ts goes up by one and everyone sees the rules again.
--  - Only our server records an agreement (after checking who is logged in), so nobody can
--    mark someone else, or skip the rules from the browser: policies.sql adds both columns
--    to the profile guard (the fields only admins and our server may change).
--
-- Run once in the Supabase SQL Editor, then re-run policies.sql and test-policies.sql.
-- Safe to run again. Nobody is marked as agreed here: every login sees the rules once.
-- =====================================================================

-- When they last agreed (empty: not yet)
alter table public.profiles add column if not exists rules_accepted_at timestamptz;

-- Which version of the rules they agreed to (empty: none yet)
alter table public.profiles add column if not exists rules_version integer;
