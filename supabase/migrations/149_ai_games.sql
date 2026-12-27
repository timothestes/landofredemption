-- 149: Finished games against the computer (/play/ai), to study how people beat it.
--
-- The game runs in the player's browser, which sends the choices made when it
-- ends. /api/ai-games plays them through the rules engine again and writes the
-- row, so the result and the log are the server's own.

create table if not exists public.ai_games (
  id           uuid primary key,
  user_id      uuid null references auth.users(id) on delete set null,
  -- The person's starter deck. The computer plays the other one.
  deck         text not null check (deck in ('K', 'L')),
  level        text not null check (level in ('easy', 'normal')),
  winner       text not null check (winner in ('person', 'computer', 'tie')),
  conceded     boolean not null,
  souls        int not null,
  computer_souls int not null,
  turns        int not null,
  -- The same seed and moves give the same game, with the rules of that version.
  seed         bigint not null,
  moves        jsonb not null,
  version      text null,
  log          jsonb not null,
  created_at   timestamptz not null default now()
);
create index if not exists ai_games_user_id_idx on public.ai_games (user_id);

alter table public.ai_games enable row level security;

-- Players see which of their own games they won, and nothing else. Only the
-- service role writes.
drop policy if exists "ai_games_read_own" on public.ai_games;
create policy "ai_games_read_own" on public.ai_games
  for select to authenticated
  using ((select auth.uid()) = user_id);
revoke all on public.ai_games from anon, authenticated;
grant select (id, user_id, winner, created_at) on public.ai_games to authenticated;
