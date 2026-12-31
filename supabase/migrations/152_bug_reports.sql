-- 152: Bug reports from anywhere on the site (/api/bug-reports, /admin/reports).
--
-- Apply BEFORE deploying the code. A report and its screenshots are deleted 90
-- days after it is marked done, and a year after it came in at the latest
-- (/api/cron/clean-bug-reports). The same goes for ai_game_reports.

create table if not exists public.bug_reports (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid null references auth.users(id) on delete set null,
  note        text not null check (length(note) between 1 and 2000),
  place       text not null default '' check (length(place) <= 200),
  -- The address of the page, without secrets (lib/bugReports/page.ts).
  page        text not null default '',
  -- Only what someone signed out typed in. A player's own address is looked up when replying.
  email       text null,
  browser     text not null default '',
  screen      text not null default '',
  version     text null,
  error       text null,
  -- An online game: its id, created_at_micros (both name a game_records row) and turn.
  game        jsonb null,
  -- How many there are: <id>/0.jpg, <id>/1.jpg and so on in the bucket below.
  screenshots smallint not null default 0,
  done_at     timestamptz null,
  created_at  timestamptz not null default now()
);
create index if not exists bug_reports_created_at_idx on public.bug_reports (created_at);
create index if not exists bug_reports_user_id_idx on public.bug_reports (user_id);

alter table public.ai_game_reports add column if not exists done_at timestamptz null;

-- Private: no policies, so only the service role gets in.
alter table public.bug_reports enable row level security;
revoke all on public.bug_reports from anon, authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('bug-screenshots', 'bug-screenshots', false, 5242880, array['image/jpeg'])
on conflict (id) do nothing;
