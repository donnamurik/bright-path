-- =====================================================================
-- Comments can be edited by the person who wrote them.
-- Adds the time a comment was last edited, so it can show "(edited)".
-- An edited comment goes through automatic moderation again, on our server.
--
-- Run once in the Supabase SQL Editor, after add-community.sql. Safe to run again.
-- =====================================================================

alter table public.comments add column if not exists edited_at timestamptz;

-- Check: should list edited_at
select column_name, data_type from information_schema.columns
where table_schema = 'public' and table_name = 'comments' and column_name = 'edited_at';
