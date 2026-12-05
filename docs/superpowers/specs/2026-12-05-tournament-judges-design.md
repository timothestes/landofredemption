# Tournament judges: design

**Date:** 2026-12-05
**Status:** Reviewed (changes applied), in implementation
**Branch:** `feat/tournament-judges`

## 1. Problem

A tournament organizer weighing the site as the official software for the national tournament asked for "the
ability to assign judges to a tournament, giving them powers to see digital decklists, to check decks."

Today only the host can see anything in a tournament. Production RLS, read from `pg_policies` on 2026-12-05:

| Table | Policy |
|---|---|
| `tournaments` | `host_can_access_tournaments`, FOR ALL, `auth.uid() = host_id` |
| `participants`, `rounds`, `matches`, `byes` | FOR ALL, `auth.uid() = (select host_id from tournaments where id = <table>.tournament_id)` |
| `tournament_decklists` | the same host policy, plus `public_can_read_published_decklists` (see below) |
| `tournament_deck_submissions` | RLS on, no policies, grants revoked ([084](../../../supabase/migrations/084_qr_join_and_deck_submissions.sql)). Service role only. |
| `profiles` | SELECT `true` for everyone |

`public_can_read_published_decklists` reads `tournaments.decklists_published` in a subquery. That subquery runs under
the caller's own RLS, and RLS shows a tournament row only to its host. So in practice the policy matches only for the
host: a signed-in non-host and anon both see 0 of the 67 production link rows.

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
- **Current-round tables** on the judge page (§10).
- Adding one judge to every category of an event in one action (§10).
- Notifying the judge. The host sends the judge link (§7.1).
- A log of which judge opened which list.

## 3. Decisions

| Question | Ruling |
|---|---|
| Where judge rows live | New default-deny table `tournament_judges`, built like `tournament_deck_submissions`. |
| RLS on the tournament tables | Unchanged. Judges get data only through server actions. |
| Where judges look | A new page, `/tracker/tournaments/[id]/judge`. The host page does not get a read-only mode. |
| How a judge first reaches an event | Through the judge link the host copies from the panel. The first load stamps `accepted_at`. Only accepted events appear on the judge's Judging list. |
| Judges per event | At most 20, enforced on the server. |
| A judge who also plays | The host is warned before access is granted and must confirm. The judge then stays marked "Also playing". |
| Access after the event ends | Kept until the host removes the judge or deletes the event. The panel says so. |
| Username match | Ignoring case. Migration 136 makes usernames unique ignoring case, so at most one account matches. |
| A judge can leave an event | Yes, with "Stop judging this event". It deletes the row, so a re-add is not listed until the judge opens the link again. |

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
  -- Set the first time the judge opens the judge link. Until then the event is not
  -- on their Judging list, so nobody's Tournaments page lists an event they never opened.
  accepted_at timestamptz,
  primary key (tournament_id, user_id)
);
-- "Which events am I judging" reads by user.
create index tournament_judges_user_id_idx on public.tournament_judges (user_id);
alter table public.tournament_judges enable row level security;
revoke all on public.tournament_judges from anon, authenticated;
-- No policies on purpose.

-- Judges are added by username, matched ignoring case. Two accounts whose names
-- differ only in capitals would let a lookalike be added in place of the real judge.
-- None exist (checked 2026-12-05). setUsernameAction already reports 23505 as
-- "This username is already taken".
create unique index profiles_username_lower_key on public.profiles (lower(username));
```

`user_id` references `auth.users`, as `participants.user_id` does. Deleting an account drops that account's judge
rows, and deleting a tournament drops all of its rows.

**Deploy order: apply 136 before the deploy that ships the code.** If the code runs first:
- the host branch of `tournamentAccess` returns before `tournament_judges` is read, so hosts are unaffected;
- for anyone else, a read error counts as no access, so judges get `not_found`;
- adding a judge fails with "Couldn't add the judge. Try again.";
- the Judging list renders nothing.

**Why not widen RLS.** Each of the five policies is FOR ALL, so a judge would need a second, SELECT-only policy on
every table, each reading the judge table through a security-definer function. That would also hand the judge the
whole row of every table to any browser query: participants' `user_id`, every round's matches. Server actions keep
the judge's surface to two reads that can be checked in one sitting.

## 5. One access check

`lib/tournament/access.ts` is a plain server module with no `"use server"`, so it is not an endpoint itself. It is
never re-exported from a `"use server"` file.

```ts
export type TournamentRole = "host" | "judge";

export async function tournamentAccess(
  tournamentId: unknown,
): Promise<{ userId: string; role: TournamentRole; accepted: boolean } | null>;
```

It returns null without reading anything when `tournamentId` is not a UUID string, and null when the caller is
signed out. Otherwise:

- **Host:** the user-scoped read of the tournament row succeeds (`host_can_access_tournaments`), the same proof as
  `requireHost`. This branch returns before `tournament_judges` is read. `accepted` is `true`.
- **Judge:** the admin client reads `tournament_judges` (`user_id, accepted_at`) filtered on both
  `tournament_id = T` and `user_id = caller`. Admin, because the table is default-deny. A read error returns null.
  `accepted` is `accepted_at != null`.

The result is never cached, so a removed judge is refused on their next request.

Rules for every action that accepts a judge:

1. Its first step is `tournamentAccess`. Null returns the action's refusal, `{ success: false, error: "not_found" }`,
   as host actions do. A stranger can't tell an event with no judges from one that doesn't exist, and malformed
   arguments get the same refusal without throwing.
2. After that, every read uses the admin client and is filtered on that proven `tournamentId`. A participant id from
   the caller is only ever matched together with it, never alone.
3. **The only writes a judge can cause are to their own `tournament_judges` row:**
   - the acceptance stamp: `update tournament_judges set accepted_at = now() where tournament_id = T and user_id =
     caller and accepted_at is null`, made by `getJudgeViewAction`;
   - its deletion when they leave (`leaveJudgingAction`).
4. Responses carry only what §7 shows. They never include `user_id`, emails, the host id, `deck_id` or the live deck.
   For a judge, `getSubmissionAction` also returns `submittedByUsername: null`. The account behind a submission
   links a player's typed name to a site account; the host needs that, a judge does not.

`requireHost` in `actions.ts` stays as it is. Host-only actions keep calling it, so a judge row can never satisfy
them. The host-only actions in the new `judge-actions.ts` check `(await tournamentAccess(id))?.role === "host"`, which
is the same proof.

## 6. Server actions

### 6.1 Every tournament action and who may call it

| Action | File | Caller |
|---|---|---|
| `getSubmissionAction` | `actions.ts` | **host or judge** (changed, §6.3) |
| `getJudgeViewAction` | `judge-actions.ts` (new) | **host or judge** |
| `listJudgesAction`, `addJudgeAction`, `removeJudgeAction` | `judge-actions.ts` (new) | host |
| `listJudgingAction`, `leaveJudgingAction` | `judge-actions.ts` (new) | anyone signed in, about their own rows only |
| `loadTournamentDecklistsAction` | `actions.ts` | host (unchanged, §6.4) |
| `attachDeckToParticipantAction`, `detachDeckFromParticipantAction` | `actions.ts` | host |
| `updateSubmissionAsHostAction`, `recheckAllSubmissionsAction` | `actions.ts` | host |
| `getJoinStatsAction`, `setQrJoinEnabledAction`, `updateJoinSettingsAction` | `actions.ts` | host |
| `removeParticipantWithBlockAction`, `deleteTournamentAction`, `refreshFinalPlacesAction` | `actions.ts` | host |
| `setResultsPublishedAction`, `publishTournamentDecklistsAction`, `unpublishTournamentDecklistsAction` | `actions.ts` | host (`requireHost` added first, §6.2) |
| `repairMatchScoreAction`, `regenerateCurrentRoundPairingsAction` | `repair-actions.ts` | host (the RPCs check `host_id`) |
| `searchDecksForTournamentAction` | `actions.ts` | not tied to a tournament (the caller's own decks and public decks); unchanged |
| Direct browser-client reads and writes from the host page and its tabs (`tournaments`, `participants`, `rounds`, `matches`, `byes`, `tournament_decklists`, the `recompute_participant_totals` RPC) | various | host, by RLS; unchanged |

Anything not in this table stays host-only. `app/join/actions.ts` (a player's own join and list) and `/t/[code]` (the
public live page) are unaffected.

### 6.2 Hardening: `requireHost` first in publish, unpublish and results

This is a separate commit in this branch, covering only these three functions and their tests.

**Publish and unpublish.**
- `unpublishTournamentDecklistsAction` read the link rows with the caller's client, then deleted the public copies
  with the admin client.
- `publishTournamentDecklistsAction` → `publishDecklists` had one gate, the user-scoped `tournaments.single()`. Past
  it, the action reads players' private decks with the admin client and writes public copies.
- Neither is reachable by a non-host today. The only SELECT policies on those tables show their rows to the host
  alone (§1), so a non-host reads nothing and the admin steps never run.

Both now call `requireHost(tournamentId)` first and return `{ success: false, error: "not_found" }` to anyone else.

**Rule:** `requireHost` must stay first in publish and unpublish, and should be present before any SELECT policy on
`tournaments` or `tournament_decklists` is ever widened. Otherwise a wider policy makes both actions exploitable.

**Results.** `setResultsPublishedAction` returned success to a non-host, because its update silently matched no rows.
It gets the same gate. `updateJoinSettingsAction` has the same silent success, but other work in progress is changing
it, so it is left alone.

### 6.3 `getSubmissionAction` (changed)

- `requireHost` becomes `tournamentAccess`.
- The event name and format read moves from the user client to the admin client. Under RLS the user client returns
  nothing to a judge, which would leave the PDF without its event name and on the Type 1 sheet.
- `submittedByUsername` is read only for the host. A judge gets null.
- The submission read already goes through the admin client filtered on both `tournament_id` and `participant_id`.

### 6.4 Why `loadTournamentDecklistsAction` is not reused

Its main read is a user-scoped `tournament_decklists` join to the live `decks` row. RLS empties it for a judge, and
it returns host-only fields (`deck_id`, the live deck's cover cards). A judge branch would be a second read path with
a different shape, inside a function the host page polls every 8 seconds before the start. A judge-shaped action is
smaller and returns less.

### 6.5 `app/tracker/tournaments/judge-actions.ts` (new)

This is a `"use server"` file that exports only the six actions. Every one returns its refusal, without throwing,
for arguments that are not strings or not UUIDs.

**`getJudgeViewAction(tournamentId)`** returns `{ success: true, view: JudgeView }` or `{ success: false, error }`.
After `tournamentAccess`, it makes three admin reads, each filtered on `tournament_id` (the tournament itself on
`id`):

1. `tournaments`: `name, category, deck_format, has_started, has_ended, current_round, n_rounds`.
2. `participants`: `id, name, dropped_out`.
3. `tournament_deck_submissions`: `participant_id, deck_snapshot, is_legal`. The server summarizes each snapshot into
   a deck name and a main-deck count, the same count `loadTournamentDecklistsAction` uses. The snapshot itself is
   never returned.

Players are sorted by name (`localeCompare`, sensitivity `base`), dropped players last. For a judge whose `accepted`
is false, the action then makes the acceptance stamp (§5 rule 3). If the stamp fails, the view is still returned, and
the next load tries again.

```ts
// lib/tournament/judges.ts (types)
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
  };
  players: JudgePlayer[];
}

export interface JudgePlayer {
  participantId: string;
  name: string;
  dropped: boolean;
  list: { deckName: string; mainCount: number; isLegal: boolean | null } | null;
}
```

The roster comes from `participants` and their submission rows, not from `tournament_decklists`, because the
submission is the record a judge checks. A link row without a snapshot shows a judge "No list". That covers events
from before 084 and an attach whose snapshot failed.

**`listJudgesAction(tournamentId)`** is host only. It returns `{ userId, username: string | null, isPlayer, accepted }[]`,
in the order the judges were added. `isPlayer` means a `participants` row in this tournament carries the judge's
`user_id`. It is computed on every load, so a judge who joins as a player after being added is marked too.

**`addJudgeAction(tournamentId, username, options?: { allowPlayer?: boolean })`** is host only. Steps:

1. Not the host: `not_found`.
2. Normalize the username (§6.6). Null: `user_not_found`.
3. Look up the profile. Miss: `user_not_found`.
4. The caller's own account: `is_host`.
5. Already a judge: success, nothing written.
6. 20 judges already in this event: `too_many_judges`. Other events' judges don't count. This is count-then-insert,
   so N adds running in parallel can each pass the check and exceed the cap by up to N-1. That is acceptable, since
   only the host can add; a trigger would be the strict version.
7. A participant in this event and `allowPlayer` not true: `{ success: false, error: "is_player", username }`.
   Nothing is inserted until the host confirms.
8. Upsert `{ tournament_id, user_id, added_by }` with `onConflict: "tournament_id,user_id", ignoreDuplicates: true`,
   then return `{ success: true, judge: { userId, username, isPlayer, accepted: false } }`.

**`removeJudgeAction(tournamentId, userId)`** is host only. It deletes filtered on both `tournament_id` and
`user_id`. Removing someone who isn't a judge succeeds.

**`listJudgingAction()`** reads the caller's own rows (`user_id = caller`, `accepted_at` not null), then those
tournaments. Each event comes back as `{ id, name, typeLabel, hasStarted, hasEnded, currentRound, nRounds }`, newest
event first. `typeLabel` is the category, or the format label when there is no category, as on the host's list.
Signed out, it returns an empty list. Each row is itself the judge proof.

**`leaveJudgingAction(tournamentId)`** deletes the caller's own row, filtered on `tournament_id` and `user_id =
caller`. Nobody agrees to be added, so the acceptance stamp and this action together keep an event a judge never
opened, or chose to leave, off their Tournaments page. Adding them again leaves it off until they open the link
again.

### 6.6 Username lookup

These are pure helpers in `lib/tournament/judges.ts`, with no runtime imports:

- `isUuid(value)`.
- `normalizeJudgeUsername(input)` trims the input and drops one leading `@`. It returns null if the input is not a
  string, or if the result is empty, longer than 40 characters, or has a character outside `[A-Za-z0-9_ .-]`.
  `setUsernameAction` allows 3 to 24 characters from `[A-Za-z0-9_-]`, and three older production usernames contain a
  space, so no real username is rejected. `%`, `*` and `\` never reach a query pattern.
- `usernameLikePattern(name)` escapes `_`, which eight production usernames contain. Unescaped, it matches any
  character.
- `pickProfileByUsername(name, rows)` returns the one row equal to `name` ignoring case, or null if there are none
  or several.

The query uses the **user** client, because profiles are readable by everyone: `profiles.select("id,
username").ilike("username", pattern).limit(2)`, then `pickProfileByUsername`. With `profiles_username_lower_key` at
most one row can match. The JavaScript pick is what makes the match exact, so a wildcard that slipped through could
only add candidates, never change the result. On a phone, the input has `autoCapitalize="none"`, `autoCorrect="off"`
and `spellCheck={false}`.

**Enumeration.** Everyone can already read `profiles` (policy "Public profiles are viewable by everyone.", qual
`true`), and community deck search already does a substring search on usernames. This action discloses nothing new,
and it adds nothing on its own:
- only the host can call it;
- it matches exactly, with no prefixes and no suggestions;
- it returns only the matched username, never an id, email or full name;
- every miss, unknown or malformed, gets the same `user_not_found`.

298 of 520 profiles have no username and can't be added until their owner sets one, so the not-found copy says so
(§7.1).

## 7. UI

All copy here is final. There is no new green: Add judge is an outline button, because the Settings tab's one green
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
Judges can open every player's submitted decklist, its deck check result and the PDF. They can't change
anything. They keep access until you remove them, including after the event ends.

[ Their site username          ] [ Add judge ]

@alice     Also playing                       Remove
@bob       Hasn't opened the link yet         Remove

Judge link                                    [ Copy link ]
Send this link to your judges. The event shows up in their Judging list once they open it.
Players who joined with an account are detected as playing. Players who joined without an account, or whose
names you typed in, are not.
```

| Element | Copy |
|---|---|
| Heading (`text-lg font-semibold`) | `Judges` |
| Description | `Judges can open every player's submitted decklist, its deck check result and the PDF. They can't change anything. They keep access until you remove them, including after the event ends.` |
| Input placeholder | `Their site username` (`autoCapitalize="none"`, `autoCorrect="off"`, `spellCheck={false}`) |
| Button | `Add judge`, `Adding…` while busy. Disabled while the input is empty or busy. |
| Loading | `Loading judges…` |
| Load failed | `Couldn't load judges.`, with a `Try again` button. Never shown as the empty state. |
| Empty list | `No judges yet.` |
| `user_not_found` | `No account has the username "{input}". Check the spelling with them. They may need to set a username first: My Decks asks for one when they make a deck public.` |
| `is_host` | `That's you. As the host you already see every list.` |
| `too_many_judges` | `An event can have up to 20 judges. Remove one to add another.` |
| `is_player` (amber, inline confirm) | `{username} is playing in this event. As a judge they would see their opponents' lists.`, with `Add anyway` (outline) and `Cancel` (text) |
| Any other error | `Couldn't add the judge. Try again.` |
| Added | `Added. Send them the judge link below.` |
| Row marker when `isPlayer` (small, amber) | `Also playing` |
| Row marker when not `accepted` (small, muted) | `Hasn't opened the link yet` |
| Row with no username | `Account without a username` |
| Remove | `Remove`, `Removing…` while busy. On failure: `Couldn't remove. Try again.` No confirmation, because adding them again undoes it. |
| Link row | `Judge link`, the path itself (muted, so it can be copied by hand if the clipboard is refused), and a `Copy link` button that reads `Copied` for 2 s. It copies `{origin}/tracker/tournaments/{id}/judge`. |
| Link note | `Send this link to your judges. The event shows up in their Judging list once they open it.` |
| Detection note | `Players who joined with an account are detected as playing. Players who joined without an account, or whose names you typed in, are not.` |

Messages sit under the input. Rows are hairline-divided, `@{username}` on the left. Every button is at least 44 px
tall on a phone (`min-h-11`).

The panel loads its list once, when the host page mounts. It is not keyed to the active tab: Flowbite renders hidden
tabs, so a tab key would re-read the judges on every tab change during a live event.

### 7.2 Judge page: `/tracker/tournaments/[id]/judge`

**`page.tsx`** (server) awaits `params` and renders `<JudgeView tournamentId={id} />`. Metadata title: `Judge view`.
Middleware already requires sign-in under `/tracker`, so a signed-out judge goes to sign-in and comes back through
`redirectTo`. `[id]/loading.tsx` covers the server render.

**`JudgeView.tsx`** (client) calls `getJudgeViewAction`:
- on mount;
- again whenever the tab becomes visible;
- on Refresh.

There is no interval polling. `SubmissionModal` loads through `next/dynamic`, as it does in `ParticipantTable`, so
the card catalog stays out of the page's static bundle.

The layout is phone first, with hairline rows and no card per player. The header matches the host page's: `text-xl
sm:text-2xl font-bold` with `TournamentName`. It is a sibling of that page, so it follows that page rather than the
Cinzel H1.

```
Tournaments › Dec 5 Regional Type 1                 breadcrumb
JUDGE VIEW                                          small-caps kicker
Dec 5, 2026 Regional Type 1 Tournament              H1
Round 3 of 6 · Limited
You can view every list. Only the host can change them.

[ Find a player                       ]
31 of 32 lists in · 2 flagged                Refresh

Alice Anderson
● Gideon's Army · 52 cards
Bob Brown
● Babylon Reborn · 56 cards · Flagged
Carl Cole
No list
Dana Dee  Dropped
● Seven Seals · 50 cards
```

- **Breadcrumb:** `Tournaments` links to `/tracker/tournaments`. The short event name (`shortTournamentName`) links to
  the host page only when `viewer === "host"`.
- **Status line:** `Not started`, `Round {n} of {N}` or `Ended`, then ` · {formatLabel}` when set. With no format, the
  line below it reads `This event has no deck format, so lists aren't checked.`
- **Read-only line:** `You can view every list. Only the host can change them.`
- **Order:** by name, dropped players last, as the server returns it.
- **Search:** placeholder `Find a player`. It filters by name as the judge types, using `nameMatches` from
  `liveRound.ts`, the live page's prefix match on any word. With no match: `No player matches "{q}".`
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
| Footer, `viewer === "judge"` | Text button `Stop judging this event`. It opens a `ConfirmationDialog`: title `Stop judging this event?`, description `It leaves your Judging list and you lose access to its decklists. The host can add you again.`, confirm `Stop judging`, cancel `Cancel`. On success it goes to `/tracker/tournaments`. On failure: `Couldn't stop judging. Try again.` |
| Footer, `viewer === "host"` | Link `Back to the host view`. |

### 7.3 `SubmissionModal`: `readOnly`

New optional prop `readOnly?: boolean`. When it is true:
- the `Edit list` button is not rendered;
- the provenance line drops its "by …" part and reads `Submitted {date}` or `Attached {date}`, since a judge gets no
  username.

Everything else stays: the list, grouping, verdict and issues, and the PDF button.

### 7.4 Judging list on `/tracker/tournaments`

`components/tournament/JudgingList.tsx` is mounted in `app/tracker/tournaments/page.tsx` between the header row and
the hosted list. It calls `listJudgingAction()` on mount and renders nothing while loading, when the list is empty,
or when the call fails. Most users judge nothing, so they see no change.

```
Judging
Dec 5 Regional Type 1        Type 1      Round 3 of 6
Dec 5 Regional Type 2        Type 2      Not started
```

- **Heading:** `Judging` (`text-lg font-semibold`).
- **Rows:** hairline rows like the hosted list. Each row links to `/tracker/tournaments/{id}/judge` and shows the
  `shortTournamentName`, a category chip and a status chip: `Not started`, `Round {n} of {N}` or `Ended`. There is no
  trash icon.
- **Shared styles:** `FORMAT_CHIP` and `STATUS_TONE` move out of the page into `components/tournament/eventChips.ts`.
  A page file can't export them, so both the page and `JudgingList` import them from there.
- **Which events:** accepted events only, all of them, newest first. People judge a few events a year.
- **Placement:** above the hosted list. A judge with no events of their own would otherwise read "No tournaments
  found." before the event they came for.

## 8. Lifecycle

| Moment | What the judge sees |
|---|---|
| Added, link not opened yet | Nothing on their Judging list. The link works; opening it stamps `accepted_at` and lists the event. |
| Added before any list is in | The roster with `No list` rows, or `No players yet.` Lists appear on refresh as players submit. |
| Host corrects a list | The corrected list, the next time the judge opens it. The modal reads the list each time it opens. |
| Event ended | The lists stay, and the status reads `Ended`. Access lasts until the host removes the judge. |
| Host removes the judge | Every request returns `not_found` from then on. The page shows "You can't view this event" at its next refresh: the tab becoming visible, or Refresh. That refresh also closes an open modal; until then, the modal keeps the list it already loaded. A PDF already made stays where the generator put it: a public `decklists` storage bucket address that is random and never expires, like every PDF the generator makes. Removal can't recall it. |
| Judge stops judging | The row is deleted. If the host adds them again, the event stays off their Judging list until they open the link again. |
| Event deleted, or judge's account deleted | The rows cascade. The same as a removal. |

## 9. Playing judges

Allowed, with consent from the host before access is granted. Small events have playing judges, and the host knows
their own event, so a hard block would make the feature useless to them. At the national event, each category is a
separate tournament, so someone who judges Type 1 and plays Type 2 isn't flagged.

`addJudgeAction` returns `is_player` without inserting, and the host must press "Add anyway". After that, the judge
stays marked `Also playing` for as long as it is true. That includes a judge who joins as a player after being
added.

Detection goes by account, and the panel says so in plain words. A player who joined as a guest, without an account,
and a player the host typed in by name have no `user_id`, so neither can be matched.

Rejected: hiding a playing judge's opponents' lists from them. It takes away half of what the judge is there for,
and every other list in the event is still visible.

## 10. Out of scope and later

- **Current-round tables on the judge page.** Each player's table this round would help a floor judge find a player.
  It means reading `matches` and `byes` for `current_round` and numbering them with `buildPairings` from
  `liveRound.ts`. That is a possible later step.
- **One judge for every category of an event.** The national event is one tournament per category, and each needs
  its own add. A later "Also add to the other categories" checkbox can build on this. A user-scoped read of
  `tournaments where listing_id = X` returns only the caller's own rows under RLS, which is the host proof for every
  sibling, and then it is one upsert per id, within the cap. For v1 the host adds the judge to each category.
- Co-hosting (§2).
- Sending a judge who opens the host URL to the judge page. They see "Tournament not found", as today. Other work is
  in progress on the host page, so it is left alone.
- Notifications, an access log, and judge notes on a list.

### 10.1 Known limits

- **The username prompt can say "available" and then refuse.** `checkUsernameAvailableAction` compares case exactly,
  so it calls a capital-letter variant of a taken name "available". Saving it then fails with "already taken",
  because of the new `lower(username)` index. Fixing the check belongs to the username prompt, not to this feature.
- **Some usernames can't be added as judges.** A username with an apostrophe, a non-ASCII character or any other
  character outside `[A-Za-z0-9_ .-]` fails `normalizeJudgeUsername`, so it can't be added. None exist today, but
  they can arise:
  - `setUsernameAction`, the username prompt, allows only `[A-Za-z0-9_-]`;
  - `updateAuthorProfileAction`, the article author-profile editor in `app/admin/posts/lib/authorProfile.ts`, accepts
    any characters up to 40, for anyone who can publish posts.

  Such an account would need a plain username before it could be added.
- **The test fake is looser than production in two ways.** `_fakeSupabase.ts` ignores `select` column lists, returning
  whole rows. It also lets any signed-in caller read `decks`, which production RLS limits by visibility. Neither can
  make a filter or access test pass wrongly, because those assert on rows and writes, but a test that depends on a
  column being left out of a select, or on deck visibility, would not catch a regression there.

## 11. Files

New:
- `supabase/migrations/136_tournament_judges.sql`. Written in this branch, not applied.
- `lib/tournament/access.ts`: `tournamentAccess`
- `lib/tournament/judges.ts`: the view types, `isUuid`, the username helpers, `orderJudgePlayers` and
  `rosterSummary` (pure, no runtime imports)
- `app/tracker/tournaments/judge-actions.ts`
- `app/tracker/tournaments/[id]/judge/page.tsx` and `JudgeView.tsx`
- `components/tournament/JudgesPanel.tsx`, `components/tournament/JudgingList.tsx` and
  `components/tournament/eventChips.ts`
- Tests:
  - `lib/tournament/__tests__/judges.test.ts`
  - `app/tracker/tournaments/__tests__/_fakeSupabase.ts`
  - `app/tracker/tournaments/__tests__/tournamentAccess.test.ts`
  - `app/tracker/tournaments/__tests__/judgeActions.test.ts`
  - `app/tracker/tournaments/__tests__/hostGates.test.ts`

Changed. The edits are small and local, because other work is in progress in `actions.ts` and on the host page:
- `app/tracker/tournaments/actions.ts`:
  - `getSubmissionAction` (§6.3);
  - the `requireHost` lines in `setResultsPublishedAction`, `publishTournamentDecklistsAction` and
    `unpublishTournamentDecklistsAction` (§6.2).
- `app/tracker/tournaments/__tests__/joinHostActions.test.ts`: the two `setResultsPublishedAction` tests now pass the
  host check.
- `components/ui/SubmissionModal.tsx`: `readOnly`.
- `components/ui/TournamentTabs.tsx`: one import and one line in the Settings tab.
- `app/tracker/tournaments/page.tsx`: the chip constants move out; one import and one line for `JudgingList`.
- `app/tracker/tournaments/[id]/__tests__/pageBundleNoCatalog.test.ts`: also traces the judge page. Its root now comes
  from the test file's own location instead of `process.cwd()`. Run from another checkout, it had been tracing that
  checkout's files.

The host page, `[id]/page.tsx`, is not touched.

## 12. Testing

### 12.1 Unit tests (node only; no network, no database)

Vitest here runs in node, with no DOM. The fake chain in `joinHostActions.test.ts` returns canned responses and
shares one node per table, so a test of a query's filters passes even with the filters removed.

The new tests use `_fakeSupabase.ts` instead: in-memory tables seeded per test, behind a user client and an admin
client that share them.
- It applies every filter (`eq`, `neq`, `is`, `in`, `ilike` with LIKE escapes, `not … is null`) to the seeded rows.
- It records every write.
- The user client applies production RLS as read on 2026-12-05:
  - tournament tables are visible only to the tournament's host;
  - `profiles` is readable by everyone;
  - `tournament_deck_submissions`, `tournament_judges` and `tournament_join_blocks` refuse with 42501.
- A table can be set to fail, to test error paths.

**`tournamentAccess.test.ts`**
- Signed out: null, with no reads.
- Not a UUID, or not a string: null, with no reads.
- Host: `host`, and `tournament_judges` is never read.
- Judge: `judge`, with `accepted` reflecting `accepted_at`.
- Judge of another tournament: null. The row is seeded for a different tournament, and the filters keep it out.
- Not a judge: null.
- The judge read errors: null.

**`judgeActions.test.ts`**
- Every new action, given non-string or non-UUID arguments, returns its refusal and doesn't throw.
- `getJudgeViewAction`:
  - Signed out, a non-judge, or another tournament's judge: `not_found`, with no read of participants or
    submissions.
  - A judge gets only this tournament's players, sorted with dropped players last, with summaries.
  - A JSON text scan of the payload finds no `cards`, `user_id`, `deck_id` or `host_id`.
  - The first load stamps `accepted_at` on only the caller's row in T, changing exactly one row. The seed holds a
    second unaccepted judge of T and the caller's own unaccepted row in another event, and both stay null, so
    removing either filter fails the test (checked). A later load writes nothing.
  - The host gets `viewer: "host"` and nothing is written.
- `getSubmissionAction`:
  - A judge gets the submission, with `eventName` and `eventFormat`, and `submittedByUsername: null`.
  - The host gets the username.
  - A non-judge gets `not_found`.
  - A judge of T asking for a participant seeded in another tournament: `not_found`.
- `addJudgeAction`:
  - A non-host (a judge included): `not_found`, with no insert.
  - A malformed or unknown name: `user_not_found`.
  - `@Alice ` finds `alice`.
  - `a_b` does not match a seeded `axb`.
  - The host's own account: `is_host`.
  - An existing judge: success, with no write.
  - The cap: with T at 19 and another event full at 20, an add succeeds. With T then at 20, the next add is refused
    with `too_many_judges` and nothing written.
  - A participant: `is_player` with nothing inserted, then success with `allowPlayer`.
  - The inserted row carries `added_by` and a null `accepted_at`.
- `removeJudgeAction`: a non-host or a judge deletes nothing. The host deletes only that judge's row in this
  tournament. A second judge of T, and the same judge's row in another event, both remain, so removing either filter
  fails the test (checked).
- `listJudgesAction`: a non-host gets `not_found`. It marks `isPlayer` and `accepted`.
- `listJudgingAction`: signed out, an empty list. Otherwise only the caller's accepted rows, newest event first.
- `leaveJudgingAction`: signed out, a refusal. Otherwise it deletes only the caller's row in T.
- **Regression net**, with an accepted judge as the caller:
  - `publishTournamentDecklistsAction`, `unpublishTournamentDecklistsAction`, `detachDeckFromParticipantAction` and
    `refreshFinalPlacesAction` make no admin write and change no row.
  - `recheckAllSubmissionsAction` and `deleteTournamentAction` return exactly `not_found`, and nothing is written.
  - `getJoinStatsAction` returns its refusal, `{ success: false, joined: 0, submitted: 0 }`.
  - `loadTournamentDecklistsAction` returns what any non-host gets, `{ success: true, decklists: [] }`, with no
    submission read.
  - `getSubmissionAction` serves the judge.

**`hostGates.test.ts`**
- `publishTournamentDecklistsAction`, `unpublishTournamentDecklistsAction` and `setResultsPublishedAction`, called by
  a non-host or signed out, return `not_found` and read nothing beyond the host check. This holds even when the link
  rows would be readable to the caller.
- The host still unpublishes: the copies are deleted and the flag is cleared.

**`lib/tournament/__tests__/judges.test.ts`** covers `isUuid`, normalizing, pattern escaping, the pick, ordering and
the summary.

**Bundle:** `pageBundleNoCatalog.test.ts` also traces `[id]/judge/page.tsx`.

### 12.2 Owed manual checks (not run)

The only database is production; `.env.local` points at it. These checks write to it, so they wait until 136 is
applied with the owner's OK. They need two accounts:

1. The host adds a judge on a phone. The keyboard doesn't capitalize, and a mixed-case entry still finds the account.
2. Adding an unknown username shows the My Decks hint.
3. Adding a participant shows the warning, and nothing is added until Add anyway.
4. Before the link is opened, the judge's Tournaments page has no Judging section and the panel row reads "Hasn't
   opened the link yet". After the copied link is opened, both change.
5. The judge page at 390×844: search, a list in the modal (no Edit list, no username), and the PDF.
6. The host removes the judge: the judge's next refresh shows "You can't view this event".
7. Stop judging: the event leaves the Judging list. A re-add doesn't list it until the link is opened again.
8. The Judges panel's load-failed state (offline) reads "Couldn't load judges.", not "No judges yet."
9. The host's Publish, Unpublish and results toggle still work after the hardening.
10. Safari on a real phone.
