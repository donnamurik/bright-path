-- Remove the old starter-template trigger and its do-nothing function.
-- Logins are now linked to profiles by the app's own code.
begin;
drop trigger if exists on_auth_user_created on auth.users;
drop function if exists public.handle_new_user();
commit;

