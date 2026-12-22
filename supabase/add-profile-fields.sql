-- =====================================================================
-- More profile fields (decided Nov 10). All optional.
--  - nickname:      "What should people call you?" (shown instead of the first name)
--  - pronouns:      for example she/her or they/them
--  - career_fields: the Bright Path career fields they're curious about
--  - ask_me_about:  short, for example "my dog" or "anime"
-- The avatar and bio columns already exist (schema.sql).
--
-- Run once in the Supabase SQL Editor, after add-news.sql and BEFORE policies.sql
-- (policies.sql shows these fields in the profile_cards view). Safe to run again.
-- People can change these on their own profile: the guard in policies.sql only
-- protects role, name, email, phone, login link and the demo flag.
-- =====================================================================

alter table public.profiles
  add column if not exists nickname      text check (nickname is null or char_length(nickname) between 1 and 30),
  add column if not exists pronouns      text check (pronouns is null or char_length(pronouns) between 1 and 30),
  add column if not exists career_fields text[] not null default '{}'
    check (career_fields <@ array['healthcare', 'business', 'tech', 'creative', 'not_sure']::text[]),
  add column if not exists ask_me_about  text check (ask_me_about is null or char_length(ask_me_about) between 1 and 100);

comment on column public.profiles.career_fields is
  'Bright Path career fields (the sign-up system registration): healthcare = Healthcare & Life Sciences, business = Professional & Business Services, tech = Technology & Innovation, creative = Creative & Social Impact, not_sure = Not sure yet.';

-- Check
select column_name, data_type from information_schema.columns
where table_schema = 'public' and table_name = 'profiles'
  and column_name in ('nickname', 'pronouns', 'career_fields', 'ask_me_about', 'avatar', 'bio', 'interests')
order by column_name;
