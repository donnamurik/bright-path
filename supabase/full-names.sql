-- Full names for everyone: students see each other's full
-- names, as on the Bright Path site. Until now the view showed students (and mentors who are program
-- participants) to other people as first name and last initial. Who can see a profile at all
-- (private.can_see_profile) is unchanged, and email and phone are still never in the view.
-- The same change is in supabase/policies.sql. src/lib/community.ts getAuthors matches it.
-- REPLACED (Dec 12): add-linkedin-links.sql recreates this view with one more column, so run
-- that one instead; this file would fail once it has run (a view can't lose a column).
create or replace view public.profile_cards
with (security_invoker = false)
as
  select p.id,
         p.first_name,
         p.last_name,
         p.role, p.avatar, p.bio, p.interests,
         p.nickname, p.pronouns, p.career_fields, p.ask_me_about,
         p.mentor_kind, p.is_peer_leader
  from public.profiles p
  where private.can_see_profile(p.id);

revoke all on public.profile_cards from anon, authenticated;
grant select on public.profile_cards to authenticated;
