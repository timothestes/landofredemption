-- 148: Keep a record of online games.
--
-- The live game server deletes a finished game about a day after it was created.
-- /api/cron/save-games copies games here every 5 minutes, while they are being
-- played (lib/gameRecords/). One row per game; rematches stay in the same row,
-- split by the REMATCH_STARTED action.
--
-- Before this works, the Resend key must be in the Vault (run once, by hand):
--   select vault.create_secret('<RESEND_API_KEY>', 'resend_api_key');
-- Then send yourself a test email:
--   select public.check_game_records(true);
--
-- Apply BEFORE deploying the cron route.

create table if not exists public.game_records (
  id                 bigint generated always as identity primary key,
  -- The live server's ids start again if it is ever wiped, so an id alone does
  -- not name one game.
  stdb_game_id       bigint not null,
  created_at_micros  bigint not null,
  created_at         timestamptz not null,
  status             text not null,
  format             text not null,
  is_solo            boolean not null,
  turn_number        int not null,
  seat0_user_id      uuid null references auth.users(id) on delete set null,
  seat1_user_id      uuid null references auth.users(id) on delete set null,
  last_action_id     bigint not null,
  game               jsonb not null,
  players            jsonb not null,
  cards              jsonb not null,
  actions            jsonb not null,
  saved_at           timestamptz not null default now(),
  unique (stdb_game_id, created_at_micros)
);

-- How the copy job is doing. One row.
create table if not exists public.game_records_status (
  id               int primary key check (id = 1),
  last_success_at  timestamptz not null default now(),
  last_saved_at    timestamptz not null default now(),
  last_error       text null,
  last_alert_at    timestamptz null
);
insert into public.game_records_status (id) values (1) on conflict do nothing;

-- Private: no policies, so only the service role gets in.
alter table public.game_records enable row level security;
alter table public.game_records_status enable row level security;
revoke all on public.game_records, public.game_records_status from anon, authenticated;

-- Emails when the job has not finished a clean run for an hour, or has saved
-- nothing for 7 days. At most one email a day. This lives in the database so
-- that it still speaks up when the job never runs.
create or replace function public.check_game_records(send_test boolean default false)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  s        public.game_records_status;
  problem  text;
  api_key  text;
begin
  select * into s from public.game_records_status where id = 1;

  if send_test then
    problem := 'This is a test. Alerts for saved games are working.';
  elsif s.last_success_at < now() - interval '1 hour' then
    problem := 'Online games have not been saved since ' || to_char(s.last_success_at at time zone 'UTC', 'YYYY-MM-DD HH24:MI') || ' UTC. '
      || 'The game server deletes a game about a day after it was created. '
      || 'Last error: ' || coalesce(s.last_error, 'none, so the job may not be running at all.');
  elsif s.last_saved_at < now() - interval '7 days' then
    problem := 'The job that saves online games is running, but it has saved nothing for 7 days.';
  else
    return 'ok';
  end if;

  if not send_test and s.last_alert_at > now() - interval '1 day' then
    return 'already alerted';
  end if;

  select decrypted_secret into api_key from vault.decrypted_secrets where name = 'resend_api_key';
  if api_key is null then
    raise exception 'resend_api_key is not in the Vault, so this alert cannot be sent: %', problem;
  end if;

  perform net.http_post(
    url := 'https://api.resend.com/emails',
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || api_key),
    body := jsonb_build_object(
      'from', 'Land of Redemption <hello@landofredemption.com>',
      'to', 'landofredemption@gmail.com',
      'subject', case when send_test then '[Land of Redemption] Save Games test' else '[Land of Redemption] Save Games FAILED' end,
      'text', problem
    )
  );
  if not send_test then
    update public.game_records_status set last_alert_at = now() where id = 1;
  end if;
  return 'sent';
end;
$$;
revoke all on function public.check_game_records(boolean) from public, anon, authenticated;

select cron.schedule('check-game-records', '15 * * * *', 'select public.check_game_records()');
