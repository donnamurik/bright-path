-- =====================================================================
-- Students' photos in Community (Dec 9: students can post photos).
-- Photos stay in Community only (group chats and one-on-one messages are text, emojis and
-- reactions). Built on the private photo folder from add-community-photos.sql.
--  - photo_permission: each student's photo permission, off by default. An admin ticks it on the
--    admin People page from the organization's media release, until the consent form or the sign-up system can supply
--    it. Only admins can change it (the guard in policies.sql).
--  - Every student's photo waits for a staff member on Review before anyone else sees it, with its
--    own reason: "photo". Photos are never sent to Claude (organization rule), so a person checks.
--
-- Run once in the Supabase SQL Editor, then re-run policies.sql and test-policies.sql.
-- Safe to run again.
-- =====================================================================

alter table public.profiles add column if not exists photo_permission boolean not null default false;
comment on column public.profiles.photo_permission is
  'Students only: may post photos in Community (from the organization''s media release). Set by admins on the People page.';

-- A new reason for holding something: a student's photo, waiting for a staff member
alter table public.moderation_checks drop constraint if exists moderation_checks_category_check;
alter table public.moderation_checks add constraint moderation_checks_category_check
  check (category in ('ok', 'safety', 'contact', 'language', 'unkind', 'pattern', 'photo'));

select count(*) filter (where photo_permission) as students_with_photo_permission from public.profiles where role = 'student';
