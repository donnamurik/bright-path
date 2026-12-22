-- =====================================================================
-- Block, as part of Report (decided Nov 19).
--  - There's no Mute, and nobody can block staff or mentors: adults' posts always reach
--    every student, and a concern about an adult goes through Report.
--  - When a student reports another student's post or comment, they can also block that
--    student while staff look into it. The block is saved with the report (report_id), so
--    staff see it on the Review tab and can follow up in person.
--  - A block works both ways: the two students no longer see each other's posts and
--    comments in Community (and later can't message each other one-on-one). Nobody is told.
--    Admins and the Review tab always see everything. News is never affected.
--  - Only our server (secret key) adds or removes rows, after checking who's asking
--    (src/app/community/moderation-actions.ts, src/app/blocked/actions.ts). Each student
--    can read their own list; admins can read every list, for safety reviews.
--
-- Run once in the Supabase SQL Editor, after add-reports.sql and BEFORE policies.sql
-- (policies.sql adds the rules that let people read their own list). Safe to run again.
-- =====================================================================

create table if not exists public.blocks (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  -- When a person's account is deleted, their list (and others' rows about them) go too
  blocker_id  uuid not null references public.profiles(id) on delete cascade,
  blocked_id  uuid not null references public.profiles(id) on delete cascade,
  -- The report the block came with. Kept if the report is later deleted (then null).
  report_id   uuid references public.reports(id) on delete set null,
  constraint blocks_not_self check (blocker_id <> blocked_id),
  constraint blocks_one_per_pair unique (blocker_id, blocked_id)
);

-- Nov 19: an earlier version of this file had Mute as well. Bring it up to date: old mutes are
-- removed (they must not turn into blocks), then the column that said "mute" or "block" goes.
do $$
begin
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'blocks' and column_name = 'kind') then
    delete from public.blocks where kind = 'mute';
  end if;
end $$;
alter table public.blocks drop column if exists kind;
alter table public.blocks add column if not exists report_id uuid references public.reports(id) on delete set null;
drop index if exists public.blocks_blocked_idx;

-- "Who blocked me?" (a block hides things both ways), and "was this report a block?" (Review)
create index if not exists blocks_blocked_id_idx on public.blocks (blocked_id);
create index if not exists blocks_report_id_idx on public.blocks (report_id) where report_id is not null;

-- The report remembers that it came with a block, even after the student unblocks, so staff
-- can still follow up (code review). Unblocking deletes the row above;
-- this stays.
alter table public.reports add column if not exists also_blocked boolean not null default false;

-- Locked by default: only the rules in policies.sql let people read
alter table public.blocks enable row level security;
revoke all on public.blocks from anon, authenticated;
grant select, insert, update, delete on public.blocks to service_role;
grant select on public.blocks to authenticated;
-- Note: logged-in people can't add, change or remove rows from the browser (only our server
-- can, after checking the rules), on purpose.

-- Check: the table is there
select 'blocks' as table_name, count(*) from public.blocks;
