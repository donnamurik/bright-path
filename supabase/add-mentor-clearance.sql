-- Mentor clearance in two steps (Nov 25): a mentor stays away from the students until
-- BOTH steps are done:
--   1. screening_complete:   background check cleared (industry mentors) or attestation signed
--                            (college mentors)
--   2. certificate_received: the training course certificate (80% to pass) was emailed to staff
--
-- training_complete stays, but the database now works it out by itself (true only when both are
-- ticked), so every rule and page that already checks it keeps working unchanged. Nobody can set
-- it directly any more.
--
-- Run once in the Supabase SQL Editor, then re-run policies.sql (its guard now checks the two
-- new columns) and test-policies.sql. Safe to run twice.

alter table public.profiles add column if not exists screening_complete boolean not null default false;
alter table public.profiles add column if not exists certificate_received boolean not null default false;

-- Mentors already marked "Training complete" keep their access: both steps count as done
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'profiles'
      and column_name = 'training_complete' and is_generated = 'NEVER'
  ) then
    -- (only mentors cleared before this change; a fresh database's demo mentors are set by
    -- add-tiers-and-mentor-kinds.sql)
    update public.profiles set screening_complete = true, certificate_received = true
    where training_complete;

    -- Postgres hides worked-out columns from "before update" guards, so the guard must stop
    -- comparing training_complete before the column changes. policies.sql holds the real copy
    -- of this guard: re-run it after this file, and change the guard there, not here.
    create or replace function private.guard_profile_changes()
    returns trigger
    language plpgsql security definer set search_path = ''
    as $fn$
    begin
      if auth.uid() is null or private.is_admin() then
        return new;  -- server, SQL Editor, or an admin
      end if;
      if (new.id, new.user_id, new.role, new.first_name, new.last_name,
          new.email, new.phone, new.created_at, new.is_demo,
          new.tier, new.mentor_kind, new.screening_complete, new.certificate_received,
          new.is_participant)
         is distinct from
         (old.id, old.user_id, old.role, old.first_name, old.last_name,
          old.email, old.phone, old.created_at, old.is_demo,
          old.tier, old.mentor_kind, old.screening_complete, old.certificate_received,
          old.is_participant) then
        raise exception 'You can only change your avatar, bio, interests and notification settings.';
      end if;
      return new;
    end;
    $fn$;

    alter table public.profiles drop column training_complete;
    alter table public.profiles add column training_complete boolean
      generated always as (screening_complete and certificate_received) stored;
  end if;
end $$;

-- Check: every mentor with both steps, and whether the database counts them as cleared
select role, first_name, mentor_kind, screening_complete, certificate_received, training_complete
from public.profiles where role = 'mentor' order by first_name;
