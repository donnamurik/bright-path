-- =====================================================================
-- Bright Path tiers, mentor kinds and mentor training (decided Nov 24):
--  - Students are in two tiers by grade: 9th-10th (explore clusters, with college mentors) and
--    11th-12th (one cluster for the year, with industry mentors). profiles.tier. Their exact
--    grade stays in the sign-up system.
--  - Mentors have a kind: industry mentor (working professionals, matched to a cluster) or
--    college mentor (near-peer students from local colleges).
--  - Mentors must finish training before ANY contact with students. Until an admin ticks
--    profiles.training_complete, the rules below show a mentor no students (and students don't see
--    them), and the app does the same.
--  - profiles.is_participant: ticked by an admin for a mentor who is also a student in the program,
--    so a student's protections apply (the last name shows as an initial). No ages or birth
--    dates are collected (decided Nov 6).
--  - Groups (classes) have a tier, and 11th-12th groups have a cluster.
--  Only admins change any of these (the guard in policies.sql), never the person themselves.
--
-- Run once in the Supabase SQL Editor, BEFORE policies.sql (which uses these columns).
-- Safe to run again.
-- =====================================================================

alter table public.profiles add column if not exists tier text;
alter table public.profiles drop constraint if exists profiles_tier_check;
alter table public.profiles add constraint profiles_tier_check check (tier is null or tier in ('9-10', '11-12'));

alter table public.profiles add column if not exists mentor_kind text;
alter table public.profiles drop constraint if exists profiles_mentor_kind_check;
alter table public.profiles add constraint profiles_mentor_kind_check check (mentor_kind is null or mentor_kind in ('industry', 'college'));

alter table public.profiles add column if not exists training_complete boolean not null default false;
-- The two clearance steps. Run add-mentor-clearance.sql after this file: it makes
-- training_complete a column the database works out from these two.
alter table public.profiles add column if not exists screening_complete boolean not null default false;
alter table public.profiles add column if not exists certificate_received boolean not null default false;
alter table public.profiles add column if not exists is_participant boolean not null default false;

alter table public.classes add column if not exists tier text;
alter table public.classes drop constraint if exists classes_tier_check;
alter table public.classes add constraint classes_tier_check check (tier is null or tier in ('9-10', '11-12'));

-- The cluster of an 11th-12th group (the career fields in src/lib/profile-fields.ts)
alter table public.classes add column if not exists cluster text;
alter table public.classes drop constraint if exists classes_cluster_check;
alter table public.classes add constraint classes_cluster_check
  check (cluster is null or cluster in ('healthcare', 'business', 'tech', 'creative'));

-- ---------------------------------------------------------------------
-- Demo data (fake, for the prototype). Safe to run again.
-- ---------------------------------------------------------------------
update public.classes set tier = '11-12', cluster = 'tech' where name = 'Tech Explorers';
update public.classes set tier = '9-10', cluster = null where name = 'Leadership Circle';

-- Both demo mentors are cleared (both clearance steps done)
update public.profiles set mentor_kind = 'industry', screening_complete = true, certificate_received = true
where lower(email) = 'delivered+mentor1@messagebird.dev';   -- Riley Mentor
update public.profiles set mentor_kind = 'college', screening_complete = true, certificate_received = true
where lower(email) = 'delivered+mentor2@messagebird.dev';   -- Casey Mentor

-- Demo students: Test Student A and B in 11th-12th, any other demo students in 9th-10th
update public.profiles set tier = '11-12'
where role = 'student' and is_demo and lower(email) in ('delivered+studenta@messagebird.dev', 'delivered+studentb@messagebird.dev');
update public.profiles set tier = '9-10'
where role = 'student' and is_demo and tier is null;

-- Check
select role, first_name, tier, mentor_kind, training_complete, is_participant
from public.profiles where role in ('student', 'mentor') order by role, first_name;
