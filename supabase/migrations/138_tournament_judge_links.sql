-- 138: Judge invite links, judge removal blocks, and which judges joined by link.
-- Design: docs/superpowers/specs/2026-12-06-judge-invites-design.md
-- Default-deny like tournament_judges (136): service role only, reached through
-- server actions that prove host authority or hold the link's token.

-- One secret invite link per event, made by the host. Anyone signed in who opens it
-- can make themselves a judge of that event, after the checks in the design (§6.5).
-- Reset replaces the token; turning it off deletes the row.
create table public.tournament_judge_links (
  tournament_id uuid primary key references public.tournaments(id) on delete cascade,
  -- Raw, so the host can copy the link again. It guards only rows in this database:
  -- anyone who can read this table can already read the lists.
  token text not null,
  -- sha256 hex of token. Lookups filter on this, so the raw token never rides in a
  -- request URL and never reaches Supabase's API logs.
  token_hash text not null unique,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.tournament_judge_links enable row level security;
revoke all on public.tournament_judge_links from anon, authenticated;

-- Judges the host removed. The invite link refuses them. Any successful add by the
-- host deletes the row. Leaving on one's own writes none. Same shape as
-- tournament_join_blocks (084).
create table public.tournament_judge_blocks (
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (tournament_id, user_id)
);
alter table public.tournament_judge_blocks enable row level security;
revoke all on public.tournament_judge_blocks from anon, authenticated;
-- No policies on either table, on purpose.

-- True when the invite link made this row. Such a judge sees lists only once the event
-- has started, and none while they hold a seat in it (tournamentAccess). Registration
-- closes at the start, so nobody can read the lists by link and then register. The host
-- choosing them (by username, or "Let them see lists now") sets it back to false.
alter table public.tournament_judges add column via_link boolean not null default false;
