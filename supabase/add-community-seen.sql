-- New-post count on the Community tab: when each person last opened
-- Community. The menu shows a quiet count of newer posts they can see (no alerts, no emails).
-- Set by our server when they open Community (not while an admin uses "View as"). Their own login
-- could also change their own, which only changes their own number.
-- Safe to run again.
alter table public.profiles add column if not exists community_seen_at timestamptz;
comment on column public.profiles.community_seen_at is 'When they last opened Community: the menu counts newer posts they can see. Set by our server only.';
