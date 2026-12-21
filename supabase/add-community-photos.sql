-- =====================================================================
-- A PRIVATE storage folder for photos in Community posts.
--  - Only mentors, facilitators and admins add photos; students don't (Settled Plan, Nov 10).
--  - Only our server reads and writes this folder, with the secret key, after it has removed
--    the photo's hidden data (location, camera details). There are no storage rules for
--    logged-in people, so nobody can upload or open a photo straight from the browser.
--  - People see a photo through a temporary link (good for one hour) that the server makes
--    only for posts they're allowed to see.
--  - Photos are never sent to Claude (organization rule).
--
-- Run once in the Supabase SQL Editor, after add-community.sql. Safe to run again.
-- =====================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('community-photos', 'community-photos', false, 4194304, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Check: should show one private folder (public = false)
select id, public, file_size_limit, allowed_mime_types from storage.buckets where id = 'community-photos';
