-- =====================================================================
-- Remove the old Supabase starter-template table "profiles_old" (decided Nov 9).
-- It was kept "just in case" when the real profiles table was created
-- (supabase/fix-old-profiles.sql). Nothing uses it: no app code,
-- views, functions, triggers or foreign keys. Its template rule let anyone,
-- even logged-out visitors, read its one row, so it is removed.
--
-- One-time cleanup, already run on the prototype database on Nov 9, 2026.
-- Safe to run again. Doesn't touch the real profiles table or any login.
-- =====================================================================

drop table if exists public.profiles_old;

-- Check: should return no rows
select table_name from information_schema.tables
where table_schema = 'public' and table_name = 'profiles_old';
