-- =====================================================================
-- Staff-to-parent messages, "From the Bright Path Team".
--  - One-way: facilitators and admins send, never mentors (mentor contact rule). Parents read;
--    there are no replies in the app (questions go to programs@example.org).
--  - To one group's parents, all Bright Path parents (admins only), or one student's family.
--  - The parents it went to are saved when it's sent (parent_notice_recipients), so "Seen by
--    12 of 15" stays right even if a group changes later. seen_at is set when the parent opens
--    their Messages page with it on screen.
--  - An email copy, if sent, is logged in the messages table like other emails;
--    email_message_id links to that row, so its delivery status (from Bird) shows too.
--  - Everything is ADDED BY OUR SERVER (secret key), after the automatic safety check, never
--    straight from the browser. The browser can only read, following the rules in policies.sql.
--
-- Run once in the Supabase SQL Editor, then the parent notices section of policies.sql
-- (or all of policies.sql, which is safe to re-run). Safe to run again.
-- =====================================================================

create table if not exists public.parent_notices (
  id          uuid primary key default gen_random_uuid(),
  author_id   uuid references public.profiles(id) on delete set null,
  audience    text not null check (audience in ('group', 'all', 'family')),
  class_id    uuid references public.classes(id) on delete set null,   -- audience 'group'
  student_id  uuid references public.profiles(id) on delete set null,  -- audience 'family': the student
  title       text not null check (char_length(title) between 1 and 120),
  body        text not null check (char_length(body) between 1 and 2000),
  emailed     boolean not null default false,
  created_at  timestamptz not null default now()
);

create index if not exists parent_notices_created_at_idx on public.parent_notices (created_at desc);
create index if not exists parent_notices_class_idx on public.parent_notices (class_id);

create table if not exists public.parent_notice_recipients (
  notice_id         uuid not null references public.parent_notices(id) on delete cascade,
  parent_id         uuid not null references public.profiles(id) on delete cascade,
  seen_at           timestamptz,
  email_message_id  uuid references public.messages(id) on delete set null,
  primary key (notice_id, parent_id)
);

create index if not exists parent_notice_recipients_parent_idx on public.parent_notice_recipients (parent_id);

-- Locked by default: only the rules in policies.sql let anyone read. Nobody adds or changes
-- these from the browser: only our server does (secret key).
alter table public.parent_notices enable row level security;
alter table public.parent_notice_recipients enable row level security;
grant select on public.parent_notices, public.parent_notice_recipients to authenticated;
grant select, insert, update, delete on public.parent_notices, public.parent_notice_recipients to service_role;
-- Note: nothing is granted to "anon" (logged-out visitors), on purpose.

-- Check: both tables exist and are locked
select relname as table_name, relrowsecurity as locked
from pg_class where relname in ('parent_notices', 'parent_notice_recipients');
