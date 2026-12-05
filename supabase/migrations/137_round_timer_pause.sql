-- 137: Pause and resume the round timer.
--
-- A round's clock ends at started_at + round_length + paused_ms. While
-- paused_at is set, every screen reads the clock as of paused_at, so it holds
-- still. started_at stays the real start: the host's "Started" line and the
-- repair banner (edited_at >= started_at) depend on it.
--
-- Pause and resume run on the database clock, host only. No app code writes
-- these columns directly. Additive: code without the pause ignores all of it.
-- Design: docs/superpowers/specs/2026-12-05-round-timer-pause-design.md

alter table public.rounds
  add column paused_at timestamptz,
  add column paused_ms bigint not null default 0;

comment on column public.rounds.paused_at is
  'Set while the round timer is paused (database clock, to the millisecond). Null while it runs.';
comment on column public.rounds.paused_ms is
  'Milliseconds the round timer spent in finished pauses. The round ends at started_at + round_length + paused_ms.';

-- A round (re)started is a new clock and never inherits a pause. Start Round
-- is an upsert, so a stale second tab can restart a running, paused round.
create or replace function public.rounds_reset_pause_on_start()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.started_at is distinct from old.started_at then
    new.paused_at := null;
    new.paused_ms := 0;
  end if;
  return new;
end;
$$;

revoke execute on function public.rounds_reset_pause_on_start() from public, anon, authenticated;

create trigger rounds_reset_pause_on_start
  before update of started_at on public.rounds
  for each row execute function public.rounds_reset_pause_on_start();

-- Pause the tournament's current round. Pausing twice keeps the first pause
-- time. Refuses a round that has not started or is over, and one with under a
-- second left (it would freeze at 00:00).
create or replace function public.pause_round(p_tournament_id uuid)
returns public.rounds
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_t record;
  v_round public.rounds;
  v_end timestamptz;
begin
  select host_id, current_round, round_length, has_ended into v_t
    from tournaments
   where id = p_tournament_id;
  if not found then
    raise exception 'pause_round: tournament % not found', p_tournament_id;
  end if;
  if auth.uid() is null or v_t.host_id is distinct from auth.uid() then
    raise exception 'pause_round: not the tournament host';
  end if;

  select * into v_round
    from rounds
   where tournament_id = p_tournament_id
     and round_number = v_t.current_round
     for update;
  if not found or v_round.started_at is null then
    raise exception 'pause_round: round % has not started', v_t.current_round;
  end if;
  if coalesce(v_round.is_completed, false) or coalesce(v_t.has_ended, false) then
    raise exception 'pause_round: round % is over', v_t.current_round;
  end if;

  if v_round.paused_at is not null then
    return v_round;
  end if;

  v_end := v_round.started_at
         + make_interval(mins => v_t.round_length)
         + v_round.paused_ms * interval '1 millisecond';
  if v_end is not null and now() > v_end - interval '1 second' then
    raise exception 'pause_round: time is already up';
  end if;

  update rounds
     set paused_at = date_trunc('milliseconds', now())
   where id = v_round.id
  returning * into v_round;
  return v_round;
end;
$$;

-- Resume the tournament's current round. Adds this pause to paused_ms.
-- Resuming a running round changes nothing.
create or replace function public.resume_round(p_tournament_id uuid)
returns public.rounds
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_t record;
  v_round public.rounds;
begin
  select host_id, current_round, has_ended into v_t
    from tournaments
   where id = p_tournament_id;
  if not found then
    raise exception 'resume_round: tournament % not found', p_tournament_id;
  end if;
  if auth.uid() is null or v_t.host_id is distinct from auth.uid() then
    raise exception 'resume_round: not the tournament host';
  end if;

  select * into v_round
    from rounds
   where tournament_id = p_tournament_id
     and round_number = v_t.current_round
     for update;
  if not found or v_round.started_at is null then
    raise exception 'resume_round: round % has not started', v_t.current_round;
  end if;
  if coalesce(v_round.is_completed, false) or coalesce(v_t.has_ended, false) then
    raise exception 'resume_round: round % is over', v_t.current_round;
  end if;

  if v_round.paused_at is null then
    return v_round;
  end if;

  update rounds
     set paused_ms = paused_ms
           + greatest(0, round(extract(epoch from (now() - paused_at)) * 1000))::bigint,
         paused_at = null
   where id = v_round.id
  returning * into v_round;
  return v_round;
end;
$$;

revoke all on function public.pause_round(uuid) from public;
revoke execute on function public.pause_round(uuid) from anon;
grant execute on function public.pause_round(uuid) to authenticated;

revoke all on function public.resume_round(uuid) from public;
revoke execute on function public.resume_round(uuid) from anon;
grant execute on function public.resume_round(uuid) to authenticated;

-- The public live view (from 109, the only earlier definition) gains the
-- pause, so players' phones freeze too. Unchanged otherwise.
create or replace function public.get_public_round_view(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_t record;
begin
  if p_code is null or length(p_code) <> 6 then
    return null;
  end if;

  select id, name, current_round, n_rounds, round_length, max_score,
         has_started, has_ended, results_published, deck_format, category,
         starting_table_number, numbering_mode
    into v_t
    from public.tournaments
   where code = p_code
     and has_started = true;

  if not found then
    return null;
  end if;

  return jsonb_build_object(
    'server_now', now(),
    'tournament', jsonb_build_object(
      'id', v_t.id,
      'name', v_t.name,
      'current_round', v_t.current_round,
      'n_rounds', v_t.n_rounds,
      'round_length', v_t.round_length,
      'max_score', v_t.max_score,
      'has_started', v_t.has_started,
      'has_ended', v_t.has_ended,
      'results_published', v_t.results_published,
      'deck_format', v_t.deck_format,
      'category', v_t.category,
      'starting_table_number', v_t.starting_table_number,
      'numbering_mode', v_t.numbering_mode
    ),
    'rounds', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', r.id,
        'round_number', r.round_number,
        'started_at', r.started_at,
        'is_completed', r.is_completed,
        'paused_at', r.paused_at,
        'paused_ms', r.paused_ms
      ) order by r.round_number)
      from public.rounds r
      where r.tournament_id = v_t.id
    ), '[]'::jsonb),
    'matches', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', m.id,
        'round', m.round,
        'match_order', m.match_order,
        'table_number', m.table_number,
        'player1_id', m.player1_id,
        'player2_id', m.player2_id,
        'player1_score', m.player1_score,
        'player2_score', m.player2_score,
        'winner_id', m.winner_id,
        'is_tie', m.is_tie
      ) order by m.round, m.table_number nulls first, m.match_order)
      from public.matches m
      where m.tournament_id = v_t.id
    ), '[]'::jsonb),
    'byes', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', b.id,
        'round_number', b.round_number,
        'participant_id', b.participant_id
      ) order by b.round_number)
      from public.byes b
      where b.tournament_id = v_t.id
    ), '[]'::jsonb),
    'participants', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', p.id,
        'name', p.name,
        'match_points', p.match_points,
        'differential', p.differential,
        'dropped_out', p.dropped_out
      ) order by p.name)
      from public.participants p
      where p.tournament_id = v_t.id
    ), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.get_public_round_view(text) from public;
grant execute on function public.get_public_round_view(text) to anon, authenticated;
