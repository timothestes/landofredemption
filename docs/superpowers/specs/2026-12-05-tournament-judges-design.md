# Tournament judges: design

**Date:** 2026-12-05
**Status:** Proposed, awaiting review
**Branch:** `feat/tournament-judges`

## 1. Problem

A tournament organizer weighing the site as the official software for the national tournament asked for "the
ability to assign judges to a tournament, giving them powers to see digital decklists, to check decks."

Today only the host can see anything in a tournament. Production RLS, read from `pg_policies` on 2026-12-05:

| Table | Policy |
|---|---|
| `tournaments` | `host_can_access_tournaments`, FOR ALL, `auth.uid() = host_id` |
| `participants`, `rounds`, `matches`, `byes` | FOR ALL, `auth.uid() = (select host_id from tournaments where id = <table>.tournament_id)` |
| `tournament_decklists` | the same host policy, plus public SELECT once `decklists_published` |
| `tournament_deck_submissions` | RLS on, no policies, grants revoked ([084](../../../supabase/migrations/084_qr_join_and_deck_submissions.sql)). Service role only. |
| `profiles` | SELECT `true` for everyone |

The lists a judge needs are in `tournament_deck_submissions`. Only the host reaches that table, through server
actions that prove host authority with `requireHost` and then read with the admin client.

## 2. Scope

Read-only judges, one tournament at a time.

- The host adds a judge by site username and can remove them, at any point: before, during or after the event.
- A signed-in judge can open the event's submitted lists: each player's list, the stored deck check verdict and
  issues, and the deck check PDF the host already makes.
- A judge can do nothing else: no scores, pairings, settings, players, attaching or editing decks, rechecks or
  publishing.

**Non-goals for v1:**
- **Co-hosting** (entering scores from a second laptop). The host page reads and writes through the browser
  client, so a co-host needs RLS changes on five tables. It is a separate step, and `tournament_judges` can take a
  `role` column then.
- Adding one judge to every category of an event in one action (§10).
- Notifying the judge. The host sends the link (§7.1).
- A log of which judge opened which list.

## 3. Decisions

| Question | Ruling |
|---|---|
| Where judge rows live | New default-deny table `tournament_judges`, built like `tournament_deck_submissions`. |
| RLS on the tournament tables | Unchanged. Judges get data only through server actions. |
| Where judges look | A new page, `/tracker/tournaments/[id]/judge`. The host page does not get a read-only mode. |
| A judge who also plays | Allowed. The host is warned when adding them, and the judge stays marked "Also playing". |
| Access after the event ends | Kept until the host removes the judge or deletes the event. |
| Username match | Exact match, ignoring case. Every miss gets the same message. |
| Current-round tables | Shown, read-only. |
| A judge can leave an event | Yes: "Stop judging this event". Judgment call, §6.4. |

## 4. Data model

`supabase/migrations/136_tournament_judges.sql`:

```sql
-- 136: Tournament judges: read-only access to one tournament's submitted decklists.
-- Default-deny like tournament_deck_submissions (084): service role only, reached
-- through server actions that prove host or judge authority first.
create table public.tournament_judges (
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  added_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (tournament_id, user_id)
);
-- "Which events am I judging" reads by user.
create index tournament_judges_user_id_idx on public.tournament_judges (user_id);
alter table public.tournament_judges enable row level security;
revoke all on public.tournament_judges from anon, authenticated;
-- No policies on purpose.
```

`user_id` references `auth.users`, as `participants.user_id` does. Deleting an account drops that account's judge
rows, and deleting a tournament drops all of its rows. **Apply 136 before the deploy that ships the code.** Until it
exists, judge checks fail closed (judges get `not_found`, hosts are unaffected), but adding a judge errors.

**Why not widen RLS.** Each of the five policies is FOR ALL, so a judge would need a second, SELECT-only policy on
every table, each reading the judge table through a security-definer function. That would also hand the judge the
whole row of every table to any browser query: participants' `user_id`, every round's matches. Server actions keep
the judge's surface to two reads that can be checked in one sitting.

## 5. One access check

`lib/tournament/access.ts` is a plain server module with no `"use server"`, so it is not an endpoint itself:

```ts
export type TournamentRole = "host" | "judge";

/**
 * The caller's standing in one tournament, or null for signed-out callers and everyone else.
 * Host: the user-scoped read of the tournament row succeeds (host_can_access_tournaments), the same proof as
 * requireHost. Judge: a tournament_judges row for THIS tournament and THIS user, read with the admin client
 * because the table is default-deny. Never cached, so a removed judge is refused on their next request.
 */
export async function tournamentAccess(
  tournamentId: string,
): Promise<{ userId: string; role: TournamentRole } | null>;
```

Rules for every action that accepts a judge:

1. Its first step is `tournamentAccess(tournamentId)`. Null returns `{ success: false, error: "not_found" }`, as host
   actions do, so a stranger can't tell an event with no judges from one that doesn't exist.
2. After that, every read uses the admin client and is filtered on that proven `tournamentId`. A participant id from
   the caller is only ever matched together with it, never alone. This is the bug class described in the comment
   on `attachDeckToParticipantAction` (participant ids of published events are public).
3. Nothing a judge reaches writes, except `leaveJudgingAction` deleting the caller's own judge row.
4. Responses carry only what §7 shows. They never include `user_id`, emails, the host id, `deck_id` or the live deck.

`requireHost` in `actions.ts` stays exactly as it is. Host-only actions keep calling it, so a judge row can never
satisfy them. The host-only actions in the new `judge-actions.ts` check `(await tournamentAccess(id))?.role ===
"host"`, which is the same proof.

## 6. Server actions

### 6.1 Every tournament action and who may call it

| Action | File | Caller |
|---|---|---|
| `getSubmissionAction` | `actions.ts` | **host or judge** (changed, §6.2) |
| `getJudgeViewAction` | `judge-actions.ts` (new) | **host or judge** |
| `listJudgesAction`, `addJudgeAction`, `removeJudgeAction` | `judge-actions.ts` (new) | host |
| `listJudgingAction`, `leaveJudgingAction` | `judge-actions.ts` (new) | anyone signed in, about their own rows only |
| `loadTournamentDecklistsAction` | `actions.ts` | host (unchanged, §6.3) |
| `attachDeckToParticipantAction`, `detachDeckFromParticipantAction` | `actions.ts` | host |
| `updateSubmissionAsHostAction`, `recheckAllSubmissionsAction` | `actions.ts` | host |
| `getJoinStatsAction`, `setQrJoinEnabledAction`, `updateJoinSettingsAction` | `actions.ts` | host |
| `removeParticipantWithBlockAction`, `deleteTournamentAction` | `actions.ts` | host |
| `setResultsPublishedAction`, `publishTournamentDecklistsAction`, `unpublishTournamentDecklistsAction`, `refreshFinalPlacesAction` | `actions.ts` | host (see the note below) |
| `repairMatchScoreAction`, `regenerateCurrentRoundPairingsAction` | `repair-actions.ts` | host (the RPCs check `host_id`) |
| `searchDecksForTournamentAction` | `actions.ts` | not tied to a tournament (the caller's own decks and public decks); unchanged |
| Direct browser-client reads and writes from the host page and its tabs (`tournaments`, `participants`, `rounds`, `matches`, `byes`, `tournament_decklists`, the `recompute_participant_totals` RPC) | various | host, by RLS; unchanged |

Anything not in this table stays host-only. `app/join/actions.ts` (a player's own join and list) and `/t/[code]` (the
public live page) are unaffected.

**Found while reading, not fixed here:** `unpublishTournamentDecklistsAction` has no host check. It reads the link
rows with the caller's client, which the public published-decklists policy allows for any caller, then deletes the
public deck copies with the admin client. Only its last step, the `tournaments` update, is stopped by RLS. Any
caller can take down any published event's public decklists. The fix is `requireHost` first, as
`deleteTournamentAction` does. Reported separately.

### 6.2 `getSubmissionAction` (changed)

- `requireHost` becomes `tournamentAccess`.
- The event name and format read moves from the user client to the admin client. Under RLS the user client returns
  nothing to a judge, which would leave the PDF without its event name and on the Type 1 sheet.
- The submission read already goes through the admin client filtered on both `tournament_id` and `participant_id`.

About six changed lines, all inside this function.

### 6.3 Why `loadTournamentDecklistsAction` is not reused

Its main read is a user-scoped `tournament_decklists` join to the live `decks` row. RLS empties it for a judge, and
it returns host-only fields (`deck_id`, the live deck's cover cards). A judge branch would be a second read path with
a different shape, inside a function the host page polls every 8 seconds before the start. A judge-shaped action is
smaller and returns less.

### 6.4 `app/tracker/tournaments/judge-actions.ts` (new, `"use server"`)

**`getJudgeViewAction(tournamentId)`** returns `{ success: true, view: JudgeView }` or `{ success: false, error }`.
After `tournamentAccess`, it makes these admin reads, each filtered on `tournament_id` (the tournament itself on `id`):

1. `tournaments`: `name, deck_format, has_started, has_ended, current_round, n_rounds, numbering_mode`.
2. `participants`: `id, name, dropped_out`.
3. `tournament_deck_submissions`: `participant_id, deck_snapshot, is_legal`. The server summarizes each snapshot
   into a deck name and a main-deck count, the same count `loadTournamentDecklistsAction` uses. The snapshot itself
   is never returned.
4. Only while `has_started && !has_ended`: `matches` where `round = current_round` (`table_number, player1_id,
   player2_id`), and `byes` where `round_number = current_round` (`participant_id`).

```ts
// lib/tournament/judgeRoster.ts
export interface JudgeView {
  viewer: "host" | "judge";
  event: {
    name: string;
    /** getFormatDef(...).label; null when the event has no format or "Other", so lists are not checked. */
    formatLabel: string | null;
    hasStarted: boolean;
    hasEnded: boolean;
    currentRound: number | null;
    nRounds: number | null;
    seatsMode: boolean;
  };
  players: JudgePlayer[];
}

export interface JudgePlayer {
  participantId: string;
  name: string;
  dropped: boolean;
  /** This round's stored table number. Null before the start, after the end, on a bye, when unpaired, or for a legacy match with no table_number. */
  table: number | null;
  bye: boolean;
  list: { deckName: string; mainCount: number; isLegal: boolean | null } | null;
}
```

The roster comes from `participants` and their submission rows, not from `tournament_decklists`, because the
submission is the record a judge checks. A link row without a snapshot (events from before 084, or an attach whose
snapshot failed) shows a judge "No list". Matches without a stored `table_number` show no table. The judge view does
not copy the positional fallback in `buildPairings`, since current pairing code always stores the number
(`assignTables`).

**`listJudgesAction(tournamentId)`**, host only. Returns `{ userId, username: string | null, isPlayer }[]`, oldest
first. `isPlayer` means a `participants` row in this tournament carries the judge's `user_id`. It is computed on
every load, so a judge who joins as a player after being added is marked too.

**`addJudgeAction(tournamentId, username)`**, host only. Steps:
1. Host check. Fail: `not_found`.
2. Normalize the username (§6.5). Null: `user_not_found`.
3. Look up the profile. Miss: `user_not_found`.
4. The caller's own account: `is_host`.
5. Upsert `{ tournament_id, user_id, added_by }` with `onConflict: "tournament_id,user_id", ignoreDuplicates:
   true`. Adding the same judge twice succeeds and changes nothing.
6. Compute `isPlayer` and return `{ success: true, judge: { userId, username, isPlayer } }`.

**`removeJudgeAction(tournamentId, userId)`**, host only. Deletes filtered on both `tournament_id` and `user_id`.
Removing someone who isn't a judge succeeds.

**`listJudgingAction()`** reads the caller's own `tournament_judges` rows (`user_id = caller`), then those
tournaments: `id, name, category, has_started, has_ended, current_round, n_rounds`. Newest event first. Signed out,
it returns an empty list. Each row is itself the judge proof, so no further check is needed.

**`leaveJudgingAction(tournamentId)`** deletes the caller's own row, filtered on `tournament_id` and `user_id =
caller`. This is a judgment call, not in the brief. Nobody agrees to be added, and a host can put anyone's account
on an event whose name the host chose (names are free text on Unofficial events). Without this action it would stay
on that person's Tournaments page with no way to remove it. The action touches nothing but the caller's own row.

### 6.5 Username lookup

These are pure helpers in `lib/tournament/judges.ts`, with no imports:

- `normalizeJudgeUsername(input)` trims the input and drops one leading `@`. It returns null if the result is empty,
  longer than 40 characters, or has a character outside `[A-Za-z0-9_ .-]`. `setUsernameAction` allows 3 to 24
  characters from `[A-Za-z0-9_-]`, and three older production usernames contain a space, so no real username is
  rejected. `%`, `*` and `\` never reach a query pattern.
- `usernameLikePattern(name)` escapes `_`, which eight production usernames contain. Unescaped, it matches any
  character.
- `pickProfileByUsername(input, rows)` returns the row that matches the input exactly, case included, if there is one.
  Otherwise it returns the one row that matches ignoring case. Otherwise it returns null. The unique index on
  `profiles.username` is case-sensitive. Today no two of the 222 production usernames differ only by case, and this
  rule stays correct if two ever do.

The query is admin `profiles.select("id, username").ilike("username", pattern).limit(5)`, then
`pickProfileByUsername`. The JavaScript pick is what makes the match exact. A wildcard that slipped through could
only add candidates, never change the result.

**Enumeration.** Everyone can already read `profiles` (policy "Public profiles are viewable by everyone.", qual
`true`), and community deck search already does a substring search on usernames. This action discloses nothing new,
and it adds nothing on its own:
- only the host can call it;
- it matches exactly, with no prefixes and no suggestions;
- it returns only the matched username, never an id, email or full name;
- every miss, unknown or malformed, gets the same `user_not_found`.

## 7. UI

All copy here is final. There is no new green: the Add judge button is outline, because the Settings tab's one green
action is Save. `LegalityDot` keeps its existing colors. Focus rings stay suppressed, and tap targets are at least 44
px on phones (`min-h-11`).

### 7.1 Host: Judges panel

`components/tournament/JudgesPanel.tsx`. `TournamentTabs` renders it in the Settings tab directly below
`TournamentSettings`, for the host only: `{isHost && <JudgesPanel tournamentId={tournamentId} />}`.

It is its own card, not a section of the Settings form, because a judge is added the moment the host presses Add,
while the form waits for Save. It goes in Settings rather than next to the decklist controls because those sit in
the Participants toolbar, which is already full on a phone, and because Settings is reachable in every phase,
including after the end.

Card: `mt-6 rounded-xl border border-border bg-card p-4 sm:p-6`, no shadow, in the same `max-w-[800px]` column.

```
Judges
Judges can open every player's submitted decklist, its deck check result and the PDF. They can't change anything.

[ Their site username          ] [ Add judge ]

@alice                         Also playing    Remove
@bob                                           Remove

Judge link                                     [ Copy link ]
Judges also find this event under Judging on their Tournaments page.
```

| Element | Copy |
|---|---|
| Heading (`text-lg font-semibold`) | `Judges` |
| Description | `Judges can open every player's submitted decklist, its deck check result and the PDF. They can't change anything.` |
| Input placeholder | `Their site username` |
| Button | `Add judge`, `Adding…` while busy. Disabled while the input is empty or busy. |
| Empty list | `No judges yet.` |
| `user_not_found` | `No account has the username "{input}". Check the spelling with them.` |
| `is_host` | `That's you. As the host you already see every list.` |
| Any other error | `Couldn't add the judge. Try again.` |
| Added a judge who plays (amber) | `{username} is also playing in this event, so they can see their opponents' lists.` |
| Row marker when `isPlayer` (small, amber) | `Also playing` |
| Row with no username | `Account without a username` |
| Remove | `Remove`, `Removing…` while busy. On failure: `Couldn't remove. Try again.` No confirmation, because adding them again undoes it. |
| Link row | `Judge link` with a `Copy link` button that reads `Copied` for 2 s. It copies `{origin}/tracker/tournaments/{id}/judge`. |
| Footnote | `Judges also find this event under Judging on their Tournaments page.` |

Errors and the amber note sit under the input. Rows are hairline-divided, `@{username}` on the left.

### 7.2 Judge page: `/tracker/tournaments/[id]/judge`

**`page.tsx`** (server) awaits `params` and renders `<JudgeView tournamentId={id} />`. Metadata title: `Judge view`.
Middleware already requires sign-in under `/tracker`, so a signed-out judge goes to sign-in and comes back through
`redirectTo`. `[id]/loading.tsx` covers the server render.

**`JudgeView.tsx`** (client) calls `getJudgeViewAction`:
- on mount;
- again whenever the tab becomes visible;
- on Refresh.

There is no interval polling: a judge's phone spends most of the day in a pocket, and taking it out refreshes the
page. `SubmissionModal` loads through `next/dynamic`, as it does in `ParticipantTable`, so the card catalog stays out
of the page's static bundle.

The layout is phone first, with hairline rows and no card per player. The header matches the host page's: `text-xl
sm:text-2xl font-bold` with `TournamentName`. It is a sibling of that page, so it follows that page rather than the
Cinzel H1.

```
Tournaments › Dec 5 Regional Type 1                 breadcrumb
JUDGE VIEW                                          small-caps kicker
Dec 5, 2026 Regional Type 1 Tournament              H1
Round 3 of 6 · Limited
You can view every list. Only the host can change them.

[ Find a player or table              ]
31 of 32 lists in · 2 flagged                Refresh

Table 1   Alice Anderson
          ● Gideon's Army · 52 cards
Table 1   Bob Brown
          ● Babylon Reborn · 56 cards · Flagged
Bye       Carl Cole
          No list
—         Dana Dee  Dropped
          ● Seven Seals · 50 cards
```

- **Breadcrumb:** `Tournaments` links to `/tracker/tournaments`. The short event name (`shortTournamentName`) links to
  the host page only when `viewer === "host"`.
- **Status line:** `Not started`, `Round {n} of {N}` or `Ended`, then ` · {formatLabel}` when set. With no format, the
  line below it reads `This event has no deck format, so lists aren't checked.`
- **Read-only line:** `You can view every list. Only the host can change them.`
- **Order:** during a round (any player has a table or a bye), players sort by table, then byes, then the rest by
  name, with dropped players last. Otherwise they sort by name, dropped players last.
- **Table column:** shown only during a round. It reads `tableLabel(table, seatsMode)` from `liveRound.ts` ("Table 4"
  or "Seats 7·8"), `Bye`, or `—`.
- **Search:** placeholder `Find a player or table`. It filters as the judge types. A query of digits matches the table
  number. Anything else uses `nameMatches` from `liveRound.ts`, the live page's prefix match on any word. With no
  match: `No player matches "{q}".`
- **Rows:**
  - A row with a list is a button (`min-h-11`) that opens `SubmissionModal` with `readOnly`. It shows
    `● {deckName} · {mainCount} cards`.
  - `isLegal === false` adds ` · Flagged` in `text-destructive`, because the red dot alone is too small to scan on a
    phone.
  - A row without a list shows `No list` (muted) and can't be tapped.
  - A dropped player's name is followed by `Dropped`, muted.
- **Summary:** `{withList} of {total} lists in · {flagged} flagged`, counting players who haven't dropped. When
  `flagged` is 0, the ` · {flagged} flagged` part is left out. `Refresh` (`Refreshing…`) is a text button at the end of
  the line.

| State | Shown |
|---|---|
| First load, client side | `Loading decklists…` (muted) |
| No players | `No players yet. Players and their lists show up here as they join.` |
| Load failed, nothing on screen yet | `Couldn't load the decklists. Check your connection and try again.` and a `Retry` button |
| Refresh failed, a view already on screen | The view stays, with the host page's line: `Couldn't refresh. What's shown may be out of date.` |
| `not_found` | Replaces any view on screen. Title `You can't view this event`. Body `Only the host and the judges they add can see its decklists. If you were judging it, the host may have removed you.` Link `Back to tournaments`. |
| Footer, `viewer === "judge"` | Text button `Stop judging this event`. It opens a `ConfirmationDialog`: title `Stop judging this event?`, description `It leaves your Judging list and you lose access to its decklists. The host can add you again.`, confirm `Stop judging`, cancel `Cancel`. On success it goes to `/tracker/tournaments`. |
| Footer, `viewer === "host"` | Link `Back to the host view`. |

### 7.3 `SubmissionModal`: `readOnly`

New optional prop `readOnly?: boolean`. When it is true, the `Edit list` button is not rendered. Everything else
stays: the list, grouping, verdict and issues, and the PDF button. That is two lines.

### 7.4 Judging list on `/tracker/tournaments`

`components/tournament/JudgingList.tsx` is mounted in `app/tracker/tournaments/page.tsx` between the header row and
the hosted list. It calls `listJudgingAction()` on mount and renders nothing while loading, when the list is empty,
or when the call fails. Most users judge nothing, so they see no change. The hosted list's own error state already
reports a dropped connection, and a reload retries.

```
Judging
Dec 5 Regional Type 1        Type 1      Round 3 of 6
Dec 5 Regional Type 2        Type 2      Not started
```

- **Heading:** `Judging` (`text-lg font-semibold`).
- **Rows:** hairline rows like the hosted list. Each row links to `/tracker/tournaments/{id}/judge` and shows the
  `shortTournamentName`, a category chip (the page's `FORMAT_CHIP` style) and a status chip in the hosted list's
  tones: `Not started`, `Round {n} of {N}` or `Ended`. There is no trash icon.
- **Which events:** all of them, newest first. People judge a few events a year.
- **Placement:** above the hosted list. A judge with no events of their own would otherwise read "No tournaments
  found." before the event they came for.

## 8. Lifecycle

| Moment | What the judge sees |
|---|---|
| Added before any list is in | The roster with `No list` rows, or `No players yet.` Lists appear on refresh as players submit. |
| Event running | The same, plus each player's table this round. |
| Host corrects a list | The corrected list, the next time the judge opens it. The modal reads the list each time it opens. |
| Event ended | The lists stay, with no tables and the status `Ended`. Access lasts until the host removes the judge, because disputes and checks of the top decks happen after the end. |
| Host removes the judge | Every request returns `not_found` from then on. The page shows "You can't view this event" at its next refresh: the tab becoming visible, or Refresh. An open modal keeps the list it already loaded. A PDF link already made stays downloadable; it is a file the judge already has. |
| Event deleted, or judge's account deleted | The rows cascade. The same as a removal. |

## 9. Playing judges

Allowed. Small events have playing judges, and the host knows their own event. A hard block would make the feature
useless to them. At the national event, each category is a separate tournament, so someone who judges Type 1 and
plays Type 2 isn't flagged.

The host is warned when adding the judge and sees `Also playing` beside them for as long as it is true. Detection
goes by account: a player the host typed in by name has no `user_id` and can't be matched.

Rejected: hiding a playing judge's opponents' lists from them. It takes away half of what the judge is there for,
and every other list in the event is still visible.

## 10. Out of scope and later

- **One judge for every category of an event.** The national event is one tournament per category, and each needs
  its own add. A later "Also add to the other categories" checkbox can build on this. A user-scoped read of
  `tournaments where listing_id = X` returns only the caller's own rows under RLS, which is the host proof for every
  sibling, and then it is one upsert per id. It is not free, because partial failures need copy. For v1 the host adds
  the judge to each category.
- Co-hosting (§2).
- Sending a judge who opens the host URL to the judge page. They see "Tournament not found", as today. The Judging
  list and the copied link both go to the judge page. Other work is in progress on the host page, so it is left
  alone.
- Notifications, an access log, and judge notes on a list.

## 11. Files

New:
- `supabase/migrations/136_tournament_judges.sql`
- `lib/tournament/access.ts`: `tournamentAccess`
- `lib/tournament/judges.ts`: the username helpers (pure, no imports)
- `lib/tournament/judgeRoster.ts`: the `JudgeView` types, `orderJudgeRoster`, `filterJudgeRoster` and `rosterSummary`.
  It is pure and imports `nameMatches` and `tableLabel` from `liveRound.ts`. The server actions import only its types,
  so `liveRound.ts`'s client-component import never reaches server code.
- `app/tracker/tournaments/judge-actions.ts`
- `app/tracker/tournaments/[id]/judge/page.tsx` and `JudgeView.tsx`
- `components/tournament/JudgesPanel.tsx` and `components/tournament/JudgingList.tsx`

Changed. The edits are small and local, because other work is in progress in `actions.ts` and on the host page:
- `app/tracker/tournaments/actions.ts`: `getSubmissionAction` only (§6.2)
- `components/ui/SubmissionModal.tsx`: `readOnly`
- `components/ui/TournamentTabs.tsx`: one import and one line in the Settings tab
- `app/tracker/tournaments/page.tsx`: one import and one line
- `app/tracker/tournaments/[id]/__tests__/pageBundleNoCatalog.test.ts`: also traces the judge page

The host page, `[id]/page.tsx`, is not touched.

## 12. Testing

Unit tests come first. Vitest here runs in node, with no DOM. The action tests use the fake PostgREST chain from
`joinHostActions.test.ts`, with `@/utils/supabase/server` and `@/lib/pricing/supabase-admin` mocked.

**`lib/tournament/__tests__/access.test.ts`**
- Signed out: null. Neither client reads a table.
- Host (the user-scoped tournament read returns a row): `host`. `tournament_judges` is never read.
- Judge (the user read is empty, a judge row exists): `judge`. The judge read filters on `tournament_id = T` and
  `user_id = caller`.
- Non-judge (both reads empty): null.
- Judge of another tournament: null. The judge query for T returns nothing, and the two filters above are what make
  that so: a row for another tournament can't match.

**`app/tracker/tournaments/__tests__/judgeActions.test.ts`**
- `getJudgeViewAction`:
  - Signed out, a non-judge, or another tournament's judge: `not_found`, with no read of participants, submissions,
    matches or byes.
  - A judge gets players with list summaries. A JSON text scan of the payload finds no `cards`, `user_id`, `deck_id`
    or `host_id`, the same check the live-page spec used.
  - Every admin read is filtered on T. Matches and byes are read only while the event is running, filtered on
    `current_round`. `viewer` matches the caller's role.
- `getSubmissionAction`:
  - A judge gets the submission, with `eventName` and `eventFormat` from the admin read.
  - A non-judge gets `not_found`, and the submission is never read.
  - A judge of T asking for a participant of another tournament: the submission query is filtered on both T and the
    participant, so the result is `not_found`.
- `addJudgeAction`:
  - A non-host, judges included: `not_found`, with no lookup and no insert.
  - A malformed or unknown name: `user_not_found`.
  - `@Alice ` finds `alice`.
  - `a_b` does not match a row `axb` that the pattern returns.
  - The host's own account: `is_host`.
  - The upsert carries `added_by` and `ignoreDuplicates`.
  - Adding a participant returns `isPlayer: true`.
- `removeJudgeAction`: a non-host or a judge gets `not_found`, with no delete. For the host, the delete is filtered on
  both columns.
- `listJudgesAction`: a non-host gets `not_found`. Judges who play are marked `isPlayer`.
- `listJudgingAction`: signed out, an empty list with no read. It reads only `user_id = caller`.
- `leaveJudgingAction`: signed out, a failure. The delete is filtered on T and `user_id = caller`.
- **Regression net.** With a judge as the caller (user-scoped reads empty, a judge row present), these return their
  refusal and make no admin write: `attachDeckToParticipantAction`, `updateSubmissionAsHostAction`,
  `recheckAllSubmissionsAction`, `removeParticipantWithBlockAction`, `getJoinStatsAction` and
  `deleteTournamentAction`. `loadTournamentDecklistsAction` merges in no submissions. This catches anyone who later
  swaps `requireHost` for `tournamentAccess`.

**`lib/tournament/__tests__/judges.test.ts`** covers normalizing, pattern escaping, and the pick: the exact-case match
wins; a single match ignoring case is picked; two matches ignoring case with no exact one return null.

**`lib/tournament/__tests__/judgeRoster.test.ts`** covers the in-round order (tables, byes, the rest, dropped last), name
order otherwise, digit search by table, name search, and summary counts that leave out dropped players.

**Bundle:** `pageBundleNoCatalog.test.ts` also traces `[id]/judge/page.tsx`.

**Manual**, on the dev server with two accounts:
1. The host adds the judge, typing the username in mixed case.
2. The judge sees the event under Judging and opens it at 390×844.
3. The judge opens a list and makes the PDF.
4. Add a judge who is also playing: the warning and the marker appear.
5. The host removes the judge: the judge's next refresh shows "You can't view this event".
6. A judge presses Stop judging: the event leaves their Judging list.
7. A judge opens the host URL and sees "Tournament not found".
8. Safari on a real phone.
