-- The database behind accounts, stats sync and community totals.
-- To rebuild it, run this once in the SQL Editor of a new Supabase project,
-- then put the new project's URL and anon key in
-- frontend/src/lib/supabaseClient.js and set up Turnstile under
-- Authentication > Attack Protection. It holds no user data: back that up
-- separately. This file isn't applied automatically, so update it whenever
-- the live database changes.

begin;

create table public.user_stats (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null default '{}'::jsonb, -- the stats blob, see frontend/src/lib/statsMerge.js
  updated_at timestamptz not null default now(),
  -- Counters behind the community totals. Only record_solve() may write these.
  solved_count integer not null default 0,
  failed_count integer not null default 0,
  last_recorded_at timestamptz
);

-- Each user can only see and change their own row.
alter table public.user_stats enable row level security;

create policy "Users can view their own stats" on public.user_stats
  for select using (auth.uid() = user_id);
create policy "Users can insert their own stats" on public.user_stats
  for insert with check (auth.uid() = user_id);
create policy "Users can update their own stats" on public.user_stats
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Users may write their own stats, but not the counters.
grant select on public.user_stats to anon, authenticated;
revoke insert, update on public.user_stats from anon, authenticated;
grant insert (user_id, data, updated_at), update (user_id, data, updated_at)
  on public.user_stats to authenticated;

create function public.get_global_stats()
 returns table(total_accounts bigint, total_solved bigint, total_failed bigint)
 language sql
 security definer
 set search_path to 'public'
as $function$
  select count(*), coalesce(sum(solved_count), 0), coalesce(sum(failed_count), 0)
  from user_stats;
$function$;

create function public.record_solve(p_solved boolean)
 returns table(solved_count integer, failed_count integer)
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_last timestamptz;
begin
  select u.last_recorded_at into v_last from user_stats u where u.user_id = auth.uid();

  -- Basic sanity check: no human solves puzzles faster than once a second,
  -- back to back, indefinitely. Silently ignore rather than error, so a
  -- burst of legitimate rapid clicks doesn't break anything either.
  if v_last is not null and now() - v_last < interval '1 second' then
    return query select u.solved_count, u.failed_count from user_stats u where u.user_id = auth.uid();
    return;
  end if;

  insert into user_stats (user_id, solved_count, failed_count, last_recorded_at, data)
  values (auth.uid(), case when p_solved then 1 else 0 end, case when p_solved then 0 else 1 end, now(), '{}'::jsonb)
  on conflict (user_id) do update
    set solved_count = user_stats.solved_count + case when p_solved then 1 else 0 end,
        failed_count = user_stats.failed_count + case when p_solved then 0 else 1 end,
        last_recorded_at = now();

  return query select u.solved_count, u.failed_count from user_stats u where u.user_id = auth.uid();
end;
$function$;

grant execute on function public.get_global_stats() to anon, authenticated;
grant execute on function public.record_solve(boolean) to authenticated;

commit;

-- The live project also has rls_auto_enable(), which turns on row level
-- security for new tables. It isn't needed to rebuild the table above.
