-- =====================================================================
-- Community: blocks and mentor clearance in the database too (from a security review,
-- Dec 12). The app already hides posts and comments by someone in a block with you, and by a
-- mentor whose clearance isn't complete, and keeps an uncleared mentor out of Community. Until
-- now the database rules only checked groups, so someone using their login to ask the database
-- directly, outside the app, could see what the app hides. These rules now say the same as the
-- app, using the chat rules' helper (private.chat_author_visible, in add-group-chat.sql):
--  - you never see a post or comment by someone in a block with you, or by an uncleared mentor
--  - an uncleared mentor sees no one else's posts or comments
-- Your own posts, and admins, are unchanged. The same rules are in supabase/policies.sql.
-- (The database is a little stricter: it honours any block, while the app's blocks are only
-- between students, so in practice they say the same.)
-- Safe to run again.
-- =====================================================================

drop policy if exists "read: visible posts for me, my own, admins" on public.posts;
create policy "read: visible posts for me, my own, admins" on public.posts
  for select to authenticated
  using (private.is_admin()
         or author_id = private.my_profile_id()
         or (status = 'visible'
             and private.mentor_cleared()
             and private.can_see_community(class_id)
             and private.chat_author_visible(author_id)));

drop policy if exists "read: visible comments for me, my own, admins" on public.comments;
create policy "read: visible comments for me, my own, admins" on public.comments
  for select to authenticated
  using (private.is_admin()
         or author_id = private.my_profile_id()
         or (status = 'visible'
             and private.mentor_cleared()
             and private.chat_author_visible(author_id)
             and exists (
               select 1 from public.posts p
               where p.id = post_id and p.status = 'visible'
                 and private.can_see_community(p.class_id)
                 and private.chat_author_visible(p.author_id))));
