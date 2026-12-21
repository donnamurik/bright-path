-- =====================================================================
-- Rate limits: how many times a key (a network, a person) did something in the
-- current window. The table is in the private schema, which the browser can't reach, and only our
-- server (service_role) may call public.rate_limit_hit; the app's src/lib/rate-limit.ts uses it.
-- Applied Dec 17. Safe to run again. Re-run test-policies.sql after.
-- =====================================================================
create table if not exists private.rate_limits (
  key          text primary key,
  window_start timestamptz not null default now(),
  hits         integer not null default 0
);

create or replace function public.rate_limit_hit(p_key text, p_max integer, p_seconds integer)
returns boolean language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  insert into private.rate_limits as r (key, window_start, hits) values (p_key, now(), 1)
  on conflict (key) do update set
    hits = case when r.window_start < now() - make_interval(secs => p_seconds) then 1 else r.hits + 1 end,
    window_start = case when r.window_start < now() - make_interval(secs => p_seconds) then now() else r.window_start end
  returning hits into n;
  -- Old keys are cleared now and then, so the table stays small
  if random() < 0.01 then delete from private.rate_limits where window_start < now() - interval '1 day'; end if;
  return n <= p_max;
end;
$$;

revoke all on function public.rate_limit_hit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.rate_limit_hit(text, integer, integer) to service_role;
