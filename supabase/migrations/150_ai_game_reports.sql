-- 150: Problems reported from a game against the computer (/play/ai).
--
-- Each report carries the game so far, finished or not, so it can be played
-- again. /api/ai-games/reports writes the row and emails a notice.

create table if not exists public.ai_game_reports (
  id         uuid primary key default gen_random_uuid(),
  -- The game's own id. It is in ai_games only once the game has ended.
  game_id    uuid not null,
  user_id    uuid null references auth.users(id) on delete set null,
  note       text not null check (length(note) between 1 and 2000),
  screen     text not null default '',
  deck       text not null check (deck in ('K', 'L')),
  level      text not null check (level in ('easy', 'normal')),
  seed       bigint not null,
  moves      jsonb not null,
  version    text null,
  -- The game's log from playing the moves again. Null if the rules refused one.
  log        jsonb null,
  created_at timestamptz not null default now()
);
create index if not exists ai_game_reports_created_at_idx on public.ai_game_reports (created_at);
create index if not exists ai_game_reports_user_id_idx on public.ai_game_reports (user_id);

-- Private: no policies, so only the service role gets in.
alter table public.ai_game_reports enable row level security;
revoke all on public.ai_game_reports from anon, authenticated;
