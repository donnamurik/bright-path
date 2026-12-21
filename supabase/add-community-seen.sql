-- New-post count on the Community tab: when each person last opened
-- Community. The menu shows a quiet count of newer posts she can see (no alerts, no emails).
-- Set by our server when she opens Community (not while an admin uses "View as"). Her own login
-- could also change her own, which only changes her own number.
-- Safe to run again.
alter table public.profiles add column if not exists community_seen_at timestamptz;
comment on column public.profiles.community_seen_at is 'When she last opened Community: the menu counts newer posts she can see. Set by our server only.';
