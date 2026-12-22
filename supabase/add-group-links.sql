-- =====================================================================
-- Group chat links, Slack and WhatsApp. Slack is the students' main channel today,
-- along with a WhatsApp group (Nov 29). Each Bright Path group's page shows "Open our Slack
-- channel" and "Open our WhatsApp group" buttons. Step 1: links only, no Slack messages
-- inside the app.
--  - Only organization-run channels that staff can monitor (decided Nov 29).
--  - Admins set the links (on the group's Edit page). Saved only by our server, after checking
--    the person is an admin and the link is a real Slack or WhatsApp invite address.
--  - A WhatsApp invite link lets anyone who has it join, so the links are in their own table,
--    readable only by the group's students and facilitators, and admins. Not parents, other groups,
-- or mentors (until the program director decides: a WhatsApp group shows phone numbers and
--    allows private adult-to-student messages, which the mentor rule doesn't allow).
--
-- Run once in the Supabase SQL Editor, BEFORE policies.sql. Safe to run again.
-- =====================================================================

create table if not exists public.group_chat_links (
  class_id      uuid primary key references public.classes(id) on delete cascade,
  slack_url     text,
  whatsapp_url  text,
  updated_at    timestamptz not null default now(),
  updated_by    uuid references public.profiles(id) on delete set null,
  constraint group_chat_links_slack check (
    slack_url is null or (char_length(slack_url) <= 300 and slack_url ~ '^https://([a-z0-9-]+\.)?slack\.com/')),
  constraint group_chat_links_whatsapp check (
    whatsapp_url is null or (char_length(whatsapp_url) <= 300 and whatsapp_url ~ '^https://chat\.whatsapp\.com/[A-Za-z0-9]+$'))
);

-- Locked by default: only the rule in policies.sql lets people read. Only our server writes.
alter table public.group_chat_links enable row level security;
revoke all on public.group_chat_links from anon, authenticated;
grant select on public.group_chat_links to authenticated;
grant select, insert, update, delete on public.group_chat_links to service_role;

-- ---------------------------------------------------------------------
-- Demo data: made-up links for the demo groups, so the buttons show in the demo.
-- They don't lead to real channels.
-- ---------------------------------------------------------------------
insert into public.group_chat_links (class_id, slack_url, whatsapp_url)
select c.id, 'https://brightpath-demo.slack.com/archives/C0DEMO0001', null
from public.classes c
where c.name in ('Tech Explorers', 'Leadership Circle')
on conflict (class_id) do nothing;


-- =====================================================================
-- Program-wide chat links: one Bright Path Slack link (like #general) and one
-- Bright Path WhatsApp group, for everyone in the program. Shown on students' home pages and in
-- Messages. Until it's settled how WhatsApp is set up (one group for all, or one per group),
-- both levels allow a WhatsApp link; a button shows only where a link is set.
--  - One row only (id is always true).
--  - Read: students, facilitators and admins (not parents; not mentors until the program director decides).
--    Saved only by our server, for admins.
-- =====================================================================
create table if not exists public.program_chat_links (
  id            boolean primary key default true check (id),
  slack_url     text,
  whatsapp_url  text,
  updated_at    timestamptz not null default now(),
  updated_by    uuid references public.profiles(id) on delete set null,
  constraint program_chat_links_slack check (
    slack_url is null or (char_length(slack_url) <= 300 and slack_url ~ '^https://([a-z0-9-]+\.)?slack\.com/')),
  constraint program_chat_links_whatsapp check (
    whatsapp_url is null or (char_length(whatsapp_url) <= 300 and whatsapp_url ~ '^https://chat\.whatsapp\.com/[A-Za-z0-9]+$'))
);
alter table public.program_chat_links enable row level security;
revoke all on public.program_chat_links from anon, authenticated;
grant select on public.program_chat_links to authenticated;
grant select, insert, update, delete on public.program_chat_links to service_role;

-- Demo (Dec 1): WhatsApp program-wide only until the program director says otherwise, so the demo
-- groups keep only their made-up Slack channel links. Made up: they don't lead to real channels.
insert into public.program_chat_links (id, slack_url, whatsapp_url)
values (true, 'https://brightpath-demo.slack.com/archives/C0DEMO0000', 'https://chat.whatsapp.com/DemoBrightPathAll0001')
on conflict (id) do nothing;

select (select count(*) from public.group_chat_links) as groups_with_links, (select count(*) from public.program_chat_links) as program_links;
