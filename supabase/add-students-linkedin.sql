-- Students' LinkedIn links: a student
-- 16 or older may add their LinkedIn link to their profile after ticking "I'm 16 or older" (LinkedIn's
-- own minimum age). The app never asks for their birth date (Nov 6): only this tick, kept in
-- linkedin_age_ok. The view shows a student's link only with that tick; adults' links as before.
-- Seen by the same people who can see their profile card (their groups, their mentor, their family).
-- Safe to run again. Replaces the view in add-linkedin-links.sql.
alter table public.profiles add column if not exists linkedin_age_ok boolean not null default false;

create or replace view public.profile_cards
with (security_invoker = false)
as
  select p.id,
         p.first_name,
         p.last_name,
         p.role, p.avatar, p.bio, p.interests,
         p.nickname, p.pronouns, p.career_fields, p.ask_me_about,
         p.mentor_kind, p.is_peer_leader,
         case
           when p.role in ('mentor', 'instructor', 'admin') and not p.is_participant then p.linkedin_url
           when p.role = 'student' and p.linkedin_age_ok then p.linkedin_url
         end as linkedin_url
  from public.profiles p
  where private.can_see_profile(p.id);

revoke all on public.profile_cards from anon, authenticated;
grant select on public.profile_cards to authenticated;
