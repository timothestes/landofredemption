# Pause the round timer — design

**Date:** 2026-12-05
**Status:** Revised after review; being implemented
**Branch:** `feat/round-timer-pause`

## 1. Problem

A tournament organizer asked for "the ability to pause the timer". Typical reasons at an event: a judge call that stops the room, a fire alarm, a lunch that runs long, or a pairing that had to be redone after the round began.

There is no pause anywhere today. The time left is the round's start time plus the round length, minus now ([`lib/tournament/roundTimer.ts`](../../../lib/tournament/roundTimer.ts) `getRemainingSeconds`). The only lever a host has is raising Round Length in Settings, which also changes every later round.

**Goal:** the host can pause the current round's clock and resume it. Every screen showing that clock (the host page, the projector board, the players' live page) freezes on the same number and then carries on from it.

**Non-goals (settled in review):**
- An "add time" control (§9).
- Pausing every event at once.
- Pausing by anyone but the host. Judges are read-only and get a separate page with no timer.
- Syncing anything else between host devices.

## 2. Data model: keep `started_at`, add up the pauses

Migration `137_round_timer_pause.sql` adds two columns to `public.rounds`:

| Column | Type | Meaning |
|---|---|---|
| `paused_at` | `timestamptz null` | Set while the clock is paused (database clock, to the millisecond). Null while it runs. |
| `paused_ms` | `bigint not null default 0` | Total length of the round's finished pauses. |

The round ends at `started_at + round_length + paused_ms`. While `paused_at` is set, every reader computes the time left **as of `paused_at`** rather than as of now, so the clock stands still.

### 2.1 Why not move `started_at` forward on resume

This was weighed against moving the start time forward on resume (`started_at += now() - paused_at`), and the reviewer upheld this choice.

- **Moving the start time doesn't save the readers any work.** While the clock is paused, every countdown has to read `paused_at` to freeze, so all four countdowns (§5) change whichever approach is used. Once they take a pause argument, adding `paused_ms` costs nothing more.
- **Two readers need `started_at` to be the true start:**
  - The "Started {time} · Ended {time}" line ([`TournamentRounds.tsx:1184-1190`](../../../components/ui/TournamentRounds.tsx)). A round that started at 10:00 and was paused for 20 minutes would read "Started 10:20".
  - The repair banner ([`RepairTournamentBanner.tsx:30-34`](../../../components/ui/RepairTournamentBanner.tsx)), which looks for `edited_at >= rounds.started_at`. Moving `started_at` forward would hide repairs made earlier in the round.
- **Moving it would also remount the host clock.** `CountdownTimer` and `RoundProgressBar` are keyed on `started_at`, so every resume would remount them.

The tracker export and the match edit log only ask whether a round has started, so neither cares.

### 2.2 Clocks

Pause and resume both run on the database clock, inside two SQL functions (§3). The length of each pause is therefore exact. While paused, every screen shows `started_at + round_length + paused_ms − paused_at`, which involves no screen's clock at all. A phone with a wrong clock and the host laptop therefore agree on the number.

`started_at` is still written from the host laptop's clock. If that clock is off by *s* seconds, the host page's figure moves by *s* when the pause starts and moves back on resume. That is accepted.

`paused_at` is stored truncated to milliseconds. The clients only use milliseconds, and older Safari is not guaranteed to parse six fractional digits.

## 3. Migration 137

All of it is additive.

**Columns.**
```sql
alter table public.rounds
  add column paused_at timestamptz,
  add column paused_ms bigint not null default 0;
```

**A round that is (re)started never inherits a pause.** Start Round is an upsert ([`TournamentRounds.tsx:402`](../../../components/ui/TournamentRounds.tsx)). A stale second tab that still shows Start Round can therefore restart a round that is running, and possibly paused. That restart bug already exists today; this migration only makes sure it can't carry a pause over. A `before update of started_at` trigger resets both columns whenever `started_at` actually changes:

```sql
if new.started_at is distinct from old.started_at then
  new.paused_at := null;
  new.paused_ms := 0;
end if;
```

New rows take the column defaults, so `ensureRoundRow` and the insert path of Start Round need nothing. EXECUTE on the trigger function is revoked from `public`, `anon` and `authenticated`. That doesn't affect the trigger, because PostgreSQL checks that privilege only when the trigger is created.

**Two functions: `pause_round(p_tournament_id uuid)` and `resume_round(p_tournament_id uuid)`.**
- Both `returns public.rounds`, `security invoker`, `set search_path = public`.
- Both run on the tournament's `current_round`, so a stale tab cannot pause a round that has already ended.
- Grants: `revoke all … from public`, `revoke execute … from anon`, `grant execute … to authenticated`.

Shared preamble:
```sql
select host_id, current_round, round_length, has_ended into v_t
  from tournaments where id = p_tournament_id;
if not found then raise exception '<fn>: tournament % not found', p_tournament_id; end if;
if auth.uid() is null or v_t.host_id is distinct from auth.uid() then
  raise exception '<fn>: not the tournament host';
end if;
select * into v_round from rounds
 where tournament_id = p_tournament_id and round_number = v_t.current_round
 for update;
if not found or v_round.started_at is null then
  raise exception '<fn>: round % has not started', v_t.current_round;
end if;
if coalesce(v_round.is_completed, false) or coalesce(v_t.has_ended, false) then
  raise exception '<fn>: round % is over', v_t.current_round;
end if;
```

`pause_round`:
```sql
if v_round.paused_at is not null then return v_round; end if;   -- already paused: keep the first pause time
v_end := v_round.started_at + make_interval(mins => v_t.round_length)
         + v_round.paused_ms * interval '1 millisecond';
if v_end is not null and now() > v_end - interval '1 second' then
  raise exception 'pause_round: time is already up';            -- under 1 s left would freeze at 00:00
end if;
update rounds set paused_at = date_trunc('milliseconds', now())
 where id = v_round.id returning * into v_round;
return v_round;
```

`resume_round`:
```sql
if v_round.paused_at is null then return v_round; end if;       -- not paused: nothing to do
update rounds
   set paused_ms = paused_ms
         + greatest(0, round(extract(epoch from (now() - paused_at)) * 1000))::bigint,
       paused_at = null
 where id = v_round.id returning * into v_round;
return v_round;
```

**`get_public_round_view` is redefined** from [`109`](../../../supabase/migrations/109_public_round_view.sql). That is the only definition, and prod's matches it as of 2026-12-05. The body is copied unchanged except that each `rounds` object gains `'paused_at', r.paused_at, 'paused_ms', r.paused_ms`.

## 4. Operations and edge cases

| Case | Result |
|---|---|
| Pause a running round with at least 1 s left | `paused_at = now()`. Every screen freezes on a value of at least 00:01. |
| Pause with under 1 s left, or after time is up | Refused. The button is already hidden at 00:00. The 1 s rule is what keeps a pause from freezing at 00:00. |
| Pause while already paused (double click, second device) | No-op. Returns the row with the **original** `paused_at`. |
| Resume while paused | `paused_ms` grows by this pause and `paused_at` clears. The clock carries on from the frozen number. |
| Resume while not paused | No-op. |
| Pause or resume before the round starts | Refused. No button is shown then. |
| Pause or resume on a completed round or an ended event | Refused. |
| Round Length lowered in Settings while paused | The frozen number moves on every screen and may reach 00:00. **Resume is shown whenever `paused_at` is set**, so the host is never stuck. The alert plays once on resume (§7). |
| End Round or End Tournament while paused | Allowed. **The End Round writes do not touch the pause columns**, so a completed round may keep a stale `paused_at`. That is harmless, because every reader checks "completed" before "paused": `derivePanelState` checks `is_completed` first, and `roundPhase` checks it before `running`. The host timer renders only while the round is started, not completed and the event has not ended. After End Round, TournamentRounds sets `latestRound.started_at` to null, and the page's own `handleEndRound` runs only inside End Tournament, which sets `has_ended`. Both functions refuse completed rounds, and nothing un-completes a round. |
| Start Round on a fresh round | The row was made by `ensureRoundRow` with the defaults, and pausing needs a started round. So nothing is inherited. |
| Start Round from a stale tab on a running, paused round | The trigger (§3) resets the pause along with the restart. |
| Re-pair, score entry or a past-result repair while paused | Unaffected and allowed. |

On any error from either function, the page shows a toast (§7) and refetches the tournament, which also re-reads the round.

## 5. Readers

All the maths stays in pure functions in `roundTimer.ts`.

| Reader | Today | While paused | Change |
|---|---|---|---|
| [`lib/tournament/roundTimer.ts`](../../../lib/tournament/roundTimer.ts) | The maths | — | See the list below this table. |
| [`components/ui/useRoundCountdown.ts`](../../../components/ui/useRoundCountdown.ts) | Ticks the maths | Frozen | New signature `(startTime, minutes, pause: RoundPause, clockOffsetMs = 0)`. **`pause` is required**, so `tsc` catches a reader that forgets to pass it. It doesn't tick while paused. |
| [`components/ui/CountdownTimer.tsx`](../../../components/ui/CountdownTimer.tsx) | Host header time and the alert | Frozen and muted, with "Paused" and Resume | Props `pausedAt`, `pausedMs`, `onTogglePause?`. The alert effect goes through `endAlertStep`. The button comes from `pauseControlFor`. |
| [`components/ui/RoundProgressBar.tsx`](../../../components/ui/RoundProgressBar.tsx) | Its own copy of the maths | Frozen, neutral fill | Uses `useRoundCountdown`. Props `pausedAt`, `pausedMs`. Fill is `bg-foreground/40` while paused. |
| [`app/tracker/tournaments/[id]/page.tsx`](../../../app/tracker/tournaments/[id]/page.tsx) | `latestRound` select (l.711); renders the timer and bar | — | The select becomes `"*"` (§10). Pass the pause to both components. Call `useRoundPause` (§8). **No change to End Round.** |
| [`components/ui/TournamentRounds.tsx`](../../../components/ui/TournamentRounds.tsx) | Start and End Round writes; "Started · Ended" | Unchanged | **None.** |
| [`app/board/boardData.ts`](../../../app/board/boardData.ts) | `select("started_at, is_completed")` | — | `select("*")` (§10). |
| [`app/board/BoardPanel.tsx`](../../../app/board/BoardPanel.tsx) | Large timer | Frozen and muted, with "Paused" beneath | Pass the pause to the hook. Add a `state === "paused"` branch. |
| `get_public_round_view` (SQL) | Public JSON | — | Two keys added (§3). |
| [`lib/tournament/liveRound.ts`](../../../lib/tournament/liveRound.ts) | `PublicRound`, `roundPhase`, status copy (in the client) | — | `PublicRound` gains optional `paused_at` and `paused_ms`. The `running` phase carries `pausedAt` (`?? null`) and `pausedMs` (`?? 0`). New pure `liveStatusText(phase, isExpired)` checks **paused before expired**. `remainingSecondsWithOffset` is unchanged; the live page doesn't call it. |
| [`app/t/[code]/LiveRoundClient.tsx`](../../../app/t/[code]/LiveRoundClient.tsx) | Countdown, status line (l.258-267), "0:00" swap (l.315) | Frozen and muted; status says paused | Pass the phase's pause. Use `liveStatusText`. The "0:00" swap only applies when **not** paused. |
| [`components/ui/StandingsTable.tsx`](../../../components/ui/StandingsTable.tsx) l.269-285 | `started_at != null` (bye gate) | Unchanged | None. |
| [`utils/tournament/stateAdapter.ts`](../../../utils/tournament/stateAdapter.ts) l.119-126 | Same check | Unchanged | None. |
| [`lib/tournament/trackerExport.ts`](../../../lib/tournament/trackerExport.ts) | `startedRounds` | Unchanged | None. |
| [`utils/tournament/pairingUtilsV2.ts`](../../../utils/tournament/pairingUtilsV2.ts) l.72-82 | Inserts `started_at: null` | — | None (defaults). |
| [`components/ui/TournamentSettings.tsx`](../../../components/ui/TournamentSettings.tsx) l.136-142 | Round 1 started? | Unchanged | None. |
| [`components/ui/RepairTournamentBanner.tsx`](../../../components/ui/RepairTournamentBanner.tsx) | `edited_at >= started_at` | Unchanged | None. This is why `started_at` stays the true start. |
| [`lib/tournament/types.ts`](../../../lib/tournament/types.ts) l.74 | Doc comment | — | None. |
| SQL `recompute_participant_totals`, `repair_match_score` (latest in [`110_match_forfeits.sql`](../../../supabase/migrations/110_match_forfeits.sql), l.102 and l.248) | `started_at IS NOT NULL` | Unchanged | None. |
| SQL `regenerate_current_round_pairings` (036) | `is_completed` only | Unchanged | None. |
| [`app/brackets/types.ts`](../../../app/brackets/types.ts) | Deck brackets' own `started_at` | — | Unrelated table. |

New in `roundTimer.ts`:
- `getRemainingSeconds(start, minutes, nowMs, pause?: RoundPause)`, where `RoundPause = { pausedAt: string | null | undefined; pausedMs: number | null | undefined }`. The end time gains `pausedMs ?? 0`; the reference time is `pausedAt` when set.
- `CurrentRound` gains optional `paused_at` and `paused_ms`. `PanelState` gains `"paused"`, which comes after the `is_completed` check.
- `pauseControlFor(pausedAt, remainingSeconds)` decides which button the host sees.
- `endAlertStep(prev, next, { paused, enabled, alreadyPlayed })` decides whether the alert plays.
- `mergePauseFields(prev, row)` merges a round's pause into the host page's state.
- `pauseFailureMessage(action, errorCode)` picks the error copy.

## 6. UI

The paused state looks the same on every screen: **the frozen number turns `text-muted-foreground`, with no pulse and no amber or red, and the word "Paused" appears.** There are no new colours and no animation.

### 6.1 Host page (sticky header, row 1)

`CountdownTimer` renders as one `inline-flex items-center gap-2` group, which wraps as a unit on a phone:

```
 Round 2 of 5   23:41  PAUSED  [▶ Resume]
```

- **Time.** While running, unchanged. While paused: `text-xl sm:text-2xl font-semibold text-muted-foreground`, with the `aria-label` "Round timer paused: 23:41 remaining".
- **Label.** "Paused", in the small-caps label style (`text-[11px] font-medium uppercase tracking-[0.1em] text-muted-foreground`), shown only while paused.
- **Button**, from `pauseControlFor`:
  - **Resume** whenever `paused_at` is set, even at 00:00.
  - **Pause** only with at least 1 s left (`remainingSeconds >= 1`), matching the SQL refusal.
  - Otherwise no button.
  - It is a `Button variant="outline" size="sm"` with `min-h-11 sm:min-h-0 gap-1.5` and the lucide `Pause` or `Play` icon. Disabled while its request is in flight.
  - No confirmation and no success toast.
  - Hosts only: non-hosts get no `onTogglePause`.
- **Progress bar.** Frozen, neutral fill.

### 6.2 Projector board

```
        23:41          ← same size, text-muted-foreground instead of text-foreground
        Paused         ← text-2xl sm:text-3xl text-muted-foreground
```

### 6.3 Players' live page

- The status line reads "Timer paused — waiting for the host to resume."
- The countdown shows the frozen time in `text-muted-foreground`, even at 00:00. The phone-clock offset has no effect while paused.

## 7. Copy and sound

| Where | Text |
|---|---|
| Host button | Pause / Resume |
| Host button `aria-label` | Pause the round timer / Resume the round timer |
| Host label | Paused |
| Host timer `aria-label` | Round timer paused: {time} remaining |
| Pause refused (SQL raise, code `P0001`) | The timer wasn't paused: the round is over or its time is up. |
| Resume refused (`P0001`) | The timer wasn't resumed: the round is already over. |
| Any other error | The timer could not be paused. Check your connection and try again. / The timer could not be resumed. Check your connection and try again. |
| Board | Paused |
| Live page status | Timer paused — waiting for the host to resume. |

**Sound.** The alert decision moves into `endAlertStep(prev, next, { paused, enabled, alreadyPlayed })`:
- **While paused it returns `{ play: false, prev }` and does not advance `prev`.** So when a resume lands at 00:00 (Round Length was lowered during the pause), the step from the last running value down to 0 still plays the alert, once.
- While running it is the rule from today: play on a step from above 0 to exactly 0, if enabled and not already played.
- When the timer mounts, the remembered value starts at `alertStartPrev(remaining, paused)`. While running that is the value on screen, so a page opened after time is up stays quiet, as today. While paused it is at least 1, so a page opened on a clock frozen at 00:00 still alerts once on resume.

The guard that plays the alert once per round still resets only when `startTime` changes, and a resume doesn't change it. A pause can never freeze at 00:00 through the functions, because of the 1 s rule. The only route to 00:00 is the Round Length change, which the item above covers.

## 8. How the other screens hear about it

| Screen | Mechanism | Delay |
|---|---|---|
| Host page, the device that pressed the button | The function's returned row | Immediate |
| Projector board | Its existing realtime subscription to `rounds` and `tournaments`, which refetches on any change | About 1 s |
| Players' live page | Its existing poll of `get_public_round_view` every 10 s while visible, plus a refetch on focus | Up to 10 s |
| The host's other devices | `useRoundPause` (below) | About 1 s |

**The live page keeps its 10 s poll** (judgment call). A phone counts on for up to 10 s and then snaps to the exact frozen number. Polling faster would multiply RPC calls from every phone for the whole event.

**`components/ui/useRoundPause.ts`** handles the host page's toggle and the sync with other devices in one hook, so that one sequence counter covers the hook's own re-reads and its toggle:

```ts
const toggleRoundPause = useRoundPause({
  tournamentId, round: latestRound, setRound: setLatestRound,
  refetch: fetchTournamentDetails, onError: (m) => showToast(m, "error"),
});
```

- **Sequence guard.** Each re-read and each toggle takes `++seqRef.current`, and only a result whose number is still the latest may write. This follows the pattern at `page.tsx:84` and `TournamentRounds.tsx:200`. A slow, older re-read therefore can't undo a newer pause or resume. The page's own read of the round (`page.tsx:712-724`, run on every tournament refetch) is **not** under this counter. If such a read lands late with an older pause state, it is corrected by the realtime re-read that follows every committed pause or resume.
- **A fresh channel topic per subscription** (`round-pause:{id}:{n}`). realtime-js returns the existing channel for a topic it still holds, and `removeChannel` only lets go once the server confirms. Subscribing that old channel again does nothing, so after a fast remount a reused topic would silently stop the sync.
- **Sync.** While a round is running (started and not completed), the hook subscribes to `UPDATE` on `rounds` filtered by `tournament_id`, with the board's `getSession` → `realtime.setAuth` sequence first. On every event, and **on every `SUBSCRIBED`** (which includes reconnects), it re-reads the round with `select("*")` through PostgREST rather than trusting the payload's timestamp format. It then merges only `paused_at` and `paused_ms`, and only into the same `round_number` (`mergePauseFields`).
- **Toggle.** The toggle calls `resume_round` when `paused_at` is set and `pause_round` otherwise.
  - On error: `onError(pauseFailureMessage(action, error.code))`, then `refetch()`.
  - If the returned `round_number` differs from the page's round (a stale tab acted on the event's real current round): `refetch()` with no merge.
  - Otherwise the row is merged under the sequence guard.
- **Callbacks are held in a ref**, so the channel is not recreated on every render.

## 9. Out of scope

- **Add time.** Pause covers what was asked. A judge's time extension for one table is per match, which a single round clock can't represent. Raising Round Length in Settings already gives a rough round-wide extension. If an add-time control is ever wanted, `paused_ms` is where it would go.
- Pausing every event at once. Pausing by judges.
- Showing the total paused time on the round's "Started · Ended" line.
- Writing `started_at` from the database clock.

## 10. Rollout

**The code no longer depends on the order of the two steps.** It never writes the new columns. It reads them through `select("*")` (host page, board and hook; a `rounds` row is eight short columns) and through `?? null` / `?? 0`, so a missing column or a missing RPC key reads as "never paused". Even so, the intended order is migration first.

| Order | What happens |
|---|---|
| **137 applied, then the code merged** (intended) | In between, the old code is unaffected. It doesn't read the new columns, the RPC only gains keys, and the trigger fires only when `started_at` actually changes, where it resets values that are already null/0. Nothing can be paused, because no UI calls the functions yet. |
| **Code merged before 137** | Starting, ending and showing rounds keep working, because nothing writes or names the new columns. The only failure is that Pause shows the connection-error toast, since the function doesn't exist yet. |
| **Code rolled back after rounds have been paused** (137 stays) | The old code ignores both columns. A paused round looks as if it is running, and the round in progress **runs short by its `paused_ms`** on every screen, with the alert firing early by the same amount. Completed rounds are unaffected. Before rolling back, find affected rounds with `select tournament_id, round_number, paused_at, paused_ms from rounds where not coalesce(is_completed, false) and (paused_at is not null or paused_ms > 0)`. Tell those hosts to raise Round Length by `ceil(paused_ms / 60000)` minutes for the rest of that round, and to set it back afterwards. |
| **137 rolled back** | Only after a code rollback. Drop the trigger, its function and both RPCs; restore `get_public_round_view` from 109; drop the columns. If the new code were still live, it would read "never paused" and Pause would show the error toast. |

**Pre-merge gate** (also goes in the PR description). This must return 2 rows:

```sql
select column_name from information_schema.columns
 where table_schema = 'public' and table_name = 'rounds'
   and column_name in ('paused_at', 'paused_ms');
```

## 11. Test plan

**No test touches a database.** The only database is prod.

**Unit tests** (vitest, node only, run before writing the code). [`lib/tournament/__tests__/roundTimer.test.ts`](../../../lib/tournament/__tests__/roundTimer.test.ts):

1. Paused: the same value at `pausedAt + 1 min` and `pausedAt + 1 h`.
2. With `pausedMs = 5 min`, 10 minutes into a 45-minute round shows 40:00.
3. Continuity: the frozen value equals the value at the moment of resume.
4. A paused round never reaches 0 as now moves on.
5. After resume, the clock reaches 0 exactly at `start + length + pausedMs`.
6. A null start ignores the pause.
7. `pausedMs` null or undefined reads as 0.
8. `derivePanelState`:
   - started + `paused_at` gives `"paused"`;
   - completed with a stale `paused_at` gives `"between-rounds"`.
9. `pauseControlFor`:
   - Resume when paused, including at 0 s left;
   - Pause at 1 s left;
   - nothing at 0 s left while running;
   - `pausedAt` 0.5 s before the end freezes at 0 and still shows Resume.
10. `endAlertStep`:
    - plays on a step from 1 to 0 while running;
    - doesn't play when disabled or already played;
    - while paused it neither plays nor advances `prev`, even when the frozen value is 0;
    - a resume at 0 after a paused 0 plays once, and the next step doesn't play again;
    - mounting at 0 while running doesn't play;
    - `alertStartPrev`: a page loaded while paused at 0 alerts once on resume.
11. `mergePauseFields`:
    - merges on the same round;
    - leaves state unchanged on a different round or a null state;
    - keeps other fields.
12. `pauseFailureMessage`: the refusal copy for `P0001`, the connection copy otherwise, for both actions.

[`lib/tournament/__tests__/liveRound.test.ts`](../../../lib/tournament/__tests__/liveRound.test.ts):

13. The existing `roundPhase` running `toEqual` test gains `pausedAt: null, pausedMs: 0`. A new test checks that the phase carries `paused_at` and `paused_ms` from the RPC row.
14. Frozen with a wrong phone clock: `getRemainingSeconds(start, 45, localNow + offset, pause)`, which is exactly what `useRoundCountdown` computes on the live page, is the same for a phone 5 minutes slow and one 5 minutes fast.
15. `liveStatusText`:
    - paused beats expired;
    - expired while running gives "Time is up";
    - the waiting, complete and ended copy is unchanged.

**SQL check, after 137 is applied** (not run as part of this work). Paste it into the SQL editor. It runs inside one transaction that is rolled back, so nothing persists. `now()` is fixed inside a transaction, so elapsed time is simulated by backdating. Any `FAIL` aborts the script; success ends with the notice `pause checks passed`.

```sql
begin;

-- Fixture, as the table owner. Any existing user stands in as host; all of it is rolled back.
select set_config('pause_check.host', (select id::text from auth.users order by created_at limit 1), true);
select set_config('pause_check.t', '00000000-0000-4000-8000-000000000137', true);
select set_config('pause_check.code', upper(substr(md5(random()::text), 1, 6)), true);

insert into public.tournaments (id, name, host_id, code, has_started, current_round, n_rounds, round_length)
values (current_setting('pause_check.t')::uuid, 'Pause check', current_setting('pause_check.host')::uuid,
        current_setting('pause_check.code'), true, 1, 3, 45);
insert into public.rounds (tournament_id, round_number, started_at)
values (current_setting('pause_check.t')::uuid, 1, now() - interval '10 minutes');

set local role authenticated;

-- 1. A signed-in non-host is refused.
select set_config('request.jwt.claims',
  json_build_object('sub', gen_random_uuid(), 'role', 'authenticated')::text, true);
do $$ begin
  perform public.pause_round(current_setting('pause_check.t')::uuid);
  raise exception 'FAIL 1: a non-host paused';
exception when others then
  if sqlerrm like 'FAIL%' then raise; end if;
end $$;

-- 2-12 as the host.
select set_config('request.jwt.claims',
  json_build_object('sub', current_setting('pause_check.host'), 'role', 'authenticated')::text, true);
do $$
declare
  t uuid := current_setting('pause_check.t')::uuid;
  r public.rounds;
  first_pause timestamptz;
begin
  -- 2. Pause sets paused_at.
  r := public.pause_round(t);
  if r.paused_at is null then raise exception 'FAIL 2: pause did not set paused_at'; end if;

  -- 3. A second pause keeps the first pause time (backdated, since now() is fixed).
  update public.rounds set paused_at = paused_at - interval '5 minutes' where id = r.id;
  select paused_at into first_pause from public.rounds where id = r.id;
  r := public.pause_round(t);
  if r.paused_at <> first_pause then raise exception 'FAIL 3: a second pause moved paused_at'; end if;

  -- 4. Resume adds the five minutes and clears paused_at.
  r := public.resume_round(t);
  if r.paused_at is not null or r.paused_ms not between 300000 and 300001 then
    raise exception 'FAIL 4: resume gave paused_at %, paused_ms %', r.paused_at, r.paused_ms;
  end if;

  -- 5. Resume while running changes nothing.
  r := public.resume_round(t);
  if r.paused_ms not between 300000 and 300001 then raise exception 'FAIL 5: resume while running'; end if;

  -- 6. A restart (Start Round's upsert from a stale tab) drops the pause.
  update public.rounds set paused_at = now() where id = r.id;
  update public.rounds set started_at = now() - interval '9 minutes' where id = r.id;
  select * into r from public.rounds where id = r.id;
  if r.paused_at is not null or r.paused_ms <> 0 then raise exception 'FAIL 6: a restart kept the pause'; end if;

  -- 7. Under a second left is refused.
  update public.rounds set started_at = now() - interval '45 minutes' + interval '500 milliseconds' where id = r.id;
  begin
    perform public.pause_round(t);
    raise exception 'FAIL 7: paused with half a second left';
  exception when others then
    if sqlerrm like 'FAIL%' then raise; end if;
  end;

  -- 8. Two seconds left is allowed, and the frozen clock reads at least one second.
  update public.rounds set started_at = now() - interval '45 minutes' + interval '2 seconds' where id = r.id;
  r := public.pause_round(t);
  if r.paused_at is null
     or extract(epoch from (r.started_at + interval '45 minutes'
                            + r.paused_ms * interval '1 millisecond' - r.paused_at)) < 1 then
    raise exception 'FAIL 8: pause with two seconds left';
  end if;
  r := public.resume_round(t);

  -- 9. After time is up is refused.
  update public.rounds set started_at = now() - interval '2 hours' where id = r.id;
  begin
    perform public.pause_round(t);
    raise exception 'FAIL 9: paused after time was up';
  exception when others then
    if sqlerrm like 'FAIL%' then raise; end if;
  end;

  -- 10. A completed round is refused, for pause and for resume.
  update public.rounds set started_at = now() - interval '10 minutes', is_completed = true where id = r.id;
  begin
    perform public.pause_round(t);
    raise exception 'FAIL 10: paused a completed round';
  exception when others then
    if sqlerrm like 'FAIL%' then raise; end if;
  end;
  begin
    perform public.resume_round(t);
    raise exception 'FAIL 10: resumed a completed round';
  exception when others then
    if sqlerrm like 'FAIL%' then raise; end if;
  end;

  -- 11. A round that has not started is refused.
  update public.rounds set started_at = null, is_completed = false where id = r.id;
  begin
    perform public.pause_round(t);
    raise exception 'FAIL 11: paused a round that had not started';
  exception when others then
    if sqlerrm like 'FAIL%' then raise; end if;
  end;

  -- 12. The public view carries both keys.
  if not ((public.get_public_round_view(current_setting('pause_check.code')) -> 'rounds' -> 0)
          ?& array['paused_at', 'paused_ms']) then
    raise exception 'FAIL 12: the public view lacks the pause keys';
  end if;

  raise notice 'pause checks passed';
end $$;

rollback;
```

**Browser checks, owed once 137 is applied** (with the `verify` skill):
1. **Host laptop.** Start a round, pause it, wait a minute, resume. The clock carries on from the frozen number. Reload while paused: still frozen at the same number. End Round while paused: the next round starts with a clean clock.
2. **Board** in a second window. It freezes within about 1 s, shows "Paused", and resumes.
3. **Live page on a phone.** Within 10 s it shows the paused status and the frozen number. With the phone's clock set wrong, the frozen number still matches the host's.
4. **Sound on.**
   - Pause at 0:10, wait, resume: no alert while paused, exactly one at 0.
   - Pause, lower Round Length below the elapsed time, resume: Resume stays visible at 00:00, and the alert plays once on resume.
5. **Second host device.** Pause from a phone signed in as the host. The laptop freezes within a couple of seconds and does not alert at the old end time.
6. **Phone width (375px).** The header group wraps as one piece. Pause is hidden at 00:00 while running.
