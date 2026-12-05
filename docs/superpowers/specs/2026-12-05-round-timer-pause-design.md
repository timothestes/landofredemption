# Pause the round timer — design

**Date:** 2026-12-05
**Status:** Draft, awaiting review
**Branch:** `feat/round-timer-pause`

## 1. Problem

A tournament organizer asked for "the ability to pause the timer". Some reasons this happens at an event: a judge call that stops the room, a fire alarm, a lunch that runs long, or a pairing that had to be redone after the round began.

There is no pause anywhere today. The time left is computed as the round's start time plus the round length, minus now ([`lib/tournament/roundTimer.ts`](../../../lib/tournament/roundTimer.ts) `getRemainingSeconds`). The only thing a host can do is raise Round Length in Settings, and that changes every later round too.

**Goal:** the host can pause the current round's clock and resume it. Every screen showing that clock (the host page, the projector board, the players' live page) freezes on the same number and then carries on from it.

**Non-goals:** an "add time" control (§9), pausing several events at once (§9), and syncing anything else between host devices.

## 2. Data model: keep `started_at`, add up the pauses

Migration `137_round_timer_pause.sql` adds two columns to `public.rounds`:

| Column | Type | Meaning |
|---|---|---|
| `paused_at` | `timestamptz null` | Set while the clock is paused (database clock, to the millisecond). Null while it runs. |
| `paused_ms` | `bigint not null default 0` | The total length of the round's finished pauses. |

The round ends at `started_at + round_length + paused_ms`. While `paused_at` is set, every reader works out the time left **as of `paused_at`** rather than as of now, so the clock stands still.

### 2.1 Why not move `started_at` forward on resume

I was asked to consider moving the start time forward on resume (`started_at += now() - paused_at`) and to say which approach is better. I chose adding up the pauses instead, for these reasons:

- **The main advantage of moving the start time is weaker than it looks.** The claim is that readers can stay unchanged. That is only true *after* a resume. While the clock is paused, every countdown reader has to read `paused_at` to freeze, so all four countdowns (§5) change in either design. Once they take a pause argument, also adding `paused_ms` costs nothing more.
- **Two readers need `started_at` to be the real start time:**
  - The round line in [`TournamentRounds.tsx:1184-1190`](../../../components/ui/TournamentRounds.tsx) shows "Started {time} · Ended {time}". If the start time moved, a round that began at 10:00 and was paused for 20 minutes would say "Started 10:20".
  - [`RepairTournamentBanner.tsx:30-34`](../../../components/ui/RepairTournamentBanner.tsx) looks for repairs with `edited_at >= rounds.started_at`. Moving `started_at` forward would hide repairs made earlier in the round. For example: a result is repaired at 10:05, the round is paused from 10:10 to 10:30, and after a reload the banner no longer shows that repair.
- **Moving the start time would also cause churn on the host page.** `CountdownTimer` and `RoundProgressBar` are keyed on `started_at` ([`[id]/page.tsx:938, 996`](../../../app/tracker/tournaments/[id]/page.tsx)), so every resume would remount them.

Nothing else depends on the true start time. The tracker export ([`trackerExport.ts`](../../../lib/tournament/trackerExport.ts)) and the match edit log only ask whether a round has started, or read `edited_at` on its own.

**Cost of this choice:** a second column. Also, a countdown reader we forgot to update would run short after a resume. §5 lists every reader, and all of them go through one pure function.

### 2.2 Clocks

Pause and resume both use the database clock, through two SQL functions (§3), not the host laptop's clock. As a result:

- The length of each pause is exact, whatever the host's clock says.
- While paused, every screen shows `started_at + round_length + paused_ms − paused_at`. No screen's clock is involved, so a phone with a wrong clock and the host laptop show the same number.

`started_at` is still written from the host laptop's clock ([`TournamentRounds.tsx:398-406`](../../../components/ui/TournamentRounds.tsx)). If that laptop's clock is off by *s* seconds, the host page's figure moves by *s* when the pause starts, and moves back on resume. On a synced laptop that is under a second. I accept this and am not changing how `started_at` is written.

`paused_at` is stored truncated to milliseconds (`date_trunc('milliseconds', now())`). The clients only use milliseconds, and older Safari is not guaranteed to parse ISO strings with six fractional digits.

## 3. Migration 137

```sql
alter table public.rounds
  add column paused_at timestamptz,
  add column paused_ms bigint not null default 0;
```

Two functions, `pause_round(p_tournament_id uuid)` and `resume_round(p_tournament_id uuid)`. Both are `returns public.rounds`, `language plpgsql`, `security invoker`, `set search_path = public`, following the pattern of [`036`](../../../supabase/migrations/036_regenerate_pairings_require_rounds_row.sql):

```sql
-- shared preamble (both functions)
select host_id, current_round, round_length, has_ended into v_t
  from tournaments where id = p_tournament_id;
if not found then raise exception '<fn>: tournament % not found', p_tournament_id; end if;
if auth.uid() is null or auth.uid() <> v_t.host_id then
  raise exception '<fn>: not the tournament host';
end if;
select * into v_round from rounds
 where tournament_id = p_tournament_id and round_number = v_t.current_round
 for update;
if not found or v_round.started_at is null then
  raise exception '<fn>: round % has not started', v_t.current_round;
end if;
if coalesce(v_round.is_completed, false) or v_t.has_ended then
  raise exception '<fn>: round % is over', v_t.current_round;
end if;

-- pause_round
if v_round.paused_at is not null then return v_round; end if;   -- already paused: keep the first pause time
v_end := v_round.started_at + make_interval(mins => v_t.round_length)
         + v_round.paused_ms * interval '1 millisecond';
if v_end is not null and now() >= v_end then
  raise exception 'pause_round: time is already up';
end if;
update rounds set paused_at = date_trunc('milliseconds', now())
 where id = v_round.id returning * into v_round;
return v_round;

-- resume_round
if v_round.paused_at is null then return v_round; end if;       -- not paused: nothing to do
update rounds
   set paused_ms = paused_ms
         + greatest(0, round(extract(epoch from (now() - paused_at)) * 1000))::bigint,
       paused_at = null
 where id = v_round.id returning * into v_round;
return v_round;
```

Grants for each function: `revoke all ... from public; revoke execute ... from anon; grant execute ... to authenticated;`.

**Host only.** The host check rejects anyone else, and `security invoker` keeps the existing host-only RLS policy on `rounds` in force underneath it.

**The functions take the tournament, not a round number.** They always act on `current_round`. A stale tab therefore cannot pause a round that has already ended; it gets an error instead.

The same migration redefines `get_public_round_view`, starting from [`109`](../../../supabase/migrations/109_public_round_view.sql). It is the only definition; prod's `pg_get_functiondef` is identical to 109 as of 2026-12-05. The body is copied unchanged except that each `rounds` object gains two keys after `'is_completed', r.is_completed`:

```sql
'paused_at', r.paused_at,
'paused_ms', r.paused_ms
```

No other changes. The pause state is not personal data.

## 4. Operations and edge cases

| Case | Result |
|---|---|
| Pause a running round | `paused_at = now()`. Every screen freezes. |
| Pause while already paused (double click, or a second device) | No-op. Returns the row with the **original** `paused_at`, so no time is lost. |
| Resume while paused | `paused_ms` grows by the length of this pause and `paused_at` is cleared. The clock continues from the frozen number. |
| Resume while not paused | No-op; returns the row. |
| Pause before the round starts | Refused with "has not started". The button isn't rendered then, because the timer isn't. |
| Pause after time is up | Refused with "time is already up". The button is hidden once the countdown reaches 0. **Judgment call:** pausing at 0:00 would freeze nothing and would only add a "Paused" label next to TIME. |
| Pause or resume on a completed round, or an ended event | Refused with "is over". |
| End Round while paused | Allowed. The End Round update also writes `paused_at: null` (§5). The time from that last pause is not added to `paused_ms`; nothing reads `paused_ms` once a round is complete. |
| End Tournament while paused | Goes through `handleEndRound` in `[id]/page.tsx`, so the same clearing applies. |
| Start Round | The upsert also writes `paused_at: null, paused_ms: 0`. Start Round already overwrites `started_at`, and the pause columns belong to the same clock. |
| Re-pair, score entry, or a past-result repair while paused | Unaffected and allowed. `regenerate_current_round_pairings` reads only `is_completed`, and redoing a pairing is one of the reasons to pause. |
| Round Length changed in Settings while paused | The frozen number moves by the change, on every screen. The board also refetches when `tournaments` changes. |

The client treats any error from either function the same way: it shows a toast (§7) and leaves the screen as it was. The refusals above only happen when the UI is stale.

## 5. Readers

The pure maths stays in `roundTimer.ts`. The table below covers every file from the brief's grep, plus `RoundProgressBar.tsx`, which does its own countdown maths and was not in the list.

| Reader | What it uses today | While paused | Change |
|---|---|---|---|
| [`lib/tournament/roundTimer.ts`](../../../lib/tournament/roundTimer.ts) | The maths | — | `getRemainingSeconds(start, minutes, nowMs, pause?: RoundPause)`, where `RoundPause = { pausedAt?: string \| null; pausedMs?: number \| null }`. The end time gains `pausedMs ?? 0`, and the reference time becomes `pausedAt` when it is set. `CurrentRound` gains optional `paused_at` and `paused_ms`. `PanelState` gains `"paused"`, which `derivePanelState` returns when the round has started, is not completed and `paused_at` is set. |
| [`components/ui/useRoundCountdown.ts`](../../../components/ui/useRoundCountdown.ts) | Ticks `getRemainingSeconds` | Frozen value | A 4th parameter `pause: RoundPause = {}`. The effect depends on `pause.pausedAt` and `pause.pausedMs` (primitives, not the object). No interval runs while paused. |
| [`components/ui/CountdownTimer.tsx`](../../../components/ui/CountdownTimer.tsx) | The host header's time and the end-of-round sound | Frozen time, muted, with a "Paused" label and a Resume button | New props `pausedAt`, `pausedMs`, `onTogglePause?`. It renders the button (§6). The sound code is unchanged (§7). |
| [`components/ui/RoundProgressBar.tsx`](../../../components/ui/RoundProgressBar.tsx) | Its own copy of the maths | The bar freezes, with a neutral fill | Uses `useRoundCountdown` and `getUrgency` instead of its own maths. New props `pausedAt` and `pausedMs`. When paused, the fill is `bg-foreground/40` whatever the urgency. |
| [`app/tracker/tournaments/[id]/page.tsx`](../../../app/tracker/tournaments/[id]/page.tsx) | `latestRound` select (l.711); renders the timer and bar; End Round write (l.526-533) and local merge (l.581) | — | Add `paused_at, paused_ms` to the select. Pass them to both components. Add `togglePause` (§6). Add `paused_at: null` to the End Round update and to the l.581 merge. Call `useRoundPauseSync` (§8). All changes sit in the header and End Round blocks. |
| [`components/ui/TournamentRounds.tsx`](../../../components/ui/TournamentRounds.tsx) | Start Round upsert (l.402), End Round update (l.597), "Started · Ended" line | The line still shows the true start | Start upsert adds `paused_at: null, paused_ms: 0`. End update adds `paused_at: null`. Nothing else. |
| [`app/board/boardData.ts`](../../../app/board/boardData.ts) | `select("started_at, is_completed")` | — | Add `paused_at, paused_ms`. |
| [`app/board/BoardPanel.tsx`](../../../app/board/BoardPanel.tsx) | Large timer | Frozen digits, muted, with "Paused" beneath | Pass the pause to the hook and add a `state === "paused"` branch (§6). `expired` stays `state === "running" && isExpired`. |
| `get_public_round_view` (SQL) | Public JSON | — | Two keys added (§3). |
| [`lib/tournament/liveRound.ts`](../../../lib/tournament/liveRound.ts) | `PublicRound`, `roundPhase`, `remainingSecondsWithOffset` | — | `PublicRound` gains optional `paused_at` and `paused_ms`. The `running` phase carries `pausedAt: string \| null` and `pausedMs: number`, read as `?? null` / `?? 0` so the old shape still works. `remainingSecondsWithOffset` gains an optional `pause` that is passed straight through. |
| [`app/t/[code]/LiveRoundClient.tsx`](../../../app/t/[code]/LiveRoundClient.tsx) | Countdown and status line | Frozen time, muted; a status line saying it is paused | Pass the phase's pause to `useRoundCountdown`. Add a paused status line and `text-muted-foreground` (§6). |
| [`components/ui/StandingsTable.tsx`](../../../components/ui/StandingsTable.tsx) l.269-285 | `started_at != null` (whether a bye counts) | Unchanged | None. `started_at` stays set. |
| [`utils/tournament/stateAdapter.ts`](../../../utils/tournament/stateAdapter.ts) l.119-126 | Same check | Unchanged | None. |
| [`lib/tournament/trackerExport.ts`](../../../lib/tournament/trackerExport.ts) | `startedRounds` via stateAdapter | Unchanged | None. |
| [`utils/tournament/pairingUtilsV2.ts`](../../../utils/tournament/pairingUtilsV2.ts) l.72-82 | `ensureRoundRow` inserts `started_at: null` | — | None. The new columns take their defaults. |
| [`components/ui/TournamentSettings.tsx`](../../../components/ui/TournamentSettings.tsx) l.136-142 | Has round 1 started (locks Lost Souls) | Unchanged | None. |
| [`components/ui/RepairTournamentBanner.tsx`](../../../components/ui/RepairTournamentBanner.tsx) | `edited_at >= started_at` | Unchanged | None. This reader is why `started_at` must stay the real start (§2.1). |
| [`lib/tournament/types.ts`](../../../lib/tournament/types.ts) l.74 | A doc comment on `startedRounds` | — | None. |
| SQL `recompute_participant_totals`, `repair_match_score` (039, read from prod) | `started_at IS NOT NULL` | Unchanged | None. |
| SQL `regenerate_current_round_pairings` (036) | `is_completed` only | Unchanged | None. |
| [`app/brackets/types.ts`](../../../app/brackets/types.ts) | Deck brackets' own `started_at` | — | Different table; unrelated. |

The end-of-round sound plays only in `CountdownTimer` (`grep "new Audio"`).

## 6. UI

Pausing is the same on every screen: **the frozen number turns `text-muted-foreground`, with no pulse and none of the amber or red warning colours, and the word "Paused" appears.** No new colours, no flashing, no animation. A stopped clock should look quieter than a running one.

### 6.1 Host page (the sticky header, row 1)

`CountdownTimer` now renders an `inline-flex items-center gap-2` group, which wraps as one piece on a phone:

```
 Round 2 of 5   23:41  PAUSED  [▶ Resume]
```

- **Time.** Running: unchanged. Paused: normal size (`text-xl sm:text-2xl font-semibold`), `text-muted-foreground`. Its `aria-label` is "Round timer paused: 23:41 remaining".
- **Label.** "Paused" in the small-caps label style (`text-[11px] font-medium uppercase tracking-[0.1em] text-muted-foreground`). Shown only while paused.
- **Button.** `Button variant="outline" size="sm"` with `min-h-11 sm:min-h-0 gap-1.5` (44px tap target on phones). It shows the lucide `Pause` icon and "Pause", or the `Play` icon and "Resume". `aria-label` is "Pause the round timer" or "Resume the round timer". It is outline, not green: it is not the primary action on this page. It is disabled while its request is in flight. No confirmation step: a pause can be undone with one tap, and in a fire alarm it has to be quick.
- **When it appears:** wherever the timer appears now (started, not completed, event not ended, round length set), **and** `isHost`, **and** time is not up. Non-hosts get no `onTogglePause`, so they see no button. If the judges work in progress gives judges this page, widening access means changing two places: the `isHost` gate and the host check in the SQL functions.
- **`togglePause` in the page** (about 10 lines):
  ```ts
  const paused = !!latestRound?.paused_at;
  const { data, error } = await supabase.rpc(paused ? "resume_round" : "pause_round",
    { p_tournament_id: tournament.id });
  if (error || !data) { showToast(<§7 copy>, "error"); return; }
  setLatestRound((prev) => prev ? { ...prev, paused_at: data.paused_at, paused_ms: data.paused_ms } : prev);
  ```
  There is no optimistic update and no success toast; the clock freezing is the confirmation. Because the functions do nothing when called twice, a stale "Pause" after another device already paused still ends in the right state.
- **Progress bar:** frozen, with a neutral fill (§5).

### 6.2 Projector board

Inside the panel, below "Round 2 of 5":

```
        23:41          ← same size as now, text-muted-foreground instead of text-foreground
        Paused         ← text-2xl sm:text-3xl text-muted-foreground (the "starting soon" style)
```

TIME can never appear at the same time as Paused (§4).

### 6.3 Players' live page

In the header row, the status line on the left reads **"Timer paused — waiting for the host to resume."** The countdown on the right is `text-muted-foreground`. This follows the existing pattern of "Pairings are posted — waiting for the host to start the round." The offset that corrects a wrong phone clock has no effect while paused, because the reference time is `paused_at`.

## 7. Copy

| Where | Text |
|---|---|
| Host button | Pause / Resume |
| Host button `aria-label` | Pause the round timer / Resume the round timer |
| Host label | Paused |
| Host timer `aria-label` | Round timer paused: {time} remaining |
| Host error toast | The timer could not be paused. Check your connection and try again. / The timer could not be resumed. Check your connection and try again. |
| Board | Paused |
| Live page status | Timer paused — waiting for the host to resume. |

**Sound.** `CountdownTimer` plays the alert only when the time left goes from above 0 to exactly 0 ([`CountdownTimer.tsx:29-44`](../../../components/ui/CountdownTimer.tsx)). It plays once for each `startTime`, and not on mount. While paused, the time left stays fixed above 0, so that change never happens and the sound cannot fire. After a resume the countdown carries on and reaches 0 at `started_at + length + paused_ms`, so the sound fires there, once. `startTime` does not change on resume, so the once-per-round guard is not reset. **No change to the sound code.** The one remaining gap is another host device that has not heard about the pause yet; §8 closes it.

## 8. How the other screens hear about it

| Screen | Mechanism | Delay |
|---|---|---|
| Host page, the device that pressed the button | The function's returned row | Immediate |
| Projector board | It already subscribes to realtime changes on `rounds` and `tournaments` and refetches on any change ([`ProjectorBoard.tsx:50-79`](../../../app/board/ProjectorBoard.tsx)). `rounds` is in `supabase_realtime` with `REPLICA IDENTITY FULL` (checked in prod) | About 1 s. Only `boardData`'s select changes. |
| Players' live page | It polls `get_public_round_view` every 10 s while the tab is visible, and refetches on focus or visibility change ([`LiveRoundClient.tsx:23, 134-163`](../../../app/t/[code]/LiveRoundClient.tsx)) | Up to 10 s, about 5 s on average |
| Another host device (laptop at the head table, host on a phone) | New hook `components/ui/useRoundPauseSync.ts` | About 1 s |

**Judgment call: the live page keeps its 10 s poll.** For up to 10 s a phone keeps counting down; then it jumps back to the exact frozen number. That is harmless. What the room actually watches is the board and the host's announcement. Every phone polls for the whole event, so a 3 s poll would roughly triple the RPC calls to shave a few seconds off something that happens rarely. Anonymous realtime is not an option either, because `rounds` is host-only under RLS. If the pause happens in the last 10 seconds of a round, a phone may briefly show "Time is up" and then correct itself.

**Judgment call: `useRoundPauseSync`** (about 35 lines). Without it, a laptop with sound on keeps counting after the host pauses from a phone, and it beeps at the old end time.

- It runs while a round is running: `useRoundPauseSync(tournament?.id, roundNumber, onPause)`, where `roundNumber` is `latestRound.round_number` when the round has started and is not completed, and `null` otherwise.
- It copies the board's `getSession` → `realtime.setAuth` → subscribe sequence, listening for `UPDATE` on `rounds` with `filter: tournament_id=eq.{id}`.
- On each event it **re-reads** `paused_at, paused_ms` for that round through PostgREST, rather than trusting the realtime payload's timestamp format, and calls `onPause(row)`.
- `onPause` is held in a ref so the channel isn't recreated on every render.
- The page's `onPause` merges only `paused_at` and `paused_ms`, and only when `prev.round_number` matches. It never touches `started_at` or `is_completed`, so it cannot conflict with `TournamentRounds`' own round state.
- Syncing other host actions (start or end round) between devices is out of scope.

## 9. Out of scope

- **Add time.** Pause covers what was asked. A judge's extension for a single table is per match, which a single round clock can't represent. A round-wide extension isn't in the request, and raising Round Length in Settings already does that roughly. If one is wanted later, `paused_ms` is where the extra time would go.
- **Pause all events at once.** A fire alarm stops every event in the room, but each event is paused from its own page. A "pause all" on the board would loop over `pause_round`. Not built.
- Showing the total paused time in the round's "Started · Ended" line.
- Writing `started_at` from the database clock.

## 10. Rollout

1. **Apply 137 before merging the code.** It is purely additive: two defaulted columns, two new functions, and an RPC that only gains keys. Code already running ignores all of it. The new code selects `paused_at` and `paused_ms` on the board and the host page, and PostgREST rejects a select of a column that doesn't exist yet. So deploying the code first would break the board and the host timer, and so would a preview pointed at prod.
2. Merge the code.

## 11. Test plan

**Unit tests first** (vitest, node only, no DOM, so everything runs on the pure functions).

[`lib/tournament/__tests__/roundTimer.test.ts`](../../../lib/tournament/__tests__/roundTimer.test.ts):
1. Paused: the time left is the same at `pausedAt + 1 min` and at `pausedAt + 1 h`, and equals `length − (pausedAt − start)`.
2. Earlier pauses: with `pausedMs = 5 min` and no `pausedAt`, 10 minutes into a 45-minute round shows 40:00.
3. Continuity: the frozen value equals the value at the moment of resume once `pausedMs` includes that pause (to the millisecond).
4. A paused round never reaches 0 as `nowMs` grows. This is what keeps the sound from firing.
5. After resume, the time left reaches 0 exactly at `start + length + pausedMs`, and not 1 second earlier.
6. With a null `startTime`, the pause is ignored and the full duration comes back.
7. `pausedMs` undefined or null is treated as 0. `setLatestRound` builds partial objects (`TournamentRounds.tsx:430`), so this case is real.
8. `derivePanelState`: started + `paused_at` → `"paused"`; completed with a stale `paused_at` → `"between-rounds"`; existing cases unchanged.

[`lib/tournament/__tests__/liveRound.test.ts`](../../../lib/tournament/__tests__/liveRound.test.ts):

9. `roundPhase` carries `pausedAt` and `pausedMs` from the RPC row, and defaults to `null`/`0` when the keys are missing (the pre-137 shape).
10. `remainingSecondsWithOffset` while paused gives the same value for a phone 5 minutes slow and one 5 minutes fast.

**RPC tests:** `app/tracker/tournaments/__tests__/round-pause.test.ts`, following [`repair-actions.test.ts`](../../../app/tracker/tournaments/__tests__/repair-actions.test.ts) and skipped without `SUPABASE_SERVICE_ROLE_KEY`. Cases:
- Non-host is rejected.
- Pause before start is rejected.
- Double pause keeps the first `paused_at`.
- Resume adds the elapsed time to `paused_ms` and clears `paused_at`.
- Resume while running is a no-op.
- Pause after time is up (`started_at = now() − 2 h`) is rejected.
- A completed round is rejected.
- The public view includes both keys.

These tests write rows to whatever database the environment points at, so run them only once 137 is applied and with Tim's say-so.

**Manual checks** (the `verify` skill):
1. Host laptop: start a round, pause it, wait a minute, resume. The clock carries on from the frozen number. Reload while paused: still paused at the same number. End Round while paused: the next round starts with a clean clock.
2. `/board` in a second window: it freezes within about a second, shows "Paused", and carries on after resume.
3. `/t/[code]` on a phone: within 10 s it shows the paused status line and the frozen number. With the phone's clock set wrong, the frozen number still matches the host's.
4. Sound on: pause at 0:10, wait 30 s, then resume. No sound while paused, and exactly one when the clock reaches 0.
5. Pause from a phone signed in as the host: the laptop freezes within a couple of seconds, and the laptop does not beep at the old end time.
6. At 375px width, the header group (time, label, button) wraps as one piece without horizontal scroll. The Pause button disappears once time is up.
