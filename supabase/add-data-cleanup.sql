-- =====================================================================
-- Keep only what's needed, especially for minors.
--
-- 1. public.clean_up_flagged(days): run once a day (Vercel's scheduler calls /api/cleanup). Deletes,
--    once older than `days` (90; the program director may choose 60 to 90; never less than 30):
--      - posts and comments that were held or hidden (never shown), returning their photos so the
--        app removes the files too
--      - moderation records (what the automatic check flagged, with the words)
--      - closed reports, and staff action records (they keep copies of flagged words)
--    A SAFETY item is kept until a staff member has marked it handled, plus `days`. Open reports, and
--    anything an open report points to (a post, its comments, their records and staff actions), are
--    never deleted.
--
-- 2. public.delete_person_data(person): an admin's "Delete this account" (People page). Deletes the
--    person's profile and everything they wrote or that's about them, in one step (all or nothing).
--    Refuses for admins, and while a safety concern involving them, or anything open on their posts, is
--    waiting for staff. Open reports they made stay for staff, without their note. Returns their login id
--    and photos, so the app removes the login and the photo files.
--
-- Both run as the database itself (moderation records can't be deleted any other way: they're the
-- audit trail), and only our server may call them: not logged-in people, not visitors.
--
-- Run once in the Supabase SQL Editor. Safe to run again.
-- =====================================================================

create or replace function public.clean_up_flagged(days integer default 90)
returns text[]
language plpgsql security definer set search_path = ''
as $$
declare
  cutoff timestamptz := now() - make_interval(days => greatest(days, 30));
  photos text[];
begin
  -- Held or hidden posts. Never one that anything still open points to: an open report on it or on
  -- one of its comments, or a safety item (on it or a comment) that staff haven't handled for `days`
  with gone as (
    delete from public.posts p
    where p.status in ('held', 'hidden') and p.created_at < cutoff
      and not exists (
        select 1 from public.moderation_checks m
        where m.id = p.moderation_check_id and m.category = 'safety' and (m.reviewed_at is null or m.reviewed_at > cutoff))
      and not exists (select 1 from public.reports r where r.post_id = p.id and r.status = 'open')
      and not exists (
        select 1 from public.comments c
        where c.post_id = p.id
          and (exists (select 1 from public.reports r where r.comment_id = c.id and r.status = 'open')
               or exists (select 1 from public.moderation_checks m
                          where m.id = c.moderation_check_id and m.category = 'safety' and (m.reviewed_at is null or m.reviewed_at > cutoff))))
    returning p.image_url
  )
  select coalesce(array_agg(image_url) filter (where image_url is not null), '{}') into photos from gone;

  delete from public.comments c
  where c.status in ('held', 'hidden') and c.created_at < cutoff
    and not exists (
      select 1 from public.moderation_checks m
      where m.id = c.moderation_check_id and m.category = 'safety' and (m.reviewed_at is null or m.reviewed_at > cutoff))
    and not exists (select 1 from public.reports r where r.comment_id = c.id and r.status = 'open');

  -- Moderation records: a safety one only once it's been handled for `days`; never one for a post
  -- or comment that an open report points to
  delete from public.moderation_checks m
  where m.created_at < cutoff
    and not (m.category = 'safety' and (m.reviewed_at is null or m.reviewed_at > cutoff))
    and not exists (
      select 1 from public.posts p join public.reports r on r.post_id = p.id
      where p.moderation_check_id = m.id and r.status = 'open')
    and not exists (
      select 1 from public.comments c join public.reports r on r.comment_id = c.id
      where c.moderation_check_id = m.id and r.status = 'open');

  delete from public.reports r
  where r.status <> 'open' and coalesce(r.resolved_at, r.created_at) < cutoff;

  -- Staff action records, except those for a report that's still open
  delete from public.moderation_actions a
  where a.created_at < cutoff
    and not exists (select 1 from public.reports r where r.id = a.report_id and r.status = 'open');

  return photos;
end;
$$;

create or replace function public.delete_person_data(person uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  p record;
  photos text[];
begin
  select id, user_id, role, email, phone into p from public.profiles where id = person;
  if not found then raise exception 'delete_person:not_found'; end if;
  if p.role = 'admin' then raise exception 'delete_person:admin'; end if;
  -- Something staff still have to handle: a safety concern about them, or anything open on their posts
  -- (other people's comments on them go with their posts). Staff finish first
  if exists (select 1 from public.reports r where r.author_id = person and r.status = 'open' and r.reason = 'safety')
     or exists (select 1 from public.moderation_checks m where m.author_id = person and m.category = 'safety' and m.outcome = 'held' and m.reviewed_at is null)
     or exists (
       select 1 from public.comments c join public.posts po on po.id = c.post_id
       where po.author_id = person
         and (exists (select 1 from public.reports r where r.comment_id = c.id and r.status = 'open')
              or exists (select 1 from public.moderation_checks m
                         where m.id = c.moderation_check_id and m.category = 'safety' and m.reviewed_at is null))) then
    raise exception 'delete_person:open_safety';
  end if;

  select coalesce(array_agg(image_url) filter (where image_url is not null), '{}') into photos
  from public.posts where author_id = person;

  -- What would otherwise stay behind with their name removed: their words in chats, moderation
  -- records, reports and staff action records
  delete from public.chat_messages where author_id = person;
  delete from public.moderation_checks where author_id = person;
  delete from public.reports where author_id = person;
  delete from public.reports where reporter_id = person and status <> 'open';
  -- Open reports they made stay for staff (they're about someone else's words), without their note
  update public.reports set note = null where reporter_id = person and status = 'open';
  delete from public.moderation_actions where author_id = person;
  -- Messages to their family about them, and the log of texts and emails sent to them
  delete from public.parent_notices where student_id = person and audience = 'family';
  delete from public.messages where (p.email is not null and lower(recipient) = lower(p.email)) or (p.phone is not null and recipient = p.phone);

  -- Everything else goes with their profile (posts, comments, reactions, one-on-one messages, My Path,
  -- portfolio, badges, groups, mentor and parent links, blocks, warnings, alert settings)
  delete from public.profiles where id = person;

  return jsonb_build_object('user_id', p.user_id, 'photos', to_jsonb(photos));
end;
$$;

revoke all on function public.clean_up_flagged(integer) from public, anon, authenticated;
revoke all on function public.delete_person_data(uuid) from public, anon, authenticated;
grant execute on function public.clean_up_flagged(integer) to service_role;
grant execute on function public.delete_person_data(uuid) to service_role;
