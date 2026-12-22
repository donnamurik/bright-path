-- =====================================================================
-- GIM App Prototype — database security rules
-- Run AFTER schema.sql, add-mentors.sql and the other add-*.sql files (add-news.sql,
-- add-moderation.sql, add-community.sql, add-reports.sql, add-blocks.sql, add-warnings.sql, add-group-pages.sql,
-- add-parent-notices.sql, add-message-alerts.sql).
-- Safe to re-run.
--
-- Part 1 (step 2): helper "questions" the rules use.
--   Who am I? Am I an admin? Do I teach / attend this class? Is this my child?
--
-- They live in a separate "private" schema so the website's public API can't
-- call them directly. "security definer" lets them look things up even though
-- the tables are locked, and they only ever answer about the person logged in.
-- =====================================================================

create schema if not exists private;
grant usage on schema private to authenticated;

-- My profile id (null if my login isn't linked to a profile yet)
create or replace function private.my_profile_id()
returns uuid
language sql stable security definer set search_path = ''
as $$
  select p.id from public.profiles p where p.user_id = auth.uid()
$$;

-- Am I an admin?
create or replace function private.is_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.user_id = auth.uid() and p.role = 'admin'
  )
$$;

-- Do I teach this class?
create or replace function private.teaches(class uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.class_instructors ci
    where ci.class_id = class and ci.instructor_id = private.my_profile_id()
  )
$$;

-- Am I a student in this class?
create or replace function private.is_enrolled(class uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.enrollments e
    where e.class_id = class and e.student_id = private.my_profile_id()
  )
$$;

-- Is this student my child?
create or replace function private.is_my_child(student uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.guardian_links g
    where g.student_id = student and g.parent_id = private.my_profile_id()
  )
$$;

-- Is one of my children in this class?
create or replace function private.my_child_in_class(class uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.enrollments e
    join public.guardian_links g on g.student_id = e.student_id
    where e.class_id = class and g.parent_id = private.my_profile_id()
  )
$$;

-- Is this student my mentee? (I'm their mentor)
-- Mentor clearance (two steps): a mentor
-- has no contact with students until an admin ticks both steps on the People page. training_complete
-- is worked out by the database (screening_complete and certificate_received). True for everyone
-- who isn't an uncleared mentor.
-- Needs add-tiers-and-mentor-kinds.sql and add-mentor-clearance.sql first.
create or replace function private.mentor_cleared()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce(
    (select p.role <> 'mentor' or p.training_complete from public.profiles p where p.user_id = auth.uid()),
    true)
$$;

-- Is this person a mentor who has finished training? (Students don't see untrained mentors either)
create or replace function private.is_trained(person uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.profiles p where p.id = person and p.training_complete)
$$;

create or replace function private.is_my_mentee(student uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.mentor_cleared() and exists (
    select 1 from public.mentor_links m
    where m.student_id = student and m.mentor_id = private.my_profile_id()
  )
$$;

-- Is this person the mentor of me, or of one of my children?
create or replace function private.is_mentor_of_me_or_my_child(mentor uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.is_trained(mentor) and exists (
    select 1 from public.mentor_links m
    where m.mentor_id = mentor
      and (m.student_id = private.my_profile_id() or private.is_my_child(m.student_id))
  )
$$;

-- Am I a mentor assigned to this group? (groups are the career field project groups)
create or replace function private.mentors_group(class uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.mentor_cleared() and exists (
    select 1 from public.class_mentors cm
    where cm.class_id = class and cm.mentor_id = private.my_profile_id()
  )
$$;

-- Can I see this class at all? (admin, its instructor, its assigned mentor, a student in it,
-- or their parent)
create or replace function private.can_see_class(class uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.is_admin()
      or private.teaches(class)
      or private.mentors_group(class)
      or private.is_enrolled(class)
      or private.my_child_in_class(class)
$$;

-- My role (student, parent, instructor, mentor or admin), or null
create or replace function private.my_role()
returns text
language sql stable security definer set search_path = ''
as $$
  select p.role from public.profiles p where p.user_id = auth.uid()
$$;

-- Am I the mentor of a student in this class? (Mentors see their students' group posts)
create or replace function private.mentors_someone_in(class uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.mentor_cleared() and exists (
    select 1 from public.mentor_links m
    join public.enrollments e on e.student_id = m.student_id
    where e.class_id = class and m.mentor_id = private.my_profile_id()
  )
$$;

-- Community: may I see posts for this group? (null = posts for everyone in
-- Bright Path, which every account sees). A group's posts: its students and facilitators,
-- the students' parents and mentors, and admins.
create or replace function private.can_see_community(class uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.my_profile_id() is not null
     and (class is null or private.can_see_class(class) or private.mentors_someone_in(class))
$$;

-- Only logged-in people may use these (never logged-out visitors)
revoke all on all functions in schema private from public;
grant execute on all functions in schema private to authenticated;


-- One more helper: may I see this person's public profile card?
-- Yes if: I'm an admin, it's me, it's my child, we share a class
-- (as students, instructors, or through my child), or it's a mentor pairing:
-- a mentor sees their mentees; a student and their parent see the student's mentor.
create or replace function private.can_see_profile(person uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.is_admin()
      or person = private.my_profile_id()
      or private.is_my_child(person)
      or private.is_my_mentee(person)
      or private.is_mentor_of_me_or_my_child(person)
      or exists (
        -- every class the other person is in (as a student or an instructor)…
        select 1 from (
          select e.class_id from public.enrollments e where e.student_id = person
          union
          select ci.class_id from public.class_instructors ci where ci.instructor_id = person
          union
          select cm.class_id from public.class_mentors cm
          where cm.mentor_id = person and private.is_trained(person)
        ) their_classes
        -- …that I teach, mentor or attend myself
        -- Parents do NOT see their child's classmates (decided Nov 4).
        where private.teaches(their_classes.class_id)
           or private.mentors_group(their_classes.class_id)
           or private.is_enrolled(their_classes.class_id)
      )
      or exists (
        -- parents: the instructors of my child's classes (but not the classmates)
        select 1 from public.class_instructors ci
        where ci.instructor_id = person and private.my_child_in_class(ci.class_id)
      )
$$;
revoke all on function private.can_see_profile(uuid) from public;
grant execute on function private.can_see_profile(uuid) to authenticated;


-- =====================================================================
-- Part 2 (step 3): public profile cards
-- What classmates, instructors and parents see about each other:
-- name, role, avatar, bio, interests, and nickname, pronouns,
-- career fields and "ask me about". NEVER email or phone.
-- Also the mentor kind and the Peer Leader tag, so profiles can say
-- "Industry Mentor", "College Mentor" or "Peer Leader". Needs add-peer-leader.sql first.
-- Students' last names show as an initial ("R.") to everyone except the student,
-- their parent and admins (Settled Plan, Nov 10). Needs add-profile-fields.sql first.
-- (The view reads the locked table on its own, and its WHERE line decides who
--  shows up. That's why Supabase's Security Advisor may flag it: it's intended.)
-- =====================================================================
create or replace view public.profile_cards
with (security_invoker = false)
as
  select p.id,
         p.first_name,
         -- Full names for everyone (until then students showed
         -- as first name and last initial to other people)
         p.last_name,
         p.role, p.avatar, p.bio, p.interests,
         p.nickname, p.pronouns, p.career_fields, p.ask_me_about,
         p.mentor_kind, p.is_peer_leader,
         -- LinkedIn links: adults' (Dec 12), and students' only once they ticked "I'm 16 or
         -- older" (Dec 14). Needs add-linkedin-links.sql and add-students-linkedin.sql
         case
           when p.role in ('mentor', 'instructor', 'admin') and not p.is_participant then p.linkedin_url
           when p.role = 'student' and p.linkedin_age_ok then p.linkedin_url
         end as linkedin_url
  from public.profiles p
  where private.can_see_profile(p.id);

revoke all on public.profile_cards from anon, authenticated;
grant select on public.profile_cards to authenticated;


-- =====================================================================
-- Part 3 (step 4): who can READ each table
-- =====================================================================

-- Full profiles (with email and phone): myself, my child, admins
drop policy if exists "read: me, my child, admins" on public.profiles;
create policy "read: me, my child, admins" on public.profiles
  for select to authenticated
  using (user_id = auth.uid() or private.is_my_child(id) or private.is_admin());

-- Classes, schedules, class lists, who teaches what: anyone connected to the class
drop policy if exists "read: people in the class" on public.classes;
create policy "read: people in the class" on public.classes
  for select to authenticated using (private.can_see_class(id));

drop policy if exists "read: people in the class" on public.sessions;
create policy "read: people in the class" on public.sessions
  for select to authenticated using (private.can_see_class(class_id));

-- Class lists: students, instructors and the group's mentors see the whole list;
-- parents see only their own child's row (not the classmates).
drop policy if exists "read: people in the class" on public.enrollments;
drop policy if exists "read: class members, my child's row" on public.enrollments;
create policy "read: class members, my child's row" on public.enrollments
  for select to authenticated
  using (private.is_admin()
         or private.teaches(class_id)
         or private.mentors_group(class_id)
         or private.is_enrolled(class_id)
         or private.is_my_child(student_id));

drop policy if exists "read: people in the class" on public.class_instructors;
create policy "read: people in the class" on public.class_instructors
  for select to authenticated using (private.can_see_class(class_id));

-- Group mentors: anyone who can see the group
drop policy if exists "read: people in the class" on public.class_mentors;
create policy "read: people in the class" on public.class_mentors
  for select to authenticated using (private.can_see_class(class_id));

-- Projects: the group's students, facilitators and mentors, and admins, with its
-- steps and feedback. Not parents (they get My Child), so this isn't can_see_class.
-- Nobody adds or changes them from the browser, not even admins: only our server, after the
-- automatic check (so projects aren't in the "admins: full access" list below).
-- Needs add-projects.sql first.
create or replace function private.in_group(class uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.is_admin()
      or private.teaches(class)
      or private.mentors_group(class)
      or private.is_enrolled(class)
$$;
revoke all on function private.in_group(uuid) from public;
grant execute on function private.in_group(uuid) to authenticated;

drop policy if exists "admins: full access" on public.projects;
drop policy if exists "admins: full access" on public.project_steps;
drop policy if exists "admins: full access" on public.project_feedback;
drop policy if exists "read: people in the group" on public.projects;
create policy "read: people in the group" on public.projects
  for select to authenticated using (private.in_group(class_id));
drop policy if exists "read: people in the group" on public.project_steps;
create policy "read: people in the group" on public.project_steps
  for select to authenticated
  using (exists (select 1 from public.projects p where p.id = project_id and private.in_group(p.class_id)));
drop policy if exists "read: people in the group" on public.project_feedback;
create policy "read: people in the group" on public.project_feedback
  for select to authenticated
  using (exists (select 1 from public.projects p where p.id = project_id and private.in_group(p.class_id)));

-- Group chat links: the group's Slack and WhatsApp links, for the group's students and
-- facilitators, and admins. Not parents or other groups (a WhatsApp invite lets anyone with it
-- join), and not mentors until the program director decides (WhatsApp shows phone numbers and allows
-- private adult-to-student messages). Only our server saves them, for admins.
-- Needs add-group-links.sql first.
drop policy if exists "read: people in the group" on public.group_chat_links;
drop policy if exists "read: the group's students and facilitators, and admins" on public.group_chat_links;
create policy "read: the group's students and facilitators, and admins" on public.group_chat_links
  for select to authenticated
  using (private.is_admin() or private.teaches(class_id) or private.is_enrolled(class_id));

-- Program-wide chat links: students, facilitators and admins; not parents, and not
-- mentors until the program director decides. Only our server saves them, for admins.
-- Needs add-group-links.sql first.
drop policy if exists "read: students, staff and cleared mentors" on public.program_chat_links;
drop policy if exists "read: students, facilitators and admins" on public.program_chat_links;
create policy "read: students, facilitators and admins" on public.program_chat_links
  for select to authenticated
  using (private.is_admin() or private.my_role() in ('student', 'instructor'));

-- Bright Path Links: links to the sign-up system and the Bright Path site, public pages, so
-- anyone logged in may read them. Only our server saves them, for admins.
-- Needs add-program-links.sql first.
drop policy if exists "read: anyone logged in" on public.program_links;
create policy "read: anyone logged in" on public.program_links
  for select to authenticated using (true);

-- My Path and My Portfolio: the my_path row is readable only by the student themselves.
-- (Until Dec 10 nobody else saw any of it; below for what staff now see.) Only our server adds or changes them, and they aren't
-- in the "admins: full access" list. Needs add-my-path.sql and add-my-path-sharing.sql first.
drop policy if exists "read: only the student themselves" on public.my_path;
create policy "read: only the student themselves" on public.my_path
  for select to authenticated using (student_id = private.my_profile_id());
-- Since Dec 10: the my_path row stays theirs alone; others read what they may see
-- through the my_path_cards view, and their portfolio if they share it (add-my-path-sharing.sql,
-- which also has the view and its helpers private.is_her_staff, is_her_staff_or_mentor and
-- shares_portfolio). Never parents for their roadmap, values, mission or portfolio.
drop policy if exists "read: only the student themselves" on public.portfolio_items;
drop policy if exists "read: the student, and who they share with" on public.portfolio_items;
create policy "read: the student, and who they share with" on public.portfolio_items
  for select to authenticated
  using (student_id = private.my_profile_id()
         or (private.shares_portfolio(student_id) and private.is_her_staff_or_mentor(student_id)));

-- Badges: a badge means they attended that Saturday, so: the student themselves and
-- admins always; people who can see their profile card only if they turned on "Show my badges on
-- my profile". Only our server adds them (the sign-up system awards them). Needs add-badges.sql first.
create or replace function private.shows_badges(person uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce((select p.show_badges from public.profiles p where p.id = person), false)
$$;
revoke all on function private.shows_badges(uuid) from public;
grant execute on function private.shows_badges(uuid) to authenticated;

drop policy if exists "read: themselves, admins, or their profile's viewers if they show them" on public.earned_badges;
create policy "read: themselves, admins, or their profile's viewers if they show them" on public.earned_badges
  for select to authenticated
  using (student_id = private.my_profile_id()
         or private.is_admin()
         or (private.shows_badges(student_id) and private.can_see_profile(student_id)));

-- Bright Path Saturdays: each program day's theme, skill and spotlight field.
-- Program information, the same for every group: anyone logged in can read it. Only our server
-- changes it (admins, on the Schedule page). Needs add-program-days.sql first.
drop policy if exists "read: anyone logged in" on public.program_days;
create policy "read: anyone logged in" on public.program_days
  for select to authenticated using (true);
-- Group chats and one-on-one messages: a group's chat for people in the
-- group (a mentor only once cleared), and a one-on-one conversation for its two
-- students; admins read everything. Not messages by an uncleared mentor, or by someone in a block
-- with me (private.chat_author_visible, in add-group-chat.sql). Only our server adds or removes
-- messages. Needs add-group-chat.sql and add-direct-messages.sql first.
drop policy if exists "read: people in the group" on public.chat_messages;
drop policy if exists "read: the group or the two students" on public.chat_messages;
create policy "read: the group or the two students" on public.chat_messages
  for select to authenticated
  using (
    (
      (class_id is not null and private.in_group(class_id) and private.mentor_cleared())
      or (conversation_id is not null and (private.in_direct(conversation_id) or private.is_admin()))
    )
    and private.chat_author_visible(author_id)
  );
-- Reactions on chat messages: whoever can see the message, never a reaction
-- by someone in a block with me or by an uncleared mentor. Only our server adds or removes them.
-- Needs add-chat-reactions.sql first.
drop policy if exists "read: people who can see the message" on public.chat_reactions;
create policy "read: people who can see the message" on public.chat_reactions
  for select to authenticated
  using (
    exists (select 1 from public.chat_messages m where m.id = message_id)
    and private.chat_author_visible(person_id)
  );
-- Plan and Steps tracking (Dec 12): the checklist for anyone who can see the group; each student's
-- ticks only for themselves and the group's facilitators, cleared mentors and admins (never other
-- students or parents). Only our server writes them. Needs add-plan-tracking.sql first.
drop policy if exists "read: people who can see the group" on public.plan_items;
create policy "read: people who can see the group" on public.plan_items
  for select to authenticated using (private.can_see_class(class_id));
drop policy if exists "read: mine, the group's staff and mentors" on public.plan_item_ticks;
create policy "read: mine, the group's staff and mentors" on public.plan_item_ticks
  for select to authenticated
  using (
    student_id = private.my_profile_id()
    or exists (
      select 1 from public.plan_items i
      where i.id = item_id
        and (private.is_admin() or private.teaches(i.class_id) or (private.mentors_group(i.class_id) and private.mentor_cleared()))
    )
  );
drop policy if exists "read: mine, the group's staff and mentors" on public.project_step_ticks;
create policy "read: mine, the group's staff and mentors" on public.project_step_ticks
  for select to authenticated
  using (
    student_id = private.my_profile_id()
    or exists (
      select 1 from public.project_steps s join public.projects p on p.id = s.project_id
      where s.id = step_id
        and (private.is_admin() or private.teaches(p.class_id) or (private.mentors_group(p.class_id) and private.mentor_cleared()))
    )
  );
drop policy if exists "read: the two students, admins" on public.direct_conversations;
create policy "read: the two students, admins" on public.direct_conversations
  for select to authenticated
  using (private.in_direct(id) or private.is_admin());

-- Mentor pairings: the mentor, the student, the student's parent, and admins
drop policy if exists "read: mentor, student, parent, admins" on public.mentor_links;
create policy "read: mentor, student, parent, admins" on public.mentor_links
  for select to authenticated
  using (mentor_id = private.my_profile_id()
         or student_id = private.my_profile_id()
         or private.is_my_child(student_id)
         or private.is_admin());

-- News: posts for everyone, plus posts for programs I can see.
-- Only admins add, change or delete posts (the "admins: full access" rule below).
-- Needs add-news.sql to have run first.
drop policy if exists "read: everyone's news and my programs' news" on public.news;
create policy "read: everyone's news and my programs' news" on public.news
  for select to authenticated
  using (class_id is null or private.can_see_class(class_id));

-- Automatic moderation results: admins only. Nobody adds or changes rows from
-- the app's pages (only our server, with the secret key). Needs add-moderation.sql first.
drop policy if exists "read: admins only" on public.moderation_checks;
create policy "read: admins only" on public.moderation_checks
  for select to authenticated
  using (private.is_admin());

-- Community. Needs add-community.sql first.
-- Posts: visible posts for everyone, or for a group I'm connected to; my own posts even while
-- they're held ("This is being checked"); admins see everything.
-- (from a security review: blocks and mentor clearance in the database too, the same as the app)
drop policy if exists "read: visible posts for me, my own, admins" on public.posts;
create policy "read: visible posts for me, my own, admins" on public.posts
  for select to authenticated
  using (private.is_admin()
         or author_id = private.my_profile_id()
         or (status = 'visible'
             and private.mentor_cleared()
             and private.can_see_community(class_id)
             and private.chat_author_visible(author_id)));

drop policy if exists "read: visible comments for me, my own, admins" on public.comments;
create policy "read: visible comments for me, my own, admins" on public.comments
  for select to authenticated
  using (private.is_admin()
         or author_id = private.my_profile_id()
         or (status = 'visible'
             and private.mentor_cleared()
             and private.chat_author_visible(author_id)
             and exists (
               select 1 from public.posts p
               where p.id = post_id and p.status = 'visible'
                 and private.can_see_community(p.class_id)
                 and private.chat_author_visible(p.author_id))));

-- Reactions: my own, the ones on my posts (only the poster sees how many), and admins.
-- Nobody else sees reaction counts (Settled Plan: no public like counts).
drop policy if exists "read: mine, on my posts, admins" on public.reactions;
create policy "read: mine, on my posts, admins" on public.reactions
  for select to authenticated
  using (profile_id = private.my_profile_id()
         or private.is_admin()
         or exists (select 1 from public.posts p where p.id = post_id and p.author_id = private.my_profile_id()));

-- Reports and admin actions: only admins read them. Nobody adds or changes
-- them from the browser: only our server does. Needs add-reports.sql first.
drop policy if exists "read: admins only" on public.reports;
create policy "read: admins only" on public.reports
  for select to authenticated using (private.is_admin());
drop policy if exists "read: admins only" on public.moderation_actions;
create policy "read: admins only" on public.moderation_actions
  for select to authenticated using (private.is_admin());

-- Blocks: your own list, and admins (for safety reviews). Nobody sees who
-- blocked THEM. Nobody adds or changes rows from the browser: only our
-- server does, after checking the rules. Needs add-blocks.sql first.
drop policy if exists "read: my own list, admins" on public.blocks;
create policy "read: my own list, admins" on public.blocks
  for select to authenticated
  using (blocker_id = private.my_profile_id() or private.is_admin());

-- Warnings and suspensions: the student themselves, and admins. Nobody adds or
-- changes them from the browser: only our server does. Needs add-warnings.sql first.
drop policy if exists "read: my own, admins" on public.account_actions;
create policy "read: my own, admins" on public.account_actions
  for select to authenticated
  using (person_id = private.my_profile_id() or private.is_admin());

-- Parent–child links: that parent, and admins
drop policy if exists "read: the parent, admins" on public.guardian_links;
create policy "read: the parent, admins" on public.guardian_links
  for select to authenticated
  using (parent_id = private.my_profile_id() or private.is_admin());


-- =====================================================================
-- Part 4 (step 5): who can CHANGE things
-- Admins: everything. Everyone else: only their own avatar, bio, interests
-- and email/text settings. Logged-out visitors: nothing (no rules = no access).
-- =====================================================================

-- Admins can add, change and remove anything in these tables
do $$
declare t text;
begin
  foreach t in array array['profiles','classes','sessions','enrollments','class_instructors','class_mentors','guardian_links','mentor_links','news'] loop
    execute format('drop policy if exists "admins: full access" on public.%I', t);
    execute format(
      'create policy "admins: full access" on public.%I for all to authenticated
         using (private.is_admin()) with check (private.is_admin())', t);
  end loop;
end $$;

-- Community: posts and comments are only ADDED by our server, after the safety
-- check, so there's no "add" rule for anyone here. Admins can hide, show or
-- remove them.
drop policy if exists "admins: hide, show or remove" on public.posts;
create policy "admins: hide, show or remove" on public.posts
  for update to authenticated using (private.is_admin()) with check (private.is_admin());
drop policy if exists "admins: remove" on public.posts;
create policy "admins: remove" on public.posts
  for delete to authenticated using (private.is_admin());

drop policy if exists "admins: hide, show or remove" on public.comments;
create policy "admins: hide, show or remove" on public.comments
  for update to authenticated using (private.is_admin()) with check (private.is_admin());
drop policy if exists "admins: remove" on public.comments;
create policy "admins: remove" on public.comments
  for delete to authenticated using (private.is_admin());

-- Reactions: add your own, on a post you can see. Parents can't add them from the browser.
-- Parent reactions (Nov 28) go ONLY through our server (toggleReaction in
-- src/app/community/comment-actions.ts, secret key), which checks PARENT_REACTIONS in
-- src/lib/community-rules.ts ("off", "child-and-staff" or "all"). Kept strict here on
-- purpose, so the setting can change without new SQL.
drop policy if exists "add: my own reaction, not parents" on public.reactions;
create policy "add: my own reaction, not parents" on public.reactions
  for insert to authenticated
  with check (profile_id = private.my_profile_id()
              and private.my_role() <> 'parent'
              and exists (select 1 from public.posts p
                          where p.id = post_id and p.status = 'visible'
                            and private.can_see_community(p.class_id)));
drop policy if exists "remove: my own reaction, admins" on public.reactions;
create policy "remove: my own reaction, admins" on public.reactions
  for delete to authenticated
  using (profile_id = private.my_profile_id() or private.is_admin());

-- Everyone can update their own profile row…
drop policy if exists "update: my own profile" on public.profiles;
create policy "update: my own profile" on public.profiles
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- …but only the safe fields. This guard stops non-admins changing anything else
-- (role, name, email, phone, login link, demo flag), so nobody can make
-- themselves an admin or a demo account. Our server (secret key) and the SQL Editor
-- aren't affected. Needs add-demo-flag.sql to have run first.
-- training_complete isn't listed: the database works it out from the two clearance steps, and
-- Postgres hides worked-out columns from this kind of guard.
-- The community rules agreement is listed: only our server records it, after
-- checking who is logged in, so nobody can skip the rules from the browser.
-- Needs add-community-rules.sql to have run first.
create or replace function private.guard_profile_changes()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null or private.is_admin() then
    return new;  -- server, SQL Editor, or an admin
  end if;
  if (new.id, new.user_id, new.role, new.first_name, new.last_name,
      new.email, new.phone, new.created_at, new.is_demo,
      new.tier, new.mentor_kind, new.screening_complete, new.certificate_received,
      new.is_participant, new.rules_accepted_at, new.rules_version, new.is_peer_leader, new.photo_permission)
     is distinct from
     (old.id, old.user_id, old.role, old.first_name, old.last_name,
      old.email, old.phone, old.created_at, old.is_demo,
      old.tier, old.mentor_kind, old.screening_complete, old.certificate_received,
      old.is_participant, old.rules_accepted_at, old.rules_version, old.is_peer_leader, old.photo_permission) then
    raise exception 'You can only change your avatar, bio, interests and notification settings.';
  end if;
  return new;
end;
$$;

drop trigger if exists guard_profile_changes on public.profiles;
create trigger guard_profile_changes
  before update on public.profiles
  for each row execute function private.guard_profile_changes();


-- =====================================================================
-- Part 5: staff-to-parent messages, "From the Bright Path Team".
-- Needs add-parent-notices.sql first. READ only: our server adds messages and marks them seen
-- (secret key), after checking who is sending, so there are no add or change rules here.
-- =====================================================================

-- Did I send it, or do I facilitate the group it went to? (Facilitators who share a group see
-- each other's messages to that group's parents.)
create or replace function private.notice_is_mine(notice uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.parent_notices n
    where n.id = notice
      and (n.author_id = private.my_profile_id() or (n.class_id is not null and private.teaches(n.class_id)))
  )
$$;

-- Was it sent to me? (parents)
create or replace function private.notice_sent_to_me(notice uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.parent_notice_recipients r
    where r.notice_id = notice and r.parent_id = private.my_profile_id()
  )
$$;

-- Messages: admins, the sender and the group's facilitators, and the parents it went to
drop policy if exists "read: admins, sender, group facilitators, recipients" on public.parent_notices;
create policy "read: admins, sender, group facilitators, recipients" on public.parent_notices
  for select to authenticated
  using (private.is_admin() or private.notice_is_mine(id) or private.notice_sent_to_me(id));

-- Who it went to and who has seen it: admins, the sender and the group's facilitators (for
-- "Seen by"), and each parent their own row only (parents never see each other's)
drop policy if exists "read: admins, sender, group facilitators, my own row" on public.parent_notice_recipients;
create policy "read: admins, sender, group facilitators, my own row" on public.parent_notice_recipients
  for select to authenticated
  using (private.is_admin() or parent_id = private.my_profile_id() or private.notice_is_mine(notice_id));


-- =====================================================================
-- Part 6: new-message alerts. Needs add-message-alerts.sql first.
-- Each person may read their own alert history; only our server adds or changes it (secret key).
-- profiles.message_alerts isn't in guard_profile_changes, so each person can change their own
-- setting (like email_opt_in) through "update: my own profile".
-- =====================================================================
drop policy if exists "read: my own" on public.message_alert_state;
create policy "read: my own" on public.message_alert_state
  for select to authenticated
  using (profile_id = private.my_profile_id());

