-- =====================================================================
-- Move the old Supabase starter-template "profiles" table out of the way
--. Nothing is deleted: the old table is kept as profiles_old.
-- =====================================================================
begin;

-- 1. Rename the old table (and its primary-key index, so the name is free
--    for the new profiles table)
alter table public.profiles rename to profiles_old;
alter index public.profiles_pkey rename to profiles_old_pkey;

-- 2. Make the template's automatic "new account" function do nothing for now,
--    so it can't break sign-ups. A later script rewrites it for the new profiles table.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  return new;
end;
$$;

commit;

