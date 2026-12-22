-- =====================================================================
-- Community. Posts, comments and reactions (Settled Plan, Nov 10 and Nov 15).
--  - A post is for everyone in Bright Path (class_id is null) or for one group (class_id).
--  - Students post text, comment and react. Mentors, facilitators and admins can also add
--    a photo. Parents never post or comment (reactions: see policies.sql, Nov 28).
--  - Everything goes through automatic moderation before anyone sees it, so
--    posts and comments are only ever ADDED BY OUR SERVER (secret key), never straight from
--    the browser. They start as "held" until the check says they can be seen.
--  - Only the poster sees how many reactions their post got (no public like counts).
--  - The poster can turn comments off on their post (NTIA's recommendation, Nov 15).
--
-- Run once in the Supabase SQL Editor, after add-moderation.sql and BEFORE policies.sql
-- (policies.sql adds the security rules for these tables). Safe to run again.
-- =====================================================================

create table if not exists public.posts (
  id                   uuid primary key default gen_random_uuid(),
  author_id            uuid not null references public.profiles(id) on delete cascade,
  class_id             uuid references public.classes(id) on delete cascade, -- null = everyone in Bright Path
  body                 text not null check (char_length(body) between 1 and 2000),
  image_url            text,  -- mentors, facilitators and admins only
  image_alt            text,  -- required when there's a photo
  status               text not null default 'held' check (status in ('visible', 'held', 'hidden')),
  moderation_check_id  uuid references public.moderation_checks(id) on delete set null,
  comments_off         boolean not null default false,
  created_at           timestamptz not null default now(),
  edited_at            timestamptz,
  constraint posts_image_needs_alt check (image_url is null or char_length(coalesce(image_alt, '')) > 0)
);
create index if not exists posts_feed_idx on public.posts (created_at desc) where status = 'visible';
create index if not exists posts_class_idx on public.posts (class_id, created_at desc);
create index if not exists posts_author_idx on public.posts (author_id);

create table if not exists public.comments (
  id                   uuid primary key default gen_random_uuid(),
  post_id              uuid not null references public.posts(id) on delete cascade,
  author_id            uuid not null references public.profiles(id) on delete cascade,
  body                 text not null check (char_length(body) between 1 and 1000),
  status               text not null default 'held' check (status in ('visible', 'held', 'hidden')),
  moderation_check_id  uuid references public.moderation_checks(id) on delete set null,
  created_at           timestamptz not null default now()
);
create index if not exists comments_post_idx on public.comments (post_id, created_at);

create table if not exists public.reactions (
  post_id     uuid not null references public.posts(id) on delete cascade,
  profile_id  uuid not null references public.profiles(id) on delete cascade,
  kind        text not null check (kind in ('heart', 'clap', 'star')), -- ❤️ 👏 ⭐
  created_at  timestamptz not null default now(),
  primary key (post_id, profile_id, kind)
);
create index if not exists reactions_profile_idx on public.reactions (profile_id);

-- Locked by default: only the rules in policies.sql let anyone in.
-- Remove any access Supabase gives new tables by default, then grant only what's needed.
alter table public.posts enable row level security;
alter table public.comments enable row level security;
alter table public.reactions enable row level security;
revoke all on public.posts, public.comments, public.reactions from anon, authenticated;
grant select, insert, update, delete on public.posts, public.comments, public.reactions to service_role;
-- Logged-in people: read; admins also hide or remove (rules in policies.sql). Nobody adds
-- posts or comments from the browser: only our server does, after the safety check.
grant select, update, delete on public.posts, public.comments to authenticated;
-- Reactions are added and removed by each person (parents' only through our server; rules in policies.sql)
grant select, insert, delete on public.reactions to authenticated;

-- ---------------------------------------------------------------------
-- Demo posts, comments and reactions (fake, for the prototype). Safe to run again.
-- ---------------------------------------------------------------------
insert into public.posts (author_id, class_id, body, status, created_at)
select p.id, (select c.id from public.classes c where c.name = v.class_name), v.body, 'visible', v.created_at
from (values
  ('delivered+instructor1@messagebird.dev', null::text,
   'Welcome to Community! This is the place to share ideas, cheer each other on and ask questions. Be kind, keep it about Bright Path, and use Report if something doesn''t feel right.',
   timestamptz '2026-11-09 10:00-05'),
  ('delivered+studenta@messagebird.dev', null,
   'Can''t wait for Saturday! Does anyone else want to practice their project pitch before then?',
   timestamptz '2026-11-12 18:30-05'),
  ('delivered+mentor1@messagebird.dev', null,
   'So proud of everyone''s project ideas so far. Remember: your first idea doesn''t have to be perfect.',
   timestamptz '2026-11-13 12:15-05'),
  ('delivered+instructor1@messagebird.dev', 'Tech Explorers',
   'Tech Explorers: this week we''re sketching our app screens on paper first. Bring a pencil!',
   timestamptz '2026-11-14 09:00-05')
) as v(email, class_name, body, created_at)
join public.profiles p on lower(p.email) = lower(v.email)
where not exists (select 1 from public.posts x where x.body = v.body);

insert into public.comments (post_id, author_id, body, status, created_at)
select x.id, p.id, v.body, 'visible', v.created_at
from (values
  ('Can''t wait for Saturday!%', 'delivered+instructor1@messagebird.dev',
   'Great idea! We can save 10 minutes at the start for pitch practice.', timestamptz '2026-11-12 19:05-05')
) as v(post_start, email, body, created_at)
join public.posts x on x.body like v.post_start
join public.profiles p on lower(p.email) = lower(v.email)
where not exists (select 1 from public.comments c where c.body = v.body);

insert into public.reactions (post_id, profile_id, kind)
select x.id, p.id, v.kind
from (values
  ('Welcome to Community!%', 'delivered+studenta@messagebird.dev', 'heart'),
  ('Can''t wait for Saturday!%', 'delivered+mentor1@messagebird.dev', 'clap')
) as v(post_start, email, kind)
join public.posts x on x.body like v.post_start
join public.profiles p on lower(p.email) = lower(v.email)
on conflict do nothing;

-- Check: the demo posts
select (class_id is null) as for_everyone, status, left(body, 50) as post, created_at
from public.posts order by created_at desc;
