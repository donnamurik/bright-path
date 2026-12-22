-- Peer Leader tag: peer leaders are 10th to 12th graders who apply,
-- are selected and trained (Bright Path site). Only admins tick it, on the admin People page; the
-- tag shows on their profile, person cards, group pages, chats and Community, in words.
--
-- Run once in the Supabase SQL Editor, then re-run policies.sql (its guard now also protects
-- is_peer_leader, and the profile_cards view now shares mentor_kind and is_peer_leader) and
-- test-policies.sql. Safe to run twice.

alter table public.profiles add column if not exists is_peer_leader boolean not null default false;

comment on column public.profiles.is_peer_leader is
  'Students only: a Bright Path peer leader. Set by admins on the admin People page.';
