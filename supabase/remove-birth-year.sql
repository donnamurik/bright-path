-- =====================================================================
-- One-time fix: stop storing birth year (privacy decision, Nov 6)
-- Run once in Supabase's SQL Editor on the existing project.
-- A brand-new database doesn't need this: schema.sql no longer has the column.
--
-- Order matters: first update the profile guard so it no longer checks
-- birth_year, then drop the column. (If the column went first, the guard
-- would fail and nobody could update their profile.)
--
-- This permanently deletes the birth_year column and anything in it.
-- Afterwards, re-run supabase/test-policies.sql.
-- =====================================================================

begin;

-- Same guard as in policies.sql, without birth_year.
create or replace function private.guard_profile_changes()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null or private.is_admin() then
    return new;  -- server, SQL Editor, or an admin
  end if;
  if (new.id, new.user_id, new.role, new.first_name, new.last_name,
      new.email, new.phone, new.created_at)
     is distinct from
     (old.id, old.user_id, old.role, old.first_name, old.last_name,
      old.email, old.phone, old.created_at) then
    raise exception 'You can only change your avatar, bio, interests and notification settings.';
  end if;
  return new;
end;
$$;

alter table public.profiles drop column if exists birth_year;

commit;
