-- 146: Achievements, shown on /achievements and /achievements/<username>.
-- What each one is and says lives in code (lib/achievements/list.ts).
--
-- SCHEMA ONLY: no data.

create table if not exists public.player_achievements (
  user_id      uuid not null references auth.users(id) on delete cascade,
  achievement  text not null check (char_length(achievement) between 1 and 40),
  earned_at    timestamptz not null default now(),
  primary key (user_id, achievement)
);

alter table public.player_achievements enable row level security;

-- Anyone can see what a player has earned.
drop policy if exists "player_achievements_read" on public.player_achievements;
create policy "player_achievements_read" on public.player_achievements
  for select to anon, authenticated
  using (true);

-- The magi game runs in the browser, so a player's own browser says what it
-- earned. That is fine for a game, and only these keys can be claimed that way:
-- an achievement that has to be trusted is written by the server instead.
drop policy if exists "player_achievements_claim" on public.player_achievements;
create policy "player_achievements_claim" on public.player_achievements
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and achievement in (
      'magi-set-out', 'magi-reunited', 'magi-crown', 'magi-house',
      'magi-all-three', 'magi-unharmed', 'magi-home', 'magi-unseen',
      'magi-camel'
    )
  );

-- No update or delete, and the date is always the database's.
revoke all on public.player_achievements from anon, authenticated;
grant select on public.player_achievements to anon, authenticated;
grant insert (user_id, achievement) on public.player_achievements to authenticated;
