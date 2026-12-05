-- 136: Tournament judges: read-only access to one tournament's submitted decklists.
-- Design: docs/superpowers/specs/2026-12-05-tournament-judges-design.md
--
-- Default-deny like tournament_deck_submissions (084): service role only, reached
-- through server actions that prove host or judge authority first
-- (lib/tournament/access.ts). Apply before the deploy that ships the code.

create table public.tournament_judges (
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  added_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  -- Set the first time the judge opens the judge link. Until then the event is not
  -- on their Judging list, so nobody's Tournaments page lists an event they never opened.
  accepted_at timestamptz,
  primary key (tournament_id, user_id)
);

-- "Which events am I judging" reads by user.
create index tournament_judges_user_id_idx on public.tournament_judges (user_id);

alter table public.tournament_judges enable row level security;
revoke all on public.tournament_judges from anon, authenticated;
-- No policies on purpose: service-role only.

-- Judges are added by username, matched ignoring case. Two accounts whose names
-- differ only in capitals would let a lookalike be added in place of the real judge.
-- None exist (checked 2026-12-05: 222 usernames, 222 distinct when lower-cased).
-- setUsernameAction already reports 23505 as "This username is already taken".
create unique index profiles_username_lower_key on public.profiles (lower(username));
