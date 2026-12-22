-- LinkedIn links on adults' profiles: mentors, facilitators
-- and admins can add a link to their own public LinkedIn page. Students' links wait for the program director
--, so the view never shows a student's (or a mentor who is also a program participant's),
-- even if one were saved (their own login could save one; the view still hides it). Only
-- https://www.linkedin.com/in/... pages are accepted.
-- The view is the same as in full-names.sql plus linkedin_url (also in supabase/policies.sql).
-- Safe to run again.
alter table public.profiles add column if not exists linkedin_url text;
alter table public.profiles drop constraint if exists profiles_linkedin_url_check;
alter table public.profiles add constraint profiles_linkedin_url_check
  check (linkedin_url is null or linkedin_url ~ '^https://www\.linkedin\.com/in/[A-Za-z0-9_%-]{3,100}/?$');

create or replace view public.profile_cards
with (security_invoker = false)
as
  select p.id,
         p.first_name,
         p.last_name,
         p.role, p.avatar, p.bio, p.interests,
         p.nickname, p.pronouns, p.career_fields, p.ask_me_about,
         p.mentor_kind, p.is_peer_leader,
         case when p.role in ('mentor', 'instructor', 'admin') and not p.is_participant then p.linkedin_url end as linkedin_url
  from public.profiles p
  where private.can_see_profile(p.id);

revoke all on public.profile_cards from anon, authenticated;
grant select on public.profile_cards to authenticated;
