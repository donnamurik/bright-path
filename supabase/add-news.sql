-- =====================================================================
-- News. Official posts from the program.
--  - Only admins post (decided Nov 9). Facilitators and mentors share in Community.
--  - Each post is for everyone (class_id is null) or for one program (class_id).
--  - Announcements sent from the send page can also be posted here.
--
-- Run once in the Supabase SQL Editor, after add-demo-flag.sql and BEFORE policies.sql
-- (policies.sql adds the security rules for this table). Safe to run again.
-- =====================================================================

create table if not exists public.news (
  id          uuid primary key default gen_random_uuid(),
  kind        text not null check (kind in ('announcement', 'story', 'closure', 'reminder')),
  title       text not null check (char_length(title) between 1 and 120),
  body        text not null check (char_length(body) between 1 and 2000),
  class_id    uuid references public.classes(id) on delete cascade, -- null = everyone
  image_url   text,                                                 -- optional, for later
  image_alt   text,                                                 -- required when there's an image
  author_id   uuid references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now(),
  constraint news_image_needs_alt check (image_url is null or char_length(coalesce(image_alt, '')) > 0)
);

create index if not exists news_created_at_idx on public.news (created_at desc);

-- Locked by default: only the rules in policies.sql let anyone in
alter table public.news enable row level security;
grant select, insert, update, delete on public.news to service_role, authenticated;
-- Note: nothing is granted to "anon" (logged-out visitors), on purpose.

-- Demo posts (fake, for the prototype). Lines starting with "- " show as bullet points.
insert into public.news (kind, title, body, class_id, created_at)
select v.kind, v.title, v.body,
       (select c.id from public.classes c where c.name = v.class_name),
       v.created_at
from (values
  ('announcement', 'Bright Path Is Back on Thursday',
   E'Welcome back! Bright Path meets this Thursday after school.\n- Bring a charged laptop or phone\n- Snacks are provided\nQuestions? Message your facilitator.',
   null, timestamptz '2026-11-02 10:00-05'),
  ('story', 'Our Visit to a Design Studio',
   E'Our group toured a local design studio and met the team.\n- We saw how an app goes from sketch to launch\n- We asked about internships and first jobs\nThank you to everyone who came!',
   null, timestamptz '2026-11-04 16:30-05'),
  ('closure', 'No Bright Path During Thanksgiving Week',
   E'There is no Bright Path the week of November 23 for the Thanksgiving break. We will see you the following week.',
   null, timestamptz '2026-11-06 09:00-05'),
  ('reminder', 'Tech Explorers: Bring Your Project Ideas',
   E'Next Tuesday, bring 2 or 3 ideas for your Bright Path project. Rough ideas are welcome!',
   'Tech Explorers', timestamptz '2026-11-07 12:00-05')
) as v(kind, title, body, class_name, created_at)
where not exists (select 1 from public.news n where n.title = v.title);

-- Check: the demo posts
select kind, title, (class_id is null) as for_everyone, created_at from public.news order by created_at desc;
