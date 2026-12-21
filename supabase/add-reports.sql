-- =====================================================================
-- Reports and admin actions in Community.
--  - reports: anyone can report a post or comment (the Report button). Each person reports
--    an item once. Only admins read reports, on the Review tab; nobody else sees who
--    reported what.
--  - moderation_actions: a record of every admin action (hide, show again, remove,
--    "no action needed"): who, what and when. The start of the audit log.
--  - Both keep a copy of the reported or removed text, so staff can still see it after a
-- post or comment is removed. (How long it's kept: .)
--  - Only our server (secret key) adds or changes rows. Admins can read them.
--
-- Run once in the Supabase SQL Editor, after add-community.sql and BEFORE policies.sql
-- (policies.sql adds the rules that let admins read). Safe to run again.
-- =====================================================================

create table if not exists public.reports (
  id           uuid primary key default gen_random_uuid(),
  created_at   timestamptz not null default now(),
  reporter_id  uuid references public.profiles(id) on delete set null,
  kind         text not null check (kind in ('post', 'comment')),
  -- The reported item. Set to null if it's removed later; the copy below stays.
  post_id      uuid references public.posts(id) on delete set null,
  comment_id   uuid references public.comments(id) on delete set null,
  author_id    uuid references public.profiles(id) on delete set null,  -- who wrote the item
  content      text not null,  -- a copy of the reported text, for staff
  reason       text not null check (reason in ('unkind', 'safety', 'personal', 'other')),
  note         text check (char_length(note) <= 500),
  status       text not null default 'open' check (status in ('open', 'actioned', 'dismissed')),
  resolved_at  timestamptz,
  resolved_by  uuid references public.profiles(id) on delete set null
);

-- One report per person per item
create unique index if not exists reports_one_per_post_idx on public.reports (reporter_id, post_id)
  where kind = 'post';
create unique index if not exists reports_one_per_comment_idx on public.reports (reporter_id, comment_id)
  where kind = 'comment';
-- The Review tab lists open reports
create index if not exists reports_open_idx on public.reports (created_at desc) where status = 'open';

create table if not exists public.moderation_actions (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  admin_id    uuid references public.profiles(id) on delete set null,
  action      text not null check (action in ('hide', 'show', 'remove', 'dismiss')),
  kind        text not null check (kind in ('post', 'comment')),
  -- No links to posts or comments here: a removed item is gone, but its record stays
  item_id     uuid not null,
  author_id   uuid references public.profiles(id) on delete set null,
  content     text,  -- a copy of the text when it was hidden or removed
  report_id   uuid references public.reports(id) on delete set null,
  note        text
);
create index if not exists moderation_actions_created_at_idx on public.moderation_actions (created_at desc);

-- Locked by default: only the rules in policies.sql let admins read
alter table public.reports enable row level security;
alter table public.moderation_actions enable row level security;
revoke all on public.reports, public.moderation_actions from anon, authenticated;
grant select, insert, update, delete on public.reports, public.moderation_actions to service_role;
grant select on public.reports, public.moderation_actions to authenticated;
-- Note: logged-in people can't add, change or delete rows (only our server can), on purpose.

-- Check: both tables are there
select 'reports' as table_name, count(*) from public.reports
union all
select 'moderation_actions', count(*) from public.moderation_actions;
