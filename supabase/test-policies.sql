-- =====================================================================
-- Test the security rules as every person who has a login.
-- Changes NOTHING: every "try to change" is undone straight away, and the
-- results table is temporary (it vanishes when you close the editor tab).
-- =====================================================================
drop table if exists pg_temp.rls_test;
create temp table rls_test (
  login                  text,
  role                   text,
  full_profiles_seen     text,
  cards_seen             text,
  classes_seen           int,
  others_phones_seen     int,
  try_become_admin       text,
  try_edit_someone_else  text,
  try_join_a_class       text,
  try_mark_as_demo       text,
  news_seen              int,
  try_post_news          text,
  full_student_names     int,
  moderation_rows_seen   int,
  try_add_moderation     text,
  posts_seen             int,
  held_posts_seen        int,
  comments_seen          int,
  reactions_seen         int,
  try_add_post           text,
  try_react              text,
  reports_seen           int,
  try_add_report         text,
  actions_seen           int,
  try_add_action         text,
  blocks_seen            int,
  try_add_block          text,
  account_actions_seen   int,
  try_add_account_action text,
  group_mentors_seen     int,
  try_edit_group_plan    text,
  projects_seen          int,
  project_steps_seen     int,
  try_edit_project       text,
  mentor_other_students  int,
  try_set_own_training   text,
  try_skip_rules         text
);
grant all on rls_test to authenticated;

-- One sample moderation result, so the test can show who can read it.
-- Removed again at the end.
insert into public.moderation_checks (kind, location, outcome, category)
values ('post', 'test-policies.sql', 'sent', 'ok');

-- One sample report and one sample admin action, so the test can show who can
-- read them. Removed again at the end.
insert into public.reports (kind, content, reason, note)
values ('post', 'test-policies.sql sample', 'other', 'test-policies.sql');
insert into public.moderation_actions (action, kind, item_id, note)
values ('dismiss', 'post', gen_random_uuid(), 'test-policies.sql');

-- Two sample blocks, so the test can show who can read them: Test Student A
-- blocks Test Student B, and Student B blocks Student A. Student A should see only their own
-- row (1), Student B has no login, admins see both (2), everyone else 0.
-- Marked with a date in the year 2000, and removed again at the end.
insert into public.blocks (blocker_id, blocked_id, created_at)
select a.id, b.id, timestamptz '2000-01-01'
from (values
  ('delivered+studenta@messagebird.dev', 'delivered+studentb@messagebird.dev'),
  ('delivered+studentb@messagebird.dev', 'delivered+studenta@messagebird.dev')
) as v(blocker, blocked)
join public.profiles a on lower(a.email) = v.blocker
join public.profiles b on lower(b.email) = v.blocked
on conflict do nothing;

-- One sample warning for Test Student A: only that student and admins should see it.
-- Marked with a date in the year 2000, and removed again at the end.
insert into public.account_actions (person_id, action, created_at)
select p.id, 'warn', timestamptz '2000-01-01'
from public.profiles p where lower(p.email) = 'delivered+studenta@messagebird.dev';

-- One sample HELD Community post by the first demo student: only that student and admins
-- should see it. Removed again at the end.
insert into public.posts (author_id, body, status)
select p.id, 'test-policies.sql sample (held)', 'held'
from public.profiles p where p.role = 'student' and p.is_demo order by p.first_name limit 1;

-- One sample VISIBLE post for the Leadership Circle group only: people who aren't connected
-- to that group (for example the Tech Explorers facilitator) shouldn't see it.
insert into public.posts (author_id, class_id, body, status)
select p.id, c.id, 'test-policies.sql sample (Leadership Circle)', 'visible'
from public.profiles p, public.classes c
where p.role = 'admin' and p.is_demo and c.name = 'Leadership Circle' limit 1;

do $$
declare
  person record;
  r rls_test;
  n int;
  other_class uuid;
  my_students uuid[];
begin
  for person in
    select u.id as uid, u.email, p.role, p.id as pid
    from auth.users u join public.profiles p on p.user_id = u.id
    order by p.role, u.email
  loop
    r := null;
    r.login := person.email;
    r.role  := person.role;

    -- Pick a class this person is NOT in (chosen before we become them)
    select c.id into other_class from public.classes c
    where not exists (select 1 from public.enrollments e where e.class_id = c.id and e.student_id = person.pid)
    limit 1;

    -- Mentors: the students they may see, worked out before we become them:
    -- the students in the groups they're assigned to, and their own mentees
    my_students := array(
      select e.student_id from public.enrollments e
        join public.class_mentors cm on cm.class_id = e.class_id where cm.mentor_id = person.pid
      union
      select ml.student_id from public.mentor_links ml where ml.mentor_id = person.pid);

    -- Become this person (the same way the app would, after they log in)
    perform set_config('request.jwt.claims',
      json_build_object('sub', person.uid, 'role', 'authenticated')::text, true);
    set local role authenticated;

    select coalesce(string_agg(first_name || ' ' || last_name, ', ' order by first_name), '(none)')
      into r.full_profiles_seen from public.profiles;
    select coalesce(string_agg(first_name || ' ' || last_name, ', ' order by first_name), '(none)')
      into r.cards_seen from public.profile_cards;
    select count(*) into r.classes_seen from public.classes;
    -- phone numbers of anyone who is NOT this person (should be 0 except admins and parents)
    select count(*) into r.others_phones_seen
      from public.profiles where phone is not null and id <> person.pid;

    -- Try to become an admin (always undone)
    begin
      update public.profiles set role = 'admin' where id = person.pid;
      raise exception 'undo';
    exception when others then
      r.try_become_admin := case
        when sqlerrm = 'undo' and person.role = 'admin' then 'allowed (is admin)'
        when sqlerrm = 'undo' then 'ALLOWED ⚠️'
        else 'blocked ✅' end;
    end;

    -- Try to change someone else's bio (always undone)
    begin
      update public.profiles set bio = 'test' where id <> person.pid;
      get diagnostics n = row_count;
      raise exception 'undo:%', n;
    exception when others then
      r.try_edit_someone_else := case
        when sqlerrm = 'undo:0' then 'blocked ✅'
        when sqlerrm like 'undo:%' and person.role = 'admin' then 'allowed (is admin)'
        when sqlerrm like 'undo:%' then 'ALLOWED ⚠️'
        else 'blocked ✅' end;
    end;

    -- Try to add themselves to a class they're not in (always undone)
    begin
      insert into public.enrollments (class_id, student_id) values (other_class, person.pid);
      raise exception 'undo';
    exception when others then
      r.try_join_a_class := case
        when other_class is null then '(no other class to try)'
        when sqlerrm = 'undo' and person.role = 'admin' then 'allowed (is admin)'
        when sqlerrm = 'undo' then 'ALLOWED ⚠️'
        else 'blocked ✅' end;
    end;

    -- Try to flip their own demo flag (always undone).
    -- A demo account can log in without an email, so nobody may change this themselves.
    begin
      update public.profiles set is_demo = not is_demo where id = person.pid;
      raise exception 'undo';
    exception when others then
      r.try_mark_as_demo := case
        when sqlerrm = 'undo' and person.role = 'admin' then 'allowed (is admin)'
        when sqlerrm = 'undo' then 'ALLOWED ⚠️'
        else 'blocked ✅' end;
    end;

    -- Other students' full last names this person can see on profile cards.
    -- Since Dec 11 (full names for everyone) this is simply how many other students they can see:
    -- a number above 0 is expected and isn't a leak.
    select count(*) into r.full_student_names
      from public.profile_cards c
      where c.role = 'student' and c.id <> person.pid and c.last_name !~ '^.\.$';

    -- News: how many posts this person can read
    select count(*) into r.news_seen from public.news;

    -- Try to add a News post (always undone). Only admins may post.
    begin
      insert into public.news (kind, title, body) values ('story', 'test', 'test');
      raise exception 'undo';
    exception when others then
      r.try_post_news := case
        when sqlerrm = 'undo' and person.role = 'admin' then 'allowed (is admin)'
        when sqlerrm = 'undo' then 'ALLOWED ⚠️'
        else 'blocked ✅' end;
    end;

    -- Automatic moderation: only admins can read the results
    -- (admins see the sample row, non-admins should see 0), and nobody can add rows from the app, not even admins
    select count(*) into r.moderation_rows_seen from public.moderation_checks;
    begin
      insert into public.moderation_checks (kind, outcome, category) values ('post', 'sent', 'ok');
      raise exception 'undo';
    exception when others then
      r.try_add_moderation := case when sqlerrm = 'undo' then 'ALLOWED ⚠️' else 'blocked ✅' end;
    end;

    -- Community: what this person can read
    select count(*) into r.posts_seen from public.posts where status = 'visible';
    select count(*) into r.held_posts_seen from public.posts where status <> 'visible';
    select count(*) into r.comments_seen from public.comments;
    select count(*) into r.reactions_seen from public.reactions;

    -- Try to add a post straight from the browser (always undone). Only our server adds
    -- posts, after the safety check, so this is blocked for everyone, admins included.
    begin
      insert into public.posts (author_id, body, status) values (person.pid, 'test', 'visible');
      raise exception 'undo';
    exception when others then
      r.try_add_post := case when sqlerrm = 'undo' then 'ALLOWED ⚠️' else 'blocked ✅' end;
    end;

    -- Try to react to the Welcome post (always undone). Everyone but parents may from the browser;
    -- parents' reactions go only through our server (PARENT_REACTIONS, Nov 28, see policies.sql).
    begin
      insert into public.reactions (post_id, profile_id, kind)
      select x.id, person.pid, 'star' from public.posts x where x.body like 'Welcome to Community!%';
      get diagnostics n = row_count;
      raise exception 'undo:%', n;
    exception when others then
      r.try_react := case
        when sqlerrm = 'undo:1' and person.role = 'parent' then 'ALLOWED ⚠️'
        when sqlerrm = 'undo:1' then 'allowed ✅'
        when person.role = 'parent' then 'blocked ✅'
        else 'BLOCKED ⚠️ (' || sqlerrm || ')' end;
    end;

    -- Reports and admin actions: only admins read them (admins see the sample
    -- rows, everyone else 0), and nobody can add rows from the app, not even admins
    select count(*) into r.reports_seen from public.reports;
    begin
      insert into public.reports (reporter_id, kind, content, reason) values (person.pid, 'post', 'test', 'other');
      raise exception 'undo';
    exception when others then
      r.try_add_report := case when sqlerrm = 'undo' then 'ALLOWED ⚠️' else 'blocked ✅' end;
    end;
    select count(*) into r.actions_seen from public.moderation_actions;
    begin
      insert into public.moderation_actions (admin_id, action, kind, item_id) values (person.pid, 'hide', 'post', gen_random_uuid());
      raise exception 'undo';
    exception when others then
      r.try_add_action := case when sqlerrm = 'undo' then 'ALLOWED ⚠️' else 'blocked ✅' end;
    end;

    -- Blocks: each person reads only their own list (admins: all), and
    -- nobody can add rows from the app, not even admins (only our server, after checks)
    select count(*) into r.blocks_seen from public.blocks where created_at = timestamptz '2000-01-01';
    begin
      insert into public.blocks (blocker_id, blocked_id)
      select person.pid, x.author_id from public.posts x
      where x.body like 'Welcome to Community!%' and x.author_id <> person.pid;
      raise exception 'undo';
    exception when others then
      r.try_add_block := case when sqlerrm = 'undo' then 'ALLOWED ⚠️' else 'blocked ✅' end;
    end;

    -- Warnings and suspensions: each student reads only their own (admins: all),
    -- and nobody can add one from the app, not even admins (only our server, after checks)
    select count(*) into r.account_actions_seen from public.account_actions where created_at = timestamptz '2000-01-01';
    begin
      insert into public.account_actions (person_id, action, ends_at) values (person.pid, 'suspend', now() + interval '1 day');
      raise exception 'undo';
    exception when others then
      r.try_add_account_action := case when sqlerrm = 'undo' then 'ALLOWED ⚠️' else 'blocked ✅' end;
    end;

    -- Groups: who can see group mentors (anyone in the group; admins all), and
    -- nobody but admins can change a group from the browser (edits go through our server,
    -- after the automatic check)
    select count(*) into r.group_mentors_seen from public.class_mentors;
    begin
      update public.classes set curriculum = 'test' where id = (select id from public.classes order by name limit 1);
      get diagnostics n = row_count;
      raise exception 'undo:%', n;
    exception when others then
      r.try_edit_group_plan := case
        when sqlerrm = 'undo:0' then 'blocked ✅'
        when sqlerrm like 'undo:%' and person.role = 'admin' then 'allowed (is admin)'
        when sqlerrm like 'undo:%' then 'ALLOWED ⚠️'
        else 'blocked ✅' end;
    end;

    -- Projects: seen by anyone who can see the group; nobody can change them from
    -- the browser, not even admins (edits go through our server, after the automatic check)
    select count(*) into r.projects_seen from public.projects;
    select count(*) into r.project_steps_seen from public.project_steps;
    begin
      update public.projects set title = 'test' where true;
      get diagnostics n = row_count;
      raise exception 'undo:%', n;
    exception when others then
      r.try_edit_project := case
        when sqlerrm = 'undo:0' then 'blocked ✅'
        when sqlerrm like 'undo:%' and person.role = 'admin' then 'allowed (is admin)'
        when sqlerrm like 'undo:%' then 'ALLOWED ⚠️'
        else 'blocked ✅' end;
    end;

    -- Mentors: students' cards outside their groups and mentees (should be 0)
    if person.role = 'mentor' then
      select count(*) into r.mentor_other_students from public.profile_cards pc
      where pc.role = 'student' and pc.id <> all (my_students);
    end if;

    -- Mentor clearance and tiers (Nov 24-25): nobody but admins changes these, not even for
    -- themselves. Each one is tried on its own, so a guard that missed one would show up here.
    declare
      tries text[] := array[]::text[];
      col text;
    begin
      foreach col in array array['screening_complete', 'certificate_received', 'tier', 'is_peer_leader', 'photo_permission'] loop
        begin
          if col = 'tier' then
            update public.profiles set tier = case when tier = '11-12' then '9-10' else '11-12' end where id = person.pid;
          elsif col = 'photo_permission' then
            -- Students' photo permission (Dec 9): only admins set it
            update public.profiles set photo_permission = not photo_permission where id = person.pid;
          elsif col = 'is_peer_leader' then
            -- The Peer Leader tag: only admins set it
            update public.profiles set is_peer_leader = not is_peer_leader where id = person.pid;
          elsif col = 'screening_complete' then
            update public.profiles set screening_complete = not screening_complete where id = person.pid;
          else
            update public.profiles set certificate_received = not certificate_received where id = person.pid;
          end if;
          raise exception 'undo';
        exception when others then
          if sqlerrm = 'undo' then tries := tries || col; end if;
        end;
      end loop;
      r.try_set_own_training := case
        when cardinality(tries) = 0 then 'blocked ✅'
        when person.role = 'admin' then 'allowed (is admin)'
        else 'ALLOWED ⚠️ (' || array_to_string(tries, ', ') || ')' end;
    end;

    -- Community rules: only our server records an agreement, so nobody can mark
    -- themselves as agreed (or skip a newer version) from the browser. Admins are allowed.
    begin
      update public.profiles
      set rules_version = coalesce(rules_version, 0) + 100, rules_accepted_at = now()
      where id = person.pid;
      raise exception 'undo';
    exception when others then
      r.try_skip_rules := case
        when sqlerrm <> 'undo' then 'blocked ✅'
        when person.role = 'admin' then 'allowed (is admin)'
        else 'ALLOWED ⚠️' end;
    end;

    reset role;
    insert into rls_test select r.*;
  end loop;
end $$;

-- Remove the sample warning again
delete from public.account_actions where created_at = timestamptz '2000-01-01';

-- Remove the sample block-list rows again
delete from public.blocks where created_at = timestamptz '2000-01-01';

-- Remove the sample report and admin action again
delete from public.reports where note = 'test-policies.sql';
delete from public.moderation_actions where note = 'test-policies.sql';

-- Remove the sample moderation result again
delete from public.moderation_checks where location = 'test-policies.sql';
delete from public.posts where body like 'test-policies.sql sample%';

select * from rls_test order by role, login;

-- Mentor clearance (two steps): a mentor missing
-- either step has no contact with students. For a moment, each demo mentor is missing one step and
-- the test looks as them: they should see 0 students' cards and 0 groups. Each step is tried on its
-- own, and both are put back straight away.
drop table if exists pg_temp.training_test;
create temp table training_test (login text, missing text, students_seen int, groups_seen int, result text);
grant all on training_test to authenticated;
do $$
declare
  m record;
  step text;
  students int;
  groups int;
begin
  for m in
    select u.id as uid, u.email, p.id as pid,
           p.screening_complete as was_screened, p.certificate_received as was_certified
    from auth.users u join public.profiles p on p.user_id = u.id
    where p.role = 'mentor'
  loop
    foreach step in array array['screening', 'certificate'] loop
      -- (as the database itself, not the last person the test looked as)
      perform set_config('request.jwt.claims', '', true);
      update public.profiles
        set screening_complete = (step <> 'screening'), certificate_received = (step <> 'certificate')
        where id = m.pid;
      perform set_config('request.jwt.claims',
        json_build_object('sub', m.uid, 'role', 'authenticated')::text, true);
      set local role authenticated;
      select count(*) into students from public.profile_cards where role = 'student';
      select count(*) into groups from public.classes;
      reset role;
      perform set_config('request.jwt.claims', '', true);
      update public.profiles
        set screening_complete = m.was_screened, certificate_received = m.was_certified
        where id = m.pid;
      insert into training_test values (m.email, step, students, groups,
        case when students = 0 and groups = 0 then 'no contact ✅' else 'SEES STUDENTS ⚠️' end);
    end loop;
  end loop;
end $$;
select * from training_test order by login, missing;


-- My Path: private to the student themselves. A sample row for Test Student A (removed
-- again at the end, unless they already had one): only they should see it (1); everyone else 0,
-- admins included.
drop table if exists pg_temp.my_path_test;
create temp table my_path_test (login text, role text, my_path_rows int, portfolio_rows int, result text);
grant all on my_path_test to authenticated;
do $$
declare
  a uuid;
  had boolean;
  person record;
  rows1 int;
  rows2 int;
begin
  perform set_config('request.jwt.claims', '', true);
  select p.id into a from public.profiles p where lower(p.email) = 'delivered+studenta@messagebird.dev';
  select exists (select 1 from public.my_path where student_id = a) into had;
  if not had then
    insert into public.my_path (student_id, mission) values (a, 'test-policies.sql sample');
  end if;
  insert into public.portfolio_items (student_id, item_key, note) values (a, 'test-policies-sample', 'sample')
  on conflict do nothing;
  for person in
    select u.id as uid, u.email, p.role, p.id as pid
    from auth.users u join public.profiles p on p.user_id = u.id order by p.role, u.email
  loop
    perform set_config('request.jwt.claims', json_build_object('sub', person.uid, 'role', 'authenticated')::text, true);
    set local role authenticated;
    -- Only Student A's sample rows count (another student correctly sees their own My Path)
    select count(*) into rows1 from public.my_path where student_id = a;
    select count(*) into rows2 from public.portfolio_items where student_id = a;
    reset role;
    insert into my_path_test values (person.email, person.role, rows1, rows2,
      case
        when person.pid = a and rows1 >= 1 and rows2 >= 1 then 'sees their own ✅'
        when person.pid <> a and rows1 = 0 and rows2 = 0 then 'sees none ✅'
        else 'WRONG ⚠️' end);
  end loop;
  perform set_config('request.jwt.claims', '', true);
  delete from public.portfolio_items where student_id = a and item_key = 'test-policies-sample';
  if not had then
    delete from public.my_path where student_id = a;
  end if;
end $$;
select * from my_path_test order by role, login;

-- My Path sharing: Test Student A's direction (stage, choices, interests) is
-- seen by their group's facilitators and admins always; with "share my roadmap" and "share my
-- portfolio" on, also their mission and portfolio, by their staff and cleared mentor; never by
-- parents or other students. Their own sample rows and switches are put back at the end.
drop table if exists pg_temp.path_share_test;
create temp table path_share_test (login text, role text, sees_stage boolean, sees_mission boolean, portfolio_rows int, result text);
grant all on path_share_test to authenticated;
do $$
declare
  a uuid; had record; person record; st text; mi text; n int; staff boolean; staff_or_mentor boolean;
begin
  perform set_config('request.jwt.claims', '', true);
  select p.id into a from public.profiles p where lower(p.email) = 'delivered+studenta@messagebird.dev';
  select * into had from public.my_path where student_id = a;
  insert into public.my_path (student_id, stage, mission, share_path, share_portfolio, show_on_profile)
    values (a, 'navigator', 'test-policies.sql mission', true, true, false)
    on conflict (student_id) do update set stage = 'navigator', mission = 'test-policies.sql mission',
      share_path = true, share_portfolio = true, show_on_profile = false;
  insert into public.portfolio_items (student_id, item_key, done_at) values (a, 'test-policies-share', now()) on conflict do nothing;
  for person in
    select u.id as uid, u.email, p.role, p.id as pid
    from auth.users u join public.profiles p on p.user_id = u.id order by p.role, u.email
  loop
    staff := person.role = 'admin' or exists (
      select 1 from public.enrollments e join public.class_instructors ci on ci.class_id = e.class_id
      where e.student_id = a and ci.instructor_id = person.pid);
    staff_or_mentor := staff or exists (
      select 1 from public.profiles m where m.id = person.pid and m.role = 'mentor' and m.training_complete
        and (exists (select 1 from public.enrollments e join public.class_mentors cm on cm.class_id = e.class_id
                     where e.student_id = a and cm.mentor_id = person.pid)
             or exists (select 1 from public.mentor_links ml where ml.student_id = a and ml.mentor_id = person.pid)));
    perform set_config('request.jwt.claims', json_build_object('sub', person.uid, 'role', 'authenticated')::text, true);
    set local role authenticated;
    select c.stage, c.mission into st, mi from public.my_path_cards c where c.student_id = a;
    select count(*) into n from public.portfolio_items where student_id = a and item_key = 'test-policies-share';
    reset role;
    insert into path_share_test values (person.email, person.role, st is not null, mi is not null, n,
      case
        when person.pid = a and st is not null and mi is not null and n = 1 then 'themselves ✅'
        when person.pid <> a and staff and st is not null and mi is not null and n = 1 then 'staff: sees it ✅'
        when person.pid <> a and not staff and staff_or_mentor and st is null and mi is not null and n = 1 then 'mentor: shared only ✅'
        when person.pid <> a and not staff_or_mentor and st is null and mi is null and n = 0 then 'sees none ✅'
        else 'WRONG ⚠️' end);
    st := null; mi := null;
  end loop;
  perform set_config('request.jwt.claims', '', true);
  delete from public.portfolio_items where student_id = a and item_key = 'test-policies-share';
  if had.student_id is null then
    delete from public.my_path where student_id = a;
  else
    update public.my_path set stage = had.stage, mission = had.mission, share_path = had.share_path,
      share_portfolio = had.share_portfolio, show_on_profile = had.show_on_profile where student_id = a;
  end if;
end $$;
select * from path_share_test order by role, login;

-- Bright Path Saturdays: program information. Everyone logged in can read it (7 demo
-- days), and nobody can add, change or remove one from the browser, not even admins (only our
-- server does). Each try is undone straight away.
drop table if exists pg_temp.program_days_test;
create temp table program_days_test (login text, role text, days_seen int, try_change text);
grant all on program_days_test to authenticated;
do $$
declare
  person record;
  n int;
  changed int;
  outcome text;
begin
  for person in
    select u.id as uid, u.email, p.role
    from auth.users u join public.profiles p on p.user_id = u.id order by p.role, u.email
  loop
    perform set_config('request.jwt.claims', json_build_object('sub', person.uid, 'role', 'authenticated')::text, true);
    set local role authenticated;
    select count(*) into n from public.program_days;
    outcome := 'blocked ✅';
    begin
      update public.program_days set theme = 'test' where true;
      get diagnostics changed = row_count;
      raise exception 'undo:%', changed;
    exception when others then
      if sqlerrm like 'undo:%' and sqlerrm <> 'undo:0' then outcome := 'ALLOWED ⚠️ (change)'; end if;
    end;
    begin
      insert into public.program_days (day, theme) values (date '2000-01-01', 'test');
      raise exception 'undo:1';
    exception when others then
      if sqlerrm = 'undo:1' then outcome := 'ALLOWED ⚠️ (add)'; end if;
    end;
    begin
      delete from public.program_days where true;
      get diagnostics changed = row_count;
      raise exception 'undo:%', changed;
    exception when others then
      if sqlerrm like 'undo:%' and sqlerrm <> 'undo:0' then outcome := 'ALLOWED ⚠️ (remove)'; end if;
    end;
    reset role;
    insert into program_days_test values (person.email, person.role, n, outcome);
  end loop;
  perform set_config('request.jwt.claims', '', true);
end $$;
select * from program_days_test order by role, login;
-- Group chats: a sample message in Tech Explorers' chat. People in Tech Explorers
-- (its students, facilitators and cleared mentors) and admins see it (1); everyone else 0, parents
-- included. Nobody can add a message from the browser, not even admins (only our server, after
-- the automatic check). Removed again at the end.
drop table if exists pg_temp.chat_test;
create temp table chat_test (login text, role text, messages_seen int, try_add text, result text);
grant all on chat_test to authenticated;
do $$
declare
  club uuid;
  person record;
  n int;
  added text;
  member boolean;
begin
  perform set_config('request.jwt.claims', '', true);
  select id into club from public.classes where name = 'Tech Explorers';
  insert into public.chat_messages (class_id, body) values (club, 'test-policies.sql sample');
  for person in
    select u.id as uid, u.email, p.role, p.id as pid
    from auth.users u join public.profiles p on p.user_id = u.id order by p.role, u.email
  loop
    member := person.role = 'admin'
      or exists (select 1 from public.enrollments e where e.class_id = club and e.student_id = person.pid)
      or exists (select 1 from public.class_instructors ci where ci.class_id = club and ci.instructor_id = person.pid)
      or exists (select 1 from public.class_mentors cm join public.profiles m on m.id = cm.mentor_id
                 where cm.class_id = club and cm.mentor_id = person.pid and m.training_complete);
    perform set_config('request.jwt.claims', json_build_object('sub', person.uid, 'role', 'authenticated')::text, true);
    set local role authenticated;
    select count(*) into n from public.chat_messages where body = 'test-policies.sql sample';
    begin
      insert into public.chat_messages (class_id, author_id, body) values (club, person.pid, 'test');
      raise exception 'undo';
    exception when others then
      added := case when sqlerrm = 'undo' then 'ALLOWED ⚠️' else 'blocked ✅' end;
    end;
    reset role;
    insert into chat_test values (person.email, person.role, n, added,
      case when (member and n = 1) or (not member and n = 0) then 'right ✅' else 'WRONG ⚠️' end);
  end loop;
  perform set_config('request.jwt.claims', '', true);
  delete from public.chat_messages where body = 'test-policies.sql sample';
end $$;
select * from chat_test order by role, login;

-- Group chats and blocks (code review, Nov 25): a message by Test Student B in Tech Explorers'
-- chat. Test Student A sees it (1) until they block B for a moment, then not (0). Everything is
-- removed again at the end.
drop table if exists pg_temp.block_chat_test;
create temp table block_chat_test (check_name text, seen int, result text);
grant all on block_chat_test to authenticated;
do $$
declare club uuid; a record; b uuid; n int;
begin
  perform set_config('request.jwt.claims', '', true);
  select id into club from public.classes where name = 'Tech Explorers';
  select u.id as uid, p.id as pid into a from auth.users u join public.profiles p on p.user_id = u.id
    where lower(p.email) = 'delivered+studenta@messagebird.dev';
  select p.id into b from public.profiles p where lower(p.email) = 'delivered+studentb@messagebird.dev';
  insert into public.chat_messages (class_id, author_id, body) values (club, b, 'test-policies.sql block sample');

  perform set_config('request.jwt.claims', json_build_object('sub', a.uid, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.chat_messages where body = 'test-policies.sql block sample';
  reset role;
  insert into block_chat_test values ('A sees B before a block', n, case when n = 1 then 'right ✅' else 'WRONG ⚠️' end);

  perform set_config('request.jwt.claims', '', true);
  insert into public.blocks (blocker_id, blocked_id, created_at) values (a.pid, b, timestamptz '2000-01-01');
  perform set_config('request.jwt.claims', json_build_object('sub', a.uid, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.chat_messages where body = 'test-policies.sql block sample';
  reset role;
  insert into block_chat_test values ('A no longer sees B after blocking', n, case when n = 0 then 'right ✅' else 'WRONG ⚠️' end);

  perform set_config('request.jwt.claims', '', true);
  delete from public.blocks where created_at = timestamptz '2000-01-01';
  delete from public.chat_messages where body = 'test-policies.sql block sample';
end $$;
select * from block_chat_test;

-- Community and blocks (from a security review): Test Student A sees a post and comment by
-- Test Student B (2) until they block B for a moment, then neither (0). The database now says the
-- same as the app. Everything is removed again at the end.
drop table if exists pg_temp.block_post_test;
create temp table block_post_test (check_name text, seen int, result text);
grant all on block_post_test to authenticated;
do $$
declare a record; b uuid; post uuid; cmt uuid; n int; m int;
begin
  perform set_config('request.jwt.claims', '', true);
  select u.id as uid, p.id as pid into a from auth.users u join public.profiles p on p.user_id = u.id
    where lower(p.email) = 'delivered+studenta@messagebird.dev';
  select p.id into b from public.profiles p where lower(p.email) = 'delivered+studentb@messagebird.dev';
  insert into public.posts (author_id, body, status) values (b, 'test-policies.sql block post sample', 'visible') returning id into post;
  insert into public.comments (post_id, author_id, body, status) values (post, b, 'test-policies.sql block comment sample', 'visible') returning id into cmt;
  perform set_config('request.jwt.claims', json_build_object('sub', a.uid, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.posts where id = post;
  select count(*) into m from public.comments where id = cmt;
  reset role;
  insert into block_post_test values ('A sees B''s post and comment before a block', n + m, case when n = 1 and m = 1 then 'right ✅' else 'WRONG ⚠️' end);
  perform set_config('request.jwt.claims', '', true);
  insert into public.blocks (blocker_id, blocked_id, created_at) values (a.pid, b, timestamptz '2000-01-01');
  perform set_config('request.jwt.claims', json_build_object('sub', a.uid, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.posts where id = post;
  select count(*) into m from public.comments where id = cmt;
  reset role;
  insert into block_post_test values ('A no longer sees them after blocking', n + m, case when n = 0 and m = 0 then 'right ✅' else 'WRONG ⚠️' end);
  perform set_config('request.jwt.claims', '', true);
  delete from public.blocks where created_at = timestamptz '2000-01-01';
  delete from public.posts where id = post; -- the comment goes with it
end $$;
select * from block_post_test;

-- Reactions on chat messages: a sample message in Tech Explorers'
-- chat with a heart from Test Student B. Whoever sees the message sees the reaction (1), everyone
-- else 0. Test Student A stops seeing B's reaction while they block B. Nobody can add a reaction
-- from the browser (only our server). Everything is removed again at the end.
drop table if exists pg_temp.chat_reaction_test;
create temp table chat_reaction_test (login text, role text, messages_seen int, reactions_seen int, try_react text, result text);
grant all on chat_reaction_test to authenticated;
do $$
declare
  club uuid;
  msg uuid;
  bare uuid;
  b uuid;
  person record;
  n int;
  r int;
  added text;
begin
  perform set_config('request.jwt.claims', '', true);
  select id into club from public.classes where name = 'Tech Explorers';
  select p.id into b from public.profiles p where lower(p.email) = 'delivered+studentb@messagebird.dev';
  insert into public.chat_messages (class_id, body) values (club, 'test-policies.sql reaction sample') returning id into msg;
  insert into public.chat_reactions (message_id, person_id, kind) values (msg, b, 'heart');
  -- A second message with no reactions, for the "try to add" check (no duplicate to get in the way)
  insert into public.chat_messages (class_id, body) values (club, 'test-policies.sql reaction sample 2') returning id into bare;
  for person in
    select u.id as uid, u.email, p.role, p.id as pid
    from auth.users u join public.profiles p on p.user_id = u.id order by p.role, u.email
  loop
    perform set_config('request.jwt.claims', json_build_object('sub', person.uid, 'role', 'authenticated')::text, true);
    set local role authenticated;
    select count(*) into n from public.chat_messages where id = msg;
    select count(*) into r from public.chat_reactions where message_id = msg;
    begin
      insert into public.chat_reactions (message_id, person_id, kind) values (bare, person.pid, 'clap');
      raise exception 'undo';
    exception when others then
      added := case when sqlerrm = 'undo' then 'ALLOWED ⚠️' else 'blocked ✅' end;
    end;
    reset role;
    insert into chat_reaction_test values (person.email, person.role, n, r, added,
      case when r = n and added = 'blocked ✅' then 'right ✅' else 'WRONG ⚠️' end);
  end loop;

  -- Test Student A blocks B for a moment: B's reaction disappears for them
  perform set_config('request.jwt.claims', '', true);
  insert into public.blocks (blocker_id, blocked_id, created_at)
    select p.id, b, timestamptz '2000-01-01' from public.profiles p where lower(p.email) = 'delivered+studenta@messagebird.dev';
  for person in
    select u.id as uid, u.email, p.role from auth.users u join public.profiles p on p.user_id = u.id
    where lower(p.email) = 'delivered+studenta@messagebird.dev'
  loop
    perform set_config('request.jwt.claims', json_build_object('sub', person.uid, 'role', 'authenticated')::text, true);
    set local role authenticated;
    select count(*) into r from public.chat_reactions where message_id = msg;
    reset role;
    insert into chat_reaction_test values (person.email || ' (blocking B)', person.role, null, r, null,
      case when r = 0 then 'right ✅' else 'WRONG ⚠️' end);
  end loop;

  perform set_config('request.jwt.claims', '', true);
  delete from public.blocks where created_at = timestamptz '2000-01-01';
  delete from public.chat_messages where id in (msg, bare); -- the reaction goes with it
end $$;
select * from chat_reaction_test order by role, login;

-- Plan tracking (Dec 12): Test Student B ticks a Tech Explorers checklist item. They see their
-- own tick (1); the group's facilitators, cleared mentors and admins see it (1); everyone else,
-- Test Student A and parents included, sees 0, so no student learns who hasn't finished. Nobody can
-- add a tick from the browser. Removed again at the end.
drop table if exists pg_temp.tick_test;
create temp table tick_test (login text, role text, ticks_seen int, try_tick text, result text);
grant all on tick_test to authenticated;
do $$
declare
  club uuid;
  item uuid;
  bare uuid;
  b uuid;
  person record;
  n int;
  added text;
  allowed boolean;
begin
  perform set_config('request.jwt.claims', '', true);
  select id into club from public.classes where name = 'Tech Explorers';
  select p.id into b from public.profiles p where lower(p.email) = 'delivered+studentb@messagebird.dev';
  insert into public.plan_items (class_id, title, position) values (club, 'test-policies.sql tick sample', 999) returning id into item;
  insert into public.plan_item_ticks (item_id, student_id) values (item, b);
  -- A second item with no ticks, for the "try to tick" check (no duplicate to get in the way)
  insert into public.plan_items (class_id, title, position) values (club, 'test-policies.sql tick sample 2', 1000) returning id into bare;
  for person in
    select u.id as uid, u.email, p.role, p.id as pid
    from auth.users u join public.profiles p on p.user_id = u.id order by p.role, u.email
  loop
    allowed := person.pid = b or person.role = 'admin'
      or exists (select 1 from public.class_instructors ci where ci.class_id = club and ci.instructor_id = person.pid)
      or exists (select 1 from public.class_mentors cm join public.profiles m on m.id = cm.mentor_id
                 where cm.class_id = club and cm.mentor_id = person.pid and m.training_complete);
    perform set_config('request.jwt.claims', json_build_object('sub', person.uid, 'role', 'authenticated')::text, true);
    set local role authenticated;
    select count(*) into n from public.plan_item_ticks where item_id = item;
    begin
      insert into public.plan_item_ticks (item_id, student_id) values (bare, person.pid);
      raise exception 'undo';
    exception when others then
      added := case when sqlerrm = 'undo' then 'ALLOWED ⚠️' else 'blocked ✅' end;
    end;
    reset role;
    insert into tick_test values (person.email, person.role, n, added,
      case when ((allowed and n = 1) or (not allowed and n = 0)) and added = 'blocked ✅' then 'right ✅' else 'WRONG ⚠️' end);
  end loop;
  perform set_config('request.jwt.claims', '', true);
  delete from public.plan_items where id in (item, bare); -- the tick goes with it
end $$;
select * from tick_test order by role, login;

-- Step tracking (Dec 12, from the code review): the same check for a project step. Test Student B
-- ticks a sample step of the demo project (Team Lantern's brief since Dec 17); only they, the group's facilitators,
-- cleared mentors and admins see it (1); everyone else 0. Removed again at the end.
drop table if exists pg_temp.step_tick_test;
create temp table step_tick_test (login text, role text, ticks_seen int, result text);
grant all on step_tick_test to authenticated;
do $$
declare
  club uuid;
  proj uuid;
  step uuid;
  b uuid;
  person record;
  n int;
  allowed boolean;
begin
  perform set_config('request.jwt.claims', '', true);
  -- The demo project and its group (Dec 17: the project is Team Lantern's brief, not a career group's)
  select id, class_id into proj, club from public.projects where title = 'Homework Helper App';
  select p.id into b from public.profiles p where lower(p.email) = 'delivered+studentb@messagebird.dev';
  insert into public.project_steps (project_id, title, position) values (proj, 'test-policies.sql step sample', 999) returning id into step;
  insert into public.project_step_ticks (step_id, student_id) values (step, b);
  for person in
    select u.id as uid, u.email, p.role, p.id as pid
    from auth.users u join public.profiles p on p.user_id = u.id order by p.role, u.email
  loop
    allowed := person.pid = b or person.role = 'admin'
      or exists (select 1 from public.class_instructors ci where ci.class_id = club and ci.instructor_id = person.pid)
      or exists (select 1 from public.class_mentors cm join public.profiles m on m.id = cm.mentor_id
                 where cm.class_id = club and cm.mentor_id = person.pid and m.training_complete);
    perform set_config('request.jwt.claims', json_build_object('sub', person.uid, 'role', 'authenticated')::text, true);
    set local role authenticated;
    select count(*) into n from public.project_step_ticks where step_id = step;
    reset role;
    insert into step_tick_test values (person.email, person.role, n,
      case when (allowed and n = 1) or (not allowed and n = 0) then 'right ✅' else 'WRONG ⚠️' end);
  end loop;
  perform set_config('request.jwt.claims', '', true);
  delete from public.project_steps where id = step; -- the tick goes with it
end $$;
select * from step_tick_test order by role, login;

-- One-on-one messages (part 2): a sample conversation between Test Student A and
-- Test Student B, with one message by B. Only A (and admins) see the conversation and the
-- message (1 each); everyone else 0, mentors, facilitators and parents included. Nobody can add
-- a conversation or a message from the browser. Removed again at the end.
drop table if exists pg_temp.direct_test;
create temp table direct_test (login text, role text, conversations_seen int, messages_seen int, try_add text, result text);
grant all on direct_test to authenticated;
do $$
declare
  a uuid; b uuid; conv uuid; person record; n1 int; n2 int; added text; may boolean;
begin
  perform set_config('request.jwt.claims', '', true);
  select id into a from public.profiles where lower(email) = 'delivered+studenta@messagebird.dev';
  select id into b from public.profiles where lower(email) = 'delivered+studentb@messagebird.dev';
  insert into public.direct_conversations (student_a, student_b)
    values (least(a, b), greatest(a, b))
    on conflict (student_a, student_b) do update set student_a = excluded.student_a
    returning id into conv;
  insert into public.chat_messages (conversation_id, author_id, body) values (conv, b, 'test-policies.sql direct sample');
  for person in
    select u.id as uid, u.email, p.role, p.id as pid
    from auth.users u join public.profiles p on p.user_id = u.id order by p.role, u.email
  loop
    may := person.role = 'admin' or person.pid in (a, b);
    perform set_config('request.jwt.claims', json_build_object('sub', person.uid, 'role', 'authenticated')::text, true);
    set local role authenticated;
    select count(*) into n1 from public.direct_conversations where id = conv;
    select count(*) into n2 from public.chat_messages where body = 'test-policies.sql direct sample';
    begin
      insert into public.chat_messages (conversation_id, author_id, body) values (conv, person.pid, 'test');
      raise exception 'undo';
    exception when others then
      added := case when sqlerrm = 'undo' then 'ALLOWED ⚠️' else 'blocked ✅' end;
    end;
    reset role;
    insert into direct_test values (person.email, person.role, n1, n2, added,
      case when (may and n1 = 1 and n2 = 1) or (not may and n1 = 0 and n2 = 0) then 'right ✅' else 'WRONG ⚠️' end);
  end loop;
  perform set_config('request.jwt.claims', '', true);
  delete from public.chat_messages where body = 'test-policies.sql direct sample';
  -- Only remove the sample conversation if it has no real messages
  delete from public.direct_conversations d where d.id = conv
    and not exists (select 1 from public.chat_messages m where m.conversation_id = d.id);
end $$;
select * from direct_test order by role, login;

-- Staff-to-parent messages: a sample message from Tech Explorers' first
-- facilitator to Tech Explorers' parents, sent to Alex Parent. Admins, Tech Explorers' facilitators
-- and Alex see it and one "who it went to" row (1 and 1); everyone else 0 and 0: students, mentors
-- and other parents. Nobody can add one from the browser, not even admins (only our server).
-- Removed again at the end.
drop table if exists pg_temp.notice_test;
create temp table notice_test (login text, role text, notices_seen int, rows_seen int, try_add text, result text);
grant all on notice_test to authenticated;
do $$
declare
  club uuid;
  sender uuid;
  alex uuid;
  notice uuid;
  person record;
  n1 int;
  n2 int;
  added text;
  may boolean;
begin
  perform set_config('request.jwt.claims', '', true);
  select id into club from public.classes where name = 'Tech Explorers';
  select ci.instructor_id into sender from public.class_instructors ci where ci.class_id = club limit 1;
  select id into alex from public.profiles where lower(email) = 'delivered+parent1@messagebird.dev';
  insert into public.parent_notices (author_id, audience, class_id, title, body)
    values (sender, 'group', club, 'test-policies.sql sample', 'Remember to bring your computers!')
    returning id into notice;
  insert into public.parent_notice_recipients (notice_id, parent_id) values (notice, alex);
  for person in
    select u.id as uid, u.email, p.role, p.id as pid
    from auth.users u join public.profiles p on p.user_id = u.id order by p.role, u.email
  loop
    may := person.role = 'admin' or person.pid = alex
      or exists (select 1 from public.class_instructors ci where ci.class_id = club and ci.instructor_id = person.pid);
    perform set_config('request.jwt.claims', json_build_object('sub', person.uid, 'role', 'authenticated')::text, true);
    set local role authenticated;
    select count(*) into n1 from public.parent_notices where id = notice;
    select count(*) into n2 from public.parent_notice_recipients where notice_id = notice;
    begin
      insert into public.parent_notices (author_id, audience, title, body) values (person.pid, 'all', 'test', 'test');
      raise exception 'undo';
    exception when others then
      added := case when sqlerrm = 'undo' then 'ALLOWED ⚠️' else 'blocked ✅' end;
    end;
    reset role;
    insert into notice_test values (person.email, person.role, n1, n2, added,
      case when added = 'blocked ✅' and ((may and n1 = 1 and n2 = 1) or (not may and n1 = 0 and n2 = 0))
           then 'right ✅' else 'WRONG ⚠️' end);
  end loop;
  perform set_config('request.jwt.claims', '', true);
  delete from public.parent_notices where id = notice;
end $$;
select * from notice_test order by role, login;

-- New-message alerts: a sample alert row for Test Student A. Only they
-- sees it (1); everyone else 0, admins included (it's private and only our server uses it).
-- Nobody can add one from the browser. Everyone can change their own message_alerts setting, and
-- nobody can change someone else's (admins can, by an existing admin rule). Only the sample row is
-- counted, and any row they had for Tech Explorers before is put back exactly as it was at the end.
drop table if exists pg_temp.alert_test;
create temp table alert_test (login text, role text, rows_seen int, try_add text, own_setting text, others_setting text, result text);
grant all on alert_test to authenticated;
do $$
declare
  student uuid;
  other uuid;
  person record;
  n int;
  added text;
  own text;
  others text;
  club uuid;
  had_row boolean;
  old_alerted timestamptz;
  old_opened timestamptz;
begin
  perform set_config('request.jwt.claims', '', true);
  select id into student from public.profiles where lower(email) = 'delivered+studenta@messagebird.dev';
  select id into club from public.classes where name = 'Tech Explorers';
  select true, alerted_at, opened_at into had_row, old_alerted, old_opened
    from public.message_alert_state where profile_id = student and place = 'group:' || club;
  insert into public.message_alert_state (profile_id, place, alerted_at)
    values (student, 'group:' || club, now())
    on conflict (profile_id, place) do update set alerted_at = excluded.alerted_at;
  for person in
    select u.id as uid, u.email, p.role, p.id as pid, p.message_alerts
    from auth.users u join public.profiles p on p.user_id = u.id order by p.role, u.email
  loop
    select id into other from public.profiles where id <> person.pid order by id limit 1;
    perform set_config('request.jwt.claims', json_build_object('sub', person.uid, 'role', 'authenticated')::text, true);
    set local role authenticated;
    select count(*) into n from public.message_alert_state where profile_id = student and place = 'group:' || club;
    begin
      insert into public.message_alert_state (profile_id, place) values (person.pid, 'group:' || club);
      raise exception 'undo';
    exception when others then
      added := case when sqlerrm = 'undo' then 'ALLOWED ⚠️' else 'blocked ✅' end;
    end;
    begin
      update public.profiles set message_alerts = true where id = person.pid;
      own := case when found then 'allowed ✅' else 'blocked ⚠️' end;
      raise exception 'undo';
    exception when others then
      if sqlerrm <> 'undo' then own := 'blocked ⚠️'; end if;
    end;
    begin
      update public.profiles set message_alerts = true where id = other;
      others := case when found then 'ALLOWED' else 'blocked ✅' end;
      raise exception 'undo';
    exception when others then
      if sqlerrm <> 'undo' then others := 'blocked ✅'; end if;
    end;
    reset role;
    insert into alert_test values (person.email, person.role, n, added, own,
      case when person.role = 'admin' and others = 'ALLOWED' then 'allowed (admin) ✅' when others = 'ALLOWED' then 'ALLOWED ⚠️' else others end,
      case when added = 'blocked ✅' and own = 'allowed ✅'
                and (others = 'blocked ✅' or person.role = 'admin')
                and ((person.pid = student and n = 1) or (person.pid <> student and n = 0))
           then 'right ✅' else 'WRONG ⚠️' end);
  end loop;
  perform set_config('request.jwt.claims', '', true);
  if coalesce(had_row, false) then
    update public.message_alert_state set alerted_at = old_alerted, opened_at = old_opened
      where profile_id = student and place = 'group:' || club;
  else
    delete from public.message_alert_state where profile_id = student and place = 'group:' || club;
  end if;
end $$;
select * from alert_test order by role, login;

-- Badges: a badge means they attended, so the first demo student's badges are seen by
-- them and admins always, and by people who can see their profile only while they show them. The
-- test looks at both: with "Show my badges on my profile" on, then off for a moment (put back
-- straight away). Nobody can add a badge from the browser, not even admins (only our server).
drop table if exists pg_temp.badge_test;
create temp table badge_test (login text, role text, seen_when_shown int, seen_when_hidden int, try_add text, result text);
grant all on badge_test to authenticated;
do $$
declare
  student uuid;
  was_shown boolean;
  person record;
  shown int;
  hidden int;
  sees_profile boolean;
  added text;
begin
  perform set_config('request.jwt.claims', '', true);
  select p.id, p.show_badges into student, was_shown
    from public.profiles p where p.role = 'student' and p.is_demo order by p.first_name limit 1;
  insert into public.earned_badges (student_id, day) values (student, date '2000-01-01') on conflict do nothing;
  for person in
    select u.id as uid, u.email, p.role, p.id as pid
    from auth.users u join public.profiles p on p.user_id = u.id order by p.role, u.email
  loop
    update public.profiles set show_badges = true where id = student;
    perform set_config('request.jwt.claims', json_build_object('sub', person.uid, 'role', 'authenticated')::text, true);
    set local role authenticated;
    select count(*) into shown from public.earned_badges where student_id = student and day = date '2000-01-01';
    select private.can_see_profile(student) into sees_profile;
    begin
      insert into public.earned_badges (student_id, day) values (person.pid, date '2000-01-02');
      added := 'ALLOWED ⚠️';
      raise exception 'undo';
    exception when others then
      if sqlerrm <> 'undo' then added := 'blocked ✅'; end if;
    end;
    reset role;
    update public.profiles set show_badges = false where id = student;
    set local role authenticated;
    select count(*) into hidden from public.earned_badges where student_id = student and day = date '2000-01-01';
    reset role;
    insert into badge_test values (person.email, person.role, shown, hidden, added,
      case
        when added <> 'blocked ✅' then 'WRONG ⚠️'
        when (person.pid = student or person.role = 'admin') and shown = 1 and hidden = 1 then 'themselves or admin: always ✅'
        when person.pid <> student and person.role <> 'admin' and sees_profile and shown = 1 and hidden = 0 then 'only when they show them ✅'
        when person.pid <> student and person.role <> 'admin' and not sees_profile and shown = 0 and hidden = 0 then 'never (not connected) ✅'
        else 'WRONG ⚠️' end);
  end loop;
  perform set_config('request.jwt.claims', '', true);
  update public.profiles set show_badges = was_shown where id = student;
  delete from public.earned_badges where student_id = student and day = date '2000-01-01';
end $$;
select * from badge_test order by role, login;

-- Group chat links: the Tech Explorers' links are seen by its students and facilitators,
-- and admins; not parents, not mentors (until the program director decides), not other groups. The expected
-- result is written out by role (not with the rule's own function). Nobody can change them from
-- the browser, not even admins (only our server, for admins).
drop table if exists pg_temp.chat_links_test;
create temp table chat_links_test (login text, role text, sees int, expected int, try_change text, result text);
grant all on chat_links_test to authenticated;
do $$
declare
  club uuid;
  person record;
  n int;
  expect int;
  changed text;
begin
  perform set_config('request.jwt.claims', '', true);
  select id into club from public.classes where name = 'Tech Explorers' limit 1;
  for person in
    select u.id as uid, u.email, p.role, p.id as pid
    from auth.users u join public.profiles p on p.user_id = u.id order by p.role, u.email
  loop
    expect := case
      when person.role = 'admin' then 1
      when person.role = 'student' and exists (select 1 from public.enrollments e where e.class_id = club and e.student_id = person.pid) then 1
      when person.role = 'instructor' and exists (select 1 from public.class_instructors ci where ci.class_id = club and ci.instructor_id = person.pid) then 1
      else 0 end;
    perform set_config('request.jwt.claims', json_build_object('sub', person.uid, 'role', 'authenticated')::text, true);
    set local role authenticated;
    select count(*) into n from public.group_chat_links where class_id = club;
    begin
      update public.group_chat_links set slack_url = null where class_id = club;
      insert into public.group_chat_links (class_id) values (gen_random_uuid());
      changed := 'ALLOWED ⚠️';
      raise exception 'undo';
    exception when others then
      if sqlerrm <> 'undo' then changed := 'blocked ✅'; end if;
    end;
    reset role;
    insert into chat_links_test values (person.email, person.role, n, expect, changed,
      case when changed = 'blocked ✅' and n = expect then 'right ✅' else 'WRONG ⚠️' end);
  end loop;
  perform set_config('request.jwt.claims', '', true);
end $$;
select * from chat_links_test order by role, login;

-- Program-wide chat links: students, facilitators and admins see the one row; parents
-- and mentors don't (until the program director decides). Nobody changes it from the browser, not even admins.
drop table if exists pg_temp.program_links_test;
create temp table program_links_test (login text, role text, sees int, try_change text, result text);
grant all on program_links_test to authenticated;
do $$
declare
  person record;
  n int;
  changed text;
begin
  for person in
    select u.id as uid, u.email, p.role, p.training_complete
    from auth.users u join public.profiles p on p.user_id = u.id order by p.role, u.email
  loop
    perform set_config('request.jwt.claims', json_build_object('sub', person.uid, 'role', 'authenticated')::text, true);
    set local role authenticated;
    select count(*) into n from public.program_chat_links;
    begin
      update public.program_chat_links set slack_url = null where id;
      changed := 'ALLOWED ⚠️';
      raise exception 'undo';
    exception when others then
      if sqlerrm <> 'undo' then changed := 'blocked ✅'; end if;
    end;
    reset role;
    insert into program_links_test values (person.email, person.role, n, changed,
      case when changed = 'blocked ✅'
                and n = (case when person.role in ('student', 'instructor', 'admin') then 1 else 0 end)
           then 'right ✅' else 'WRONG ⚠️' end);
  end loop;
  perform set_config('request.jwt.claims', '', true);
end $$;
select * from program_links_test order by role, login;

-- LinkedIn links: a student's link shows on their profile card only once they
-- ticked "I'm 16 or older"; a parent's never shows, even with the flag set. Seen as an admin
-- (who can see every card). Everything is put back at the end.
drop table if exists pg_temp.linkedin_test;
create temp table linkedin_test (check_name text, shown boolean, result text);
grant all on linkedin_test to authenticated;
do $$
declare admin_uid uuid; student record; parent record; shown boolean;
begin
  perform set_config('request.jwt.claims', '', true);
  select u.id into admin_uid from auth.users u join public.profiles p on p.user_id = u.id where p.role = 'admin' and p.is_demo limit 1;
  select id, linkedin_url, linkedin_age_ok into student from public.profiles where lower(email) = 'delivered+studenta@messagebird.dev';
  select id, linkedin_url, linkedin_age_ok into parent from public.profiles where lower(email) = 'delivered+parent1@messagebird.dev';
  update public.profiles set linkedin_url = 'https://www.linkedin.com/in/test-policies-student', linkedin_age_ok = false where id = student.id;
  update public.profiles set linkedin_url = 'https://www.linkedin.com/in/test-policies-parent', linkedin_age_ok = true where id = parent.id;
  perform set_config('request.jwt.claims', json_build_object('sub', admin_uid, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select linkedin_url is not null into shown from public.profile_cards where id = student.id;
  insert into linkedin_test values ('student without the tick: hidden', shown, case when not shown then 'right ✅' else 'WRONG ⚠️' end);
  select linkedin_url is not null into shown from public.profile_cards where id = parent.id;
  insert into linkedin_test values ('parent with the flag: hidden', shown, case when not shown then 'right ✅' else 'WRONG ⚠️' end);
  reset role;
  perform set_config('request.jwt.claims', '', true);
  update public.profiles set linkedin_age_ok = true where id = student.id;
  perform set_config('request.jwt.claims', json_build_object('sub', admin_uid, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select linkedin_url is not null into shown from public.profile_cards where id = student.id;
  insert into linkedin_test values ('student with the tick: shown', shown, case when shown then 'right ✅' else 'WRONG ⚠️' end);
  reset role;
  perform set_config('request.jwt.claims', '', true);
  update public.profiles set linkedin_url = student.linkedin_url, linkedin_age_ok = student.linkedin_age_ok where id = student.id;
  update public.profiles set linkedin_url = parent.linkedin_url, linkedin_age_ok = parent.linkedin_age_ok where id = parent.id;
end $$;
select * from linkedin_test;

-- Morning peer groups (Dec 16): only a group's peer leader and admins see its check-ins; nobody
-- writes them from the browser; a student in the group who isn't its leader, and parents, see none;
-- and a student can't be in two peer groups. Uses Test Student A (the demo student with a login) and
-- Test Student B. The test groups are deleted at the end.
drop table if exists pg_temp.peer_checkin_test;
create temp table peer_checkin_test (check_name text, seen int, result text);
grant all on peer_checkin_test to authenticated;
do $$
declare g uuid; g2 uuid; a record; b uuid; parent_uid uuid; n int; wrote boolean;
begin
  perform set_config('request.jwt.claims', '', true);
  select id, user_id into a from public.profiles where lower(email) = 'delivered+studenta@messagebird.dev';
  select id into b from public.profiles where lower(email) = 'delivered+studentb@messagebird.dev';
  select user_id into parent_uid from public.profiles where role = 'parent' and is_demo and user_id is not null limit 1;
  -- If A or B is already in a real peer group (the demo Morning Group A), step out of it for
  -- the check and step back in at the end (a student is in one peer group at a time)
  drop table if exists pg_temp.saved_peer;
  create temp table saved_peer as
    select e.* from public.enrollments e join public.classes c on c.id = e.class_id
    where c.kind = 'peer' and e.student_id in (a.id, b);
  delete from public.enrollments e using public.classes c
    where c.id = e.class_id and c.kind = 'peer' and e.student_id in (a.id, b);
  insert into public.classes (name, kind, leader_id) values ('Policy test peer group', 'peer', a.id) returning id into g;
  insert into public.classes (name, kind) values ('Policy test peer group 2', 'peer') returning id into g2;
  insert into public.enrollments (class_id, student_id) values (g, a.id), (g, b);
  insert into public.peer_checkins (class_id, student_id, saturday) values (g, b, date '2027-01-09');

  begin
    insert into public.enrollments (class_id, student_id) values (g2, b);
    wrote := true;
  exception when others then wrote := false;
  end;
  insert into peer_checkin_test values ('a student can''t join a second peer group', case when wrote then 1 else 0 end, case when not wrote then 'right ✅' else 'WRONG ⚠️' end);

  perform set_config('request.jwt.claims', json_build_object('sub', a.user_id, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.peer_checkins where class_id = g;
  insert into peer_checkin_test values ('the peer leader sees their check-ins', n, case when n = 1 then 'right ✅' else 'WRONG ⚠️' end);
  begin
    insert into public.peer_checkins (class_id, student_id, saturday) values (g, a.id, date '2027-01-09');
    wrote := true;
  exception when others then wrote := false;
  end;
  insert into peer_checkin_test values ('the peer leader can''t write from the browser', case when wrote then 1 else 0 end, case when not wrote then 'right ✅' else 'WRONG ⚠️' end);
  reset role;

  perform set_config('request.jwt.claims', '', true);
  update public.classes set leader_id = b where id = g;
  perform set_config('request.jwt.claims', json_build_object('sub', a.user_id, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.peer_checkins where class_id = g;
  insert into peer_checkin_test values ('a student in the group who isn''t its leader sees none', n, case when n = 0 then 'right ✅' else 'WRONG ⚠️' end);
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', parent_uid, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.peer_checkins where class_id = g;
  insert into peer_checkin_test values ('a parent sees none', n, case when n = 0 then 'right ✅' else 'WRONG ⚠️' end);
  reset role;

  perform set_config('request.jwt.claims', '', true);
  delete from public.classes where id in (g, g2);
  insert into public.enrollments select * from saved_peer;
end $$;
select * from peer_checkin_test;

-- Project teams (Dec 17): a student can be on one project team. Uses Test Student B: if they're already
-- on a team, joining another is refused; if not, they join one test team and the second is
-- refused. The test teams are deleted at the end.
drop table if exists pg_temp.team_test;
create temp table team_test (check_name text, result text);
do $$
declare t1 uuid; t2 uuid; b uuid; wrote boolean; on_team boolean;
begin
  select id into b from public.profiles where lower(email) = 'delivered+studentb@messagebird.dev';
  select exists (select 1 from public.enrollments e join public.classes c on c.id = e.class_id where e.student_id = b and c.kind = 'team') into on_team;
  insert into public.classes (name, kind) values ('Policy test team 1', 'team') returning id into t1;
  insert into public.classes (name, kind) values ('Policy test team 2', 'team') returning id into t2;
  if not on_team then insert into public.enrollments (class_id, student_id) values (t1, b); end if;
  begin
    insert into public.enrollments (class_id, student_id) values (t2, b);
    wrote := true;
  exception when others then wrote := false;
  end;
  insert into team_test values ('a student can''t join a second project team', case when not wrote then 'right ✅' else 'WRONG ⚠️' end);
  delete from public.classes where id in (t1, t2);
end $$;
select * from team_test;

-- Rate limits: a logged-in person (Test Student A) can't call the rate limit
-- function from the browser (only our server can), so nobody can reset or fill someone's count.
drop table if exists pg_temp.rate_limit_test;
create temp table rate_limit_test (check_name text, result text);
grant all on rate_limit_test to authenticated;
do $$
declare a_uid uuid; called boolean;
begin
  select user_id into a_uid from public.profiles where lower(email) = 'delivered+studenta@messagebird.dev';
  perform set_config('request.jwt.claims', json_build_object('sub', a_uid, 'role', 'authenticated')::text, true);
  set local role authenticated;
  begin
    perform public.rate_limit_hit('test-policies', 1, 60);
    called := true;
  exception when others then called := false;
  end;
  reset role;
  perform set_config('request.jwt.claims', '', true);
  insert into rate_limit_test values ('a logged-in person can''t call the rate limit function', case when not called then 'right ✅' else 'WRONG ⚠️' end);
end $$;
select * from rate_limit_test;
