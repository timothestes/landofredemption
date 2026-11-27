# Learn to Play: a guided first battle with Baboony Tim

Date: 2026-11-25
Status: approved and built; changed by Tim on 2026-11-26 (below)

## Changed after approval (2026-11-26)

Tim played the first build and asked for these. Where they disagree with the
rest of this document, they win; `app/learn/lessons/firstBattle/lesson.ts` is
the script as it stands.

- **A real game, not a short battle.** Eight cards in each opening hand, a real
  draw every turn, and special abilities. Sections 1 and 8 describe the earlier
  three-soul, two-card version. It first ran to five Lost Souls; on 2026-11-27
  Tim cut it to four to keep the first lesson short ("feel free to trim length
  of first lesson by going down to 3 or 4 lost souls"), and more lessons will
  follow. The hand limit, stalemates and an enhancement's ability (Ehud's
  Dagger) moved to lesson 2; the plan for it is in
  `2026-11-27-learn-lesson-2-handoff.md`.
- **Abilities are taught.** Pharaoh's Horsemen ("Draw 2 cards.") introduces a
  character's special ability; the learner carries it out by taking two cards
  from their own deck.
- **The cast.** Samson meets Goliath in the first blocked battle, with Strength,
  Come and Fight and Honey from a Lion. The learner plays gold Judges and pale
  green Egyptians; the opponent purple mighty men and black Philistines.
- **The mascot.** His name is written "BaboonyTim". Only the sitting figure
  from the `exp_*` folders is him; the rounder standing one is not used, and
  neither is the excited expression. He moves (bobs to the line, reacts,
  breathes) and his bubble and text are larger.
- **Also asked for:** a bubble that reads as speech, a sign that the opponent
  is "thinking" before it acts, and a reload that comes back to the same step
  instead of starting over (section 9 said a reload starts over).
- **2026-11-27: from the hand, the totals, the preview.** Tim's words: "help
  the lesson iterate that characters can block and attack from hand"; "for
  pointing out who is winning in battle, can we highlight the battle zone
  numbers?"; "if you are trying to reference a card, you should always try to
  highlight it in the preview pane". So Samson's first attack comes straight
  from the hand (the step that put him in the territory first is gone), Goliath
  blocks and Abishai attacks straight from the opponent's hand, and Tim says
  each time which it is. A line can point at the battle totals (target
  `battleTotals`), and every line about who is winning does. Any line that
  names a card shows it in the card preview (`Bubble.preview`, or the card it
  points at); a test holds every line to that.

## Why

The app has no resource for someone who has never played Redemption. There is
no `/learn` or how-to-play route, the Resources menu links only rule PDFs and
tournament forms, and `docs/roadmap.md` lists "Teaching new players how to
play" as a long-term goal. A new player who lands on the site today can build
a deck and join a table but has nothing that tells them what a turn is.

This adds one guided lesson. The learner plays a short, scripted battle on the
real play table, with a fixed set of teaching cards, against an opponent whose
moves are written in advance. Baboony Tim (Tim's mascot) talks them through
each step.

## Decisions Tim made

These are settled. Do not reopen them.

1. **Who it is for:** someone who has never played Redemption.
2. **Where it happens:** on the real play table, using the one-person table
   that Gauntlets (Deck Bracket) introduced, so the learner finishes knowing
   where things are in this app.
3. **No account needed.** A signed-out visitor can take the lesson.
4. **A small "lesson game" addition on the server**, not a zero-server-change
   layer and not a server-run opponent (see Approaches).
5. **Teaching cards are custom cards with art reused from existing printed
   cards**, preferring the earliest sets ("the older cards from the first sets
   that don't get a lot of love").
6. **The teacher is Baboony Tim**, animated from the frames in
   `tmp/baboony_tim/`.
7. **v1 is the scripted lesson only.** A free-playing opponent with its own
   deck is a later project.
8. **The teaching cards live in a Forge set called Beginnings** (added
   2026-11-26). The art is cut from the old printed cards, but each card is
   drawn fresh by the Forge templater, and Tim edits them in the Forge from
   then on. The lesson's images and card data are pulled from that set.
9. **No red and no evil gold in the beginner set** (added 2026-11-26). One
   deck is gold Judges on offence with black Philistines on defence. The other
   is David's mighty men on offence, printed purple instead of red, with
   Egyptians on defence, printed pale green instead of evil gold.

Everything else in this document is my call unless marked otherwise, and is
open to correction.

## Goals

- A visitor with no account can open `/learn`, start the lesson, and finish it
  in about 5 to 10 minutes on a desktop or a phone held sideways.
- By the end they have done, with their own hands on the real table: read a
  card, put a Hero in territory, made an unblocked rescue, blocked an attack,
  won a blocked rescue with an enhancement, lost a battle, and played a
  Dominant.
- The learner cannot get the lesson into a broken state. Anything off-script is
  either not possible or is put right by the lesson.
- The lesson's cards, deal, steps and Baboony Tim's lines live in data files
  that Tim can edit without touching the game server.
- Lesson games do not pile up on the game server.

## Non-goals

- An opponent that decides its own moves, or a lesson with the learner's own
  deck.
- More than one lesson. The data shape allows a second lesson; nothing else is
  built for it (no lesson picker, no progress map).
- Teaching the full rules: no artifacts, fortresses, sites, banding, set-aside,
  special-ability timing, Type 2 or Paragon.
- Rules enforcement on the play table in general. The table stays a sandbox
  outside lessons.
- Putting teaching cards in the card catalog, deck builder or search.
- Resuming a lesson after a page refresh (it restarts; see Lifetime).
- A real portrait-phone layout. The table already asks phones to rotate.
- Analytics on where learners drop off.
- Voice or sound for Baboony Tim.

## Anti-goals

These would make it a failure even if it works:

- A sign-in wall, or any step that asks for an account, before or during the
  lesson.
- A wall of text. Each speech bubble is one or two short sentences.
- A lesson that teaches a rule wrongly. Tim owns the rules wording (see Lesson
  content).
- The mascot covering the card the learner is being told to use.
- Gauntlets or ordinary games behaving differently because of this work.

## Approaches

Three ways to put the lesson on the Gauntlet table were considered.

1. **No server change.** Run on the existing one-person game exactly as it is.
   The script sorts cards into order after the server's shuffle and flips the
   board back after every turn change. Nothing to publish, but the learner sees
   cards rearrange at the start and the board flash to the far side each turn,
   and lesson games cannot be told apart from real ones for cleanup.
2. **A small lesson-game addition on the server. (Chosen.)** A new way to start
   a one-person game that deals cards in the written order, keeps the learner
   at the bottom all game, and marks the game as a lesson so it can be deleted
   when it ends. The opponent's moves still come from a script in the browser.
   One additive server publish; wording and steps change without a publish; and
   "a seat nobody sits in" is what a later free-playing opponent needs.
3. **The opponent's moves run on the server.** Survives a refresh, but every
   wording or step change needs a server publish, and pacing moves needs timer
   machinery (reducers cannot wait).

Tim picked 2.

Ruled out earlier: building on goldfish (it has one side of the table and no
battle zone) and a separate teaching board (it would not look like the real
table, and the later opponent would not reuse it).

## How the existing pieces work today

Facts the design relies on. Line numbers are as of `origin/main` at `6be6ce57`.

**One-person games (Deck Bracket).** `create_solo_game`
(`spacetimedb/src/index.ts:976`) inserts one `Game`, two `Player` rows with the
same identity, and a `SoloGame { gameId, activeSeat }` row. It skips the lobby,
the roll and the pregame. `findPlayerBySender` (`index.ts:177`) with
`pickSoloRow` (`spacetimedb/src/soloSeat.ts`) decides which seat a reducer acts
as: the card's owner, a named seat, or the "seat in hand" (`activeSeat`). The
spec is `docs/superpowers/specs/2026-10-21-deck-bracket-design.md`.

**Which seat each reducer acts as in a one-person game:**

| Reducer | Acts as |
|---|---|
| `move_card`, `move_cards_batch` | seat in hand; no owner or turn gate, and the card keeps its owner |
| `enter_battle` | the card's owner |
| `resolve_battle`, `end_battle`, `set_phase`, `end_turn` | whoever's turn it is |
| `surrender_soul` | Type 1: the defender |
| `rescue_lost_soul` | the seat that does not own the soul |
| `draw_card`, `draw_multiple` | seat in hand |

So a script can play the far seat's cards, enter them in battle, resolve
battles and end that seat's turn without ever changing the seat in hand.

**The turn flip.** `performTurnFlip` (`index.ts:3133`) sets `activeSeat` to the
seat whose turn it now is and draws 3 for that seat. On the client `myPlayer`
follows `activeSeat`, so the board redraws from the other side at every turn
change. `isMyTurn` is always true in a one-person game
(`app/play/hooks/useGameState.ts:377`), so End Turn is always live.

**The deal.** `insertCardsShuffleDraw` (`index.ts:470`) inserts cards from a
JSON array the client sends, shuffles the deck, and draws 8. The JSON carries
every field of the card (name, set, image file, type, brigade, strength,
toughness, alignment, identifier, ability text, reference). The server does not
look anything up, so a card that exists nowhere else works.

**Images.** `getCardImageUrl` (`app/shared/utils/cardImageUrl.ts:40`) returns a
`cardImgFile` that starts with `/` unchanged. The canvas, the preloader and the
loupe all go through it. A file under `public/` renders on the table.

**Battle maths** read strength, toughness, brigade and type from the card row
(`app/play/lib/battleMath.ts`). Characters are detected by a type containing
"hero" or "evil character"; Lost Souls by type `LS` or a name containing "lost
soul". Which side a card fights on is decided by where it sits: card centre at
or past 0.5 in the owner's own coordinates (`battleSideOf`).

**Signed-out visitors.** The middleware protects only `/tracker` and `/admin`.
`/play/[code]` has no auth check, and the game server connection is anonymous:
with no saved token the server mints an identity, which is stored in
`localStorage['spacetimedb_token']`
(`app/play/hooks/useSpacetimeConnection.ts`). `supabaseUserId` on a player row
is an unverified string. What stops a signed-out visitor today is the client:
`/play` shows a sign-in card, and `app/play/[code]/client.tsx` loads decks
through `loadDeckForGame` (`app/play/actions.ts:40`), which throws without a
user. The one-person path also requires bracket parameters
(`client.tsx:892-898`) and records a bracket result at game end.

**No limits on game creation.** No reducer rate-limits or caps games per
identity. Every play client subscribes to the unfiltered `Game` and `Player`
tables. `cleanup_stale_games` (`index.ts:2844`) runs hourly: a game with every
seat disconnected and 30 idle minutes becomes finished, and finished games are
deleted after 24 hours.

**The table has a dim-and-highlight mode** (`TargetCardOverlay`,
`getTargetingProps` at `MultiplayerCanvas.tsx:1736`), but it is started only
from inside the canvas and dimming does not stop a drag. Nothing outside the
canvas can ask where a card is on screen; the layout, the camera transform and
the card node refs (`cardNodeRefs`, around line 3129) are internal.

**Cross-zone card moves snap instantly** on the client (comment at
`MultiplayerCanvas.tsx:6495`). Draws animate.

**Undo** in multiplayer is a client-side stack (`useUndoStack.ts`).

## Design

### 1. What the learner sees

```
/learn
┌──────────────────────────────────────────────────────────┐
│  Learn to play                                           │
│  [Baboony Tim, sitting]    Never played Redemption?      │
│                            Play a short first battle.    │
│                            About 5 minutes. No account.  │
│                            [ Start the lesson ]          │
│                                                          │
│  Already know the game?  Rules (REG) · Deck building     │
└──────────────────────────────────────────────────────────┘

The lesson (the real play table)
┌──────────────────────────────────────────────────────────┐
│ turn bar                                    [Leave lesson]│
│ ┌───────────────────────────────┐                        │
│ │ (Tim)  This is your hand.     │   opponent's side      │
│ │        These are your cards.  │                        │
│ │                      [Next]   │                        │
│ └───────────────────────────────┘                        │
│                 battle zone (opens during a battle)      │
│   your territory          your Land of Bondage           │
│   ╔════════╗  the card or zone Tim is talking about      │
│   ║ hand   ║  is ringed; everything else is dimmed       │
│   ╚════════╝                                             │
└──────────────────────────────────────────────────────────┘
```

- **Entry.** A new public page at `/learn`. It is linked from the top nav
  ("Learn", with an icon, matching the other nav items), the footer's Learn
  column, and the sign-in card on `/play` ("New here? Learn to play first").
- **Start.** One button. No name, no deck choice, no format choice.
- **The lesson** is the real table with three differences: Baboony Tim's bubble
  is on screen; only what the current step calls for can be used; and the
  opponent plays by itself.
- **Leaving.** A "Leave lesson" control is always available. It ends the game
  and returns to `/learn`.
- **Finishing.** After the learner's third rescue the lesson shows its own
  completion screen, not the normal game-over overlay: a line from Tim, what
  they learned in four or five bullets, a note that real games go to five
  souls, and three next steps:
  1. Practise alone with a starter deck (`/goldfish`, which needs no account
     and already lists the two starter decks from `app/config/starterDecks.ts`).
  2. Read the rules (`DOCS.reg` from `lib/resources.ts`).
  3. Create an account to play other people (`/sign-up`).

  It also offers "Play the lesson again". Completion is remembered in
  `localStorage` (`learn:first-battle:done`) so `/learn` can show that the
  lesson is done. Nothing is stored on a server.

URL: prefer `/learn/first-battle` rendering the existing `GameClient` with a
generated game code. If `GameClient` turns out to depend on living at
`/play/<code>`, use `/play/<code>` for the lesson table instead; either is
acceptable.

### 2. Server: the lesson game

All changes are additive. Read `spacetimedb/CLAUDE.md` first and publish with
the `spacetimedb-deploy` skill. A branch push publishes the dev module; only a
merge to main publishes prod.

**New table `LessonGame { gameId: u64 (pk), learnerSeat: u64, lessonId: string }`.**
A separate table, like `SoloGame`, rather than new `Game` columns. A lesson
game also has a `SoloGame` row, so every existing one-person behaviour applies
unchanged, and `LessonGame` only adds the differences below.

**New reducer `create_lesson_game`.** Arguments: `code`, `lessonId`,
`displayNameLearner`, `displayNameOpponent`, `deckDataLearner`,
`deckDataOpponent`, `handSizeLearner`, `handSizeOpponent`, `firstSeat`. It does
what `create_solo_game` does, with these differences:

- **No shuffle.** Cards go into the deck in the order of the array (first
  element on top). The opening hand is the given hand size drawn from the top
  through the existing draw path, so Lost Souls still route to the Land of
  Bondage and are replaced, in a now-predictable way.
- The learner is seat 0 and the opponent seat 1. `supabaseUserId` and deck ids
  are empty strings. Format is `Type 1`. `isPublic` is false.
- Inserts `SoloGame { activeSeat: 0n }` and
  `LessonGame { learnerSeat: 0n, lessonId }`.
- **One lesson game per identity.** Before creating, delete every other lesson
  game the sender owns, with all of its rows.
- **Input caps**, because this is the first game-creating path offered to
  visitors with no account: `lessonId` at most 40 characters; each deck at most
  40 cards and at most 40 KB of JSON; hand sizes at most 16. Reject anything
  over.

This opens no new door on the server: `create_game` and `create_solo_game` are
already callable by an anonymous identity with unchecked deck data. What is new
is a signed-out path in the site's own UI, which is why the caps and the
cleanup are part of this work.

**Turn flip.** In a lesson game `performTurnFlip` leaves `activeSeat` on the
learner's seat. The 3-card draw for the new turn player still happens. Because
the board never flips, un-hinted reducers (a draw, a move's log identity) act
as the learner throughout, which is what the learner's own actions should do.

**Ending.** New reducer `end_lesson_game({ gameId })`: the sender must own the
game; it deletes the game and all of its rows at once. The client calls it
from the completion screen, from "Leave lesson", and on "Play the lesson
again".

The deletion in `cleanup_stale_games` (`index.ts:2904-2929`) is inline today
and does not remove `SoloGame` rows. Extract it into one helper, add `SoloGame`
and `LessonGame` to it, and use it from `end_lesson_game`, the
one-per-identity rule and the stale cleanup. A side effect is that finished
Gauntlet games stop leaving an orphan `SoloGame` row behind, which is wanted.

**Stale lesson games.** In `cleanup_stale_games`, a lesson game whose seats are
all disconnected and which has been idle 30 minutes is deleted outright,
instead of being marked finished and kept for 24 hours. The existing rule that
a game with a connected seat is never cleaned up (`index.ts:2879-2882`) stays:
a lesson left open in a tab is not deleted from under the learner.

**Unchanged:** the win check stays at five souls. The lesson ends at three on
the client and never reaches it.

**The opponent's draws.** The scripted seat only ever needs the automatic
3-card draw at its turn start in v1. If a later lesson needs the opponent to
draw at another time, `draw_card` would need a seat hint; that is not built
now.

**No draw on the first turn.** `finishPregame` (`index.ts:1428-1456`) draws
nothing; the only turn-start draw is in `performTurnFlip` (`index.ts:3165`).
The learner's opening hand must therefore hold everything turn 1 needs, and the
written deck orders count 3-card draws from turn 2 on.

**Phases.** Nothing on the server moves the phase by itself: a game starts in
`draw`, each turn flip resets to `draw`, and `enter_battle` opens the battle
zone without changing the phase. The lesson sets phases itself (section 5).

### 3. Client: hosting a lesson on the play page

`app/play/[code]/client.tsx` gains a `role: 'lesson'` alongside `'solo'`. The
`/learn` start button writes the session parameters (`stdb_game_params_<CODE>`)
with `role: 'lesson'`, a `lessonId`, and empty user fields, then opens the
table.

For a lesson, the client:

- Takes both decks and hand sizes from the bundled lesson data (section 5). It
  never calls `loadDeckForGame` or any bracket action.
- Creates the game with `createLessonGame`, and reuses the existing
  wait-for-`SoloGame` loader.
- Uses `/learn` wherever it would send the user to the `/play` lobby (back,
  not-found, return-to-lobby).
- Shows the lesson's completion screen in place of `GameOverOverlay` and the
  bracket overlay. No rematch, no Play Again from the normal overlay.
- Hides: the swap-seats pill and its `W` hotkey, the load-deck and reload-deck
  pickers, undo (button and Ctrl+Z), chat (already hidden in one-person
  games), and the Log tab. The log is hidden because `move_card` logs as the
  seat in hand, so every scripted opponent move would appear under the
  learner's name.
- Keeps the rotate-device prompt for phones held upright, unchanged.

`useGameState` subscribes to `LessonGame` and exposes `isLesson` and
`learnerSeat`. In a lesson `isMyTurn` is true only when it is the learner's
turn (it stays always-true for Gauntlets).

`MultiplayerCanvas`:

- **The far hand stays face-down.** The six places that pass `isSolo` as the
  "reveal everything" argument (`MultiplayerCanvas.tsx:1336, 1346, 6127, 9429,
  9725, 10763`) pass `isSolo && !isLesson` instead. Every other one-person
  behaviour (either seat may resolve a battle, no "waiting for opponent"
  toasts, no request prompts) stays keyed on `isSolo`.
- **The soul chooser shows only when the choice is the learner's.** In a
  one-person game the chooser is always shown to the human
  (`BattleResolutionUI.tsx:240`). In Type 1 the defender chooses which of their
  own souls to give up (`surrender_soul`, `index.ts:3925`). So in a lesson: when
  the learner wins, the script chooses for the opponent and the learner sees no
  chooser; when the learner loses, the learner gets the chooser.
- **A lesson gate** (new prop, absent outside lessons): the set of card ids the
  learner may pick up, the zones those cards may be dropped on, and the
  controls that are live. See section 4.
- **A way to ask where things are** (new imperative handle or callback):
  `getCardRect(cardInstanceId)` and `getZoneRect(zone, seat)` in page
  coordinates, plus a signal that fires when layout or camera changes so the
  overlay can re-measure. On touch the camera pans and zooms, so rects move.

Controls outside the canvas that the lesson needs to point at or enable (End
Turn, the phase control, Win Battle / Battle Lost, the soul chooser) get a
stable `data-lesson-target` attribute so the overlay can find them in the DOM.

### 4. Keeping the learner on track

**Default deny.** In a lesson every table input is off unless the current step
turns it on. This matters because one stray action breaks the script: a draw
from the deck changes the written card order.

Always on, in every step: reading a card (hover preview, loupe, double-click
or long-press zoom) and "Leave lesson".

Off unless a step allows it: picking up or tapping a card, dropping on a zone,
every context menu (card, deck, zone), multi-select, the toolbar actions (draw,
shuffle, dice), game hotkeys (including Enter for next phase and D for draw),
phase changes, End Turn, the battle buttons and the soul chooser.

A step that asks the learner to act names exactly what is allowed: which
card(s), which destination, or which control.

**When the learner tries something else:** nothing moves, and Tim says the
step's "not that one" line (question mood). Repeat attempts cycle through at
most two or three lines; no punishment, no counter.

**Safety net.** After every change the lesson compares the table with what the
step expects. If something off-script got through anyway (a card in a zone the
step did not allow), the lesson moves it back with the ordinary move reducers,
to the top of the deck if that is where it came from, and Tim says the same
line. The lesson must never be left waiting on a state the learner cannot
reach.

**The opponent's turn.** While the script is playing the far seat, nothing is
allowed except reading cards, unless the script has stopped to ask the learner
to block.

### 5. The lesson: data and runner

New code under `app/learn/`. Suggested layout (the builder may adjust):

```
app/learn/
  page.tsx                      the /learn page
  first-battle/page.tsx         hosts the table (see URL note in section 1)
  lessons/
    types.ts                    Lesson, LessonCard, Step
    firstBattle/
      cards.ts                  the teaching cards
      lesson.ts                 decks in dealt order, hand sizes, steps, lines
  runner/
    lessonRunner.ts             pure: (lesson, progress, table snapshot) → what to do next
    opponentDriver.ts           turns an opponent action into reducer calls
    useLessonRunner.ts          React glue
  components/
    BaboonyTim.tsx              the animated mascot
    TutorBubble.tsx             bubble, Next button, placement
    LessonHighlight.tsx         the ring and the dimming
    LessonComplete.tsx
```

**A lesson is data:** an id, the teaching cards, each seat's deck in dealt
order, each seat's opening hand size, and an ordered list of steps.

**Card references.** Steps refer to a card as (seat, card name). Every card in
one seat's deck must therefore have a name unique within that deck, including
each Lost Soul. At run time the runner maps (seat, name) to the live card row.
Do not rely on row ids for order; auto-increment ids are not sequential.

**Step kinds:**

| Kind | What it does | Moves on when |
|---|---|---|
| `say` | Tim speaks one or more bubbles, each with a mood and optionally a thing to point at (a card, a zone, a control) | the learner taps Next on the last bubble |
| `do` | Tim gives an instruction; the step names what is allowed and what it expects | the table matches the expectation |
| `opponent` | The script plays a list of opponent actions with a pause between them; Tim may narrate | the last action has been applied |
| `complete` | Shows the completion screen | n/a |

**Expectations are read from the table's state**, not from the action log: a
named card is in a named zone, a card is in battle on a given side, the phase
is X, it is seat N's turn, the battle state is active / awaiting a soul /
over, a seat has N souls in its Land of Redemption.

**Opponent actions** are a small vocabulary: play a card to territory, attack
with a Hero, block with an Evil Character, play an enhancement on a character,
discard a defeated character, claim or concede the battle, choose a soul to
give up, set the phase, end the turn.
`opponentDriver` turns each into the existing reducer calls.

**Phases are set by the lesson, not by the learner.** So that the turn bar
tells the truth, the lesson moves the phase as the turn goes (to Preparation
when a character is placed, to Battle when a rescue starts, and so on), on both
seats' turns; `set_phase` acts as whoever's turn it is, so the runner can call
it for either. Tim points at the bar once and says a turn moves through phases.
The learner is not asked to click through them in this lesson.

**Defeated characters are discarded by hand, each side its own.** The table
does not do it: after a battle `runBattleAutoReturn` sends every character back
to territory and discards only enhancements and Dominants
(`index.ts:3269-3279`). The script discards the opponent's defeated characters.
When the learner's own character is defeated (turn 4), discarding it is a `do`
step, because that is what a real game on this table asks of them.

Driver requirements:

- Await each reducer call before the next; the promise resolves after the
  client cache has applied it.
- Pause between actions so the learner can follow (start at about 900 ms and
  tune by eye; cross-zone moves snap instantly, so the pause is the only
  pacing).
- Always pass explicit coordinates. An empty position renders at the left
  edge, and a card entering battle must land on its owner's half or the battle
  maths put it on the wrong side.
- A rejected call must stop the script with a visible "Something went wrong.
  Restart the lesson" state, not leave the learner waiting.

Keep `opponentDriver` free of any knowledge of steps or of Baboony Tim. It is
the one piece a later free-playing opponent would reuse: something else would
decide the action, and the driver would carry it out.

**The runner is pure.** `lessonRunner.ts` takes the lesson, the progress (step
index, bubble index) and a plain snapshot of the table, and returns what should
happen: what Tim says, what is highlighted, what the gate allows, which
opponent action to run next, whether to advance or repair. No React, no
network. The repo's vitest runs in node with no DOM, so this is where the logic
tests live.

### 6. Baboony Tim on screen

**The art.** `tmp/baboony_tim/` holds 33 PNGs, 1000 or 2000 px square, about
11 MB in total. The folder is git-ignored, so it is not in any worktree; the
files are in Tim's main checkout at
`/Users/timestes/projects/redemption-tournament-tracker/tmp/baboony_tim/`.

| Set | Frames | Use |
|---|---|---|
| `exp_excited` | eyes open/closed × mouth open/closed | default talking face; praise; the `/learn` page and the completion screen |
| `exp_question` | all four (hand on chin) | asking the learner to do something; "not that one" |
| `exp_suprised` | all four | the opponent blocks or attacks |
| `exp_sad` | all four | a lost battle |
| `exp_angry` | all four | not used in v1 |
| `exp_happy` | `Closed1`, `Closed2`, `Open2` (three frames, no clear talking pair) | idle between bubbles |
| `Pointing.png` | one pose | when a bubble points at something |
| `just face with open/closed mouth.png` | two frames, head only | the compact avatar on a phone |
| `SeeNoEvil.png`, `smirk.png`, `no glasses.png` | one pose each | not used in v1 |

A small script converts the frames the lesson uses to WebP at display size
(512 px for full-body, 256 px for the head) under `public/learn/baboony-tim/`,
with tidy lowercase names (and the "suprised" spelling fixed). Only the
converted files are committed, not the 11 MB of originals. All frames a lesson
uses are preloaded before the first bubble so a mood change never flashes.

**Animation is frame swapping,** no new library:

- While a bubble's text is appearing, alternate the mood's mouth-open and
  mouth-closed frames a few times a second. Stop on mouth-closed when the text
  is fully shown.
- Blink: swap to the eyes-closed frame for about 120 ms at a random interval of
  3 to 6 seconds.
- A mood change is a hard cut.
- With `prefers-reduced-motion`, show the text at once and hold a single frame:
  no mouth movement, no blinking.

**The bubble.** A DOM overlay above the canvas, styled with the play table's
own tokens (`prompt_context/goldfish_design_system.md`), not the public site's.
One or two short sentences, a Next button on `say` steps, no Next on `do` steps
(the action is the way forward). The bubble is the lesson, so it is never
hidden, but it must never cover the thing it is pointing at, the learner's
hand, or the open battle zone: it moves to the opposite side when its target is
underneath it. On a phone it uses the head-only avatar and sits in the upper
left under the turn bar, the least contested area of the touch layout (the top
right holds the touch controls, the bottom left the toolbar, the centre the
toasts).

**Pointing.** The target gets a ring and everything else on the table dims.
The ring follows its target when the layout or camera moves. If the target is
off screen on a phone, pan the camera to it first.

### 7. The teaching cards

> **Superseded in part on 2026-11-26** by decisions 8 and 9. What was built:
> the cards are a private Forge set, **Beginnings** (24 cards), owned by the
> `baboonytim` account. `scripts/learn/beginnings/seed.ts` created it from
> `cards.json` (source scan, crop and fields per card) and is not needed again;
> the Forge copy is the one that counts. `make pull-beginnings`
> (`scripts/learn/beginnings/pull.ts`) reads the set's working copies, draws
> each card with the Forge renderer (or uses a finished image if one was
> uploaded in the Studio), and writes `public/learn/cards/<key>.jpg` (500×700)
> and `app/learn/lessons/beginnings.generated.json`. Run it after editing the
> set and commit the result. Each card also carries the whole original picture
> as its image to crop from in the Studio. The soft-art risk below turned out
> as predicted: fine at table size, visibly soft at full size; a better scan
> can be dropped onto a card in the Studio at any time. The rest of this
> section is the original plan, kept for the reasoning.

**What they are.** About a dozen custom cards. Each has a name, type, brigade,
strength/toughness, alignment, a scripture reference, and either no ability
text or one short line. They exist only in the lesson data: not in
`lib/cards/generated/`, not in search, not in the deck builder.

**Where the art comes from.** The original 1995 set, which the card data calls
`Main` (149 cards: 25 Heroes, 25 Evil Characters, 68 good and 26 evil
enhancements, 5 Lost Souls). It suits the lesson unusually well: every Hero and
every Evil Character but one (Delilah) is a plain character with no ability,
and most enhancements are just numbers. If the lesson needs something the set lacks (it
has no Dominant in the card data), take the earliest printing available; for
Son of God the community artist sheet (`scripts/data/card-artists-sheet.json`)
lists the original A/B deck printing by Michael Carroll.

**How a card image is made.** A build script, run by hand and its output
committed:

1. Read `app/learn/lessons/firstBattle/cards.ts`. Each card names its source
   printing (the catalog `imgFile`) and a crop rectangle for the art.
2. Fetch the source scan from the public card-image store and crop the art.
3. Render the finished card with the Forge renderer
   (`renderCardImage` in `app/forge/lib/renderCard.ts`), supplying the cropped
   art through its `readArt` hook. `scripts/forge-print-parity/render.ts` is a
   working example of driving that renderer from a script and of supplying the
   licensed title and stat fonts from a local folder. It passes no art
   (`readArt` returns null there), so supplying art through the hook is new.
4. Write `public/learn/cards/<key>.jpg`. The lesson's `cardImgFile` is
   `/learn/cards/<key>.jpg`.

Add a `make` target for it. Carry the source card's artist onto the teaching
card's credit line (`CardData.artist` has it for the whole `Main` set).

**Risk to check first.** The card-image store holds scans at 345×495, so a
cropped art box is roughly 290 px wide and gets enlarged in a 750×1050 render.
On the table a card is shown at about that source size, so it should look no
softer than the original scan does today, but the crisp new frame around a soft
picture may look wrong. Render one card before doing anything else in this
section and show it to Tim. If it is not good enough, the fallback is Tim's
call: supply larger scans of the dozen source cards, or use the original scans
whole as the teaching cards.

**Names.** A teaching card may share its source card's name (a teaching
"Gideon" with Gideon's art). Two things key on a card's name, so both need a
test: no teaching card name may have right-click abilities registered
(`getAbilitiesForCard` in `lib/cards/cardAbilities.ts` must return none), and
`cardSet` is `Lesson` so nothing mistakes it for a real printing.

### 8. Lesson content: the first battle

This is a **draft**. Tim owns the final script, the rules wording and the cast,
and changing any of it is an edit to `lesson.ts` and `cards.ts`. Numbers are
chosen so that every battle has a clear winner by the numbers; avoid ties
(mutual destruction and stalemate are not taught in v1).

Rules the lesson states, each of which Tim should confirm as worded:

- You win by rescuing Lost Souls. A real game goes to five; this lesson stops
  at three.
- Lost Souls you draw go to your Land of Bondage, and you draw again to replace
  them. Those are the souls your opponent is trying to rescue.
- You draw three cards at the start of your turn (not on the very first turn
  of the game, which is how this table deals).
- A turn moves through phases, shown in the bar at the top.
- A Hero makes a rescue attempt. The other player may block with an Evil
  Character.
- The first number is strength, the second is toughness. A character is
  defeated when the strength against it is equal to or more than its toughness.
- A defeated character goes to its owner's discard pile, and its owner puts it
  there.
- An enhancement adds its numbers to a character of the same brigade (colour).
- The player who is losing may play next.
- If the Hero is not blocked, or wins, a Lost Soul is rescued. The player
  losing the soul chooses which one to give up (this table's Type 1 rule).
- A Dominant can be played at any time.

Cast, as recast on 2026-11-26 (decision 9). Every number is the printed one;
what is custom is the brigade, marked. The beats below were written for the
first draft cast: read Othniel for Silas, Philistine Shield Bearer for Ahab,
Abishai for the 8/8 Hero and Pharaoh for Jezebel.

| Seat | Card | Type | Brigade | Numbers |
|---|---|---|---|---|
| Learner | Othniel | Hero | Gold | 4/4 |
| Learner | Strength | Good enhancement | Gold (printed blue) | 3/3 |
| Learner | Philistine Shield Bearer (the printed Philistine Armor Bearer, renamed because that name has right-click abilities on the table) | Evil Character | Black | 6/6 |
| Learner | Son of God | Dominant | n/a | "Rescue any Lost Soul in play." |
| Learner | three Lost Souls | Lost Soul | n/a | n/a |
| Learner, filler | Samuel 4/4, Gideon 6/6, Samson 6/6, Dedication of Samuel 2/2 | Hero / good enhancement | Gold | as shown |
| Learner, filler | Goliath 10/10, Goliath's Spear 2/1 | Evil Character / evil enhancement | Black | as shown |
| Opponent | Asahel | Hero | Purple (printed red) | 4/4 |
| Opponent | Abishai | Hero | Purple (printed red) | 8/8 |
| Opponent | Pharaoh | Evil Character | Pale Green (printed evil gold) | 6/6 |
| Opponent | three Lost Souls | Lost Soul | n/a | n/a |
| Opponent, filler | Joab 6/6, Jonathan 6/6, Bravery of David 2/2, Loyalty of Jonathan 2/2 | Hero / good enhancement | Purple (Joab and Bravery of David printed red) | as shown |
| Opponent, filler | Taskmaster 6/6, Lance 2/2 | Evil Character / evil enhancement | Pale Green (Taskmaster printed evil gold) | as shown |

The five Lost Souls are named for what their picture shows: Prisoner, Shut
Door, Captive, Widow, Lost Boy. Deborah was left out only because a modern
card with that exact name has right-click abilities on the table; so were
Hannah, Faith and Hope.

Each deck also needs a few plain filler cards behind these so the 3-card draws
never run the deck out. The opening hand is small (only what the first turn
needs), not the real game's eight; Tim says so once.

Draft beats:

| Turn | What happens | What it teaches |
|---|---|---|
| Start | Tim introduces the goal and points at the hand, the deck, the territory, both Lands of Bondage (souls already there from the deal) | The table; Lost Souls |
| 1, learner | Read Silas. Put Silas in territory. Start a rescue with Silas. The opponent has no Evil Character, so it is unblocked. Claim the win; the opponent gives up a soul, which lands in the learner's Land of Redemption. End the turn. | Reading a card; a Hero; the phase bar; an unblocked rescue; the Land of Redemption; ending a turn |
| 2, opponent | The opponent plays Asahel and attacks. Tim stops and asks the learner to block with Ahab. 6/6 beats 4/4. The opponent discards Asahel and ends its turn. | You hold evil cards too; blocking; reading the numbers |
| 3, learner | Attack with Silas. The opponent blocks with Jezebel, 6/6. Silas is losing, so it is the learner's play: Strength makes him 7/7. Claim the win; the opponent discards Jezebel and gives up a second soul. End the turn. | A blocked rescue; who plays next; matching brigade; enhancements |
| 4, opponent | The opponent attacks with its 8/8 Hero. Ahab blocks and loses; the learner has no evil enhancement. The learner discards Ahab, concedes, and chooses which of their own souls to give up. | Losing a battle; discarding your own defeated character; choosing the soul; the opponent is racing you |
| 5, learner | The learner has drawn Son of God. Tim explains Dominants. Play it; take the third soul. | Dominants |
| End | Completion screen | n/a |

Tim's voice: friendly, plain, brief. One or two short sentences per bubble.
For example: "This is your hand. Only you can see it." / "Silas is a Hero.
Heroes rescue Lost Souls." / "Not that one. Pick up Silas." Instructions name
the outcome, not the gesture ("Put Silas into battle", not "drag"), because on
a phone the table uses tap-then-choose instead of dragging.

### 9. Lifetime and failure

- **One sitting.** A lesson lives while its tab is open. A refresh, or coming
  back later, starts the lesson again from the beginning with a fresh game;
  the old one is deleted by the one-per-identity rule.
- **Game server unreachable or the create call rejected:** `/learn` and the
  table show a plain "The lesson can't start right now. Try again" state with a
  retry. No sign-in prompt, no lobby link.
- **A scripted call rejected mid-lesson:** stop, say so, offer Restart.
- **The learner closes the tab:** the game is deleted once it has been idle 30
  minutes. A lesson left open in a tab stays as it is.

## Constraints

- Follow `spacetimedb/CLAUDE.md` for all module code. New tables are additive;
  if any existing table needs a column, append it at the end.
- Gauntlets and ordinary games must be untouched: every new behaviour is behind
  the presence of a `LessonGame` row or the lesson gate prop.
- The play table has its own design system
  (`prompt_context/goldfish_design_system.md`); the `/learn` page follows the
  public site's (`prompt_context/design_system.md`, green only as the action
  accent, no focus rings, nav items keep their icons).
- The nav link to the lesson must not prefetch the play table's bundle
  (`prefetch={false}`), the same precaution the deck builder link needs.
- Konva fires `tap`, not `click`, on touch. Sweep every control the lesson
  enables in both input modes.
- Work in a git worktree off `origin/main`, per the repo's `CLAUDE.md`.

## Testing

- **Runner (vitest, node):** stepping through `say`, `do` and `opponent` steps;
  an expectation met; an off-script change producing a repair; a rejected
  opponent action producing the stopped state.
- **Lesson data (vitest):** every step's card reference resolves to a card in
  that seat's deck; names are unique per seat; no teaching card name has
  registered abilities; every `do` step allows at least one thing; every
  teaching card's image file exists under `public/learn/cards/`.
- **Whole script (vitest):** play the first-battle lesson from start to finish
  against a simple in-memory model of the table (zones, turn, battle state,
  the 3-card draw), performing each expected learner action, and assert it
  reaches `complete` with three souls. This is what catches a deck order that
  does not match the steps.
- **Server:** follow the Deck Bracket work's pattern (pure helpers with tests,
  as `soloSeat.ts` has). Cover: cards land in written order; the turn flip
  leaves the seat in hand alone in a lesson and still swaps it in a Gauntlet;
  one lesson game per identity; the input caps; `end_lesson_game` leaves no
  rows behind.
- **End to end:** signed out, on the dev module, run the whole lesson in a
  desktop browser and in phone-landscape emulation, doing each step as a
  learner would, and try at least one off-script action per `do` step. See the
  `verify` skill and the multiplayer Konva driving notes for how this table is
  driven.
- **Regression:** start and play a turn of a Gauntlet game and of an ordinary
  two-player game after the module change.

## Left to the builder

- Exact names and shapes of props, handles and step fields.
- Where the lesson gate is enforced inside `MultiplayerCanvas` and its sibling
  components, as long as the result is default-deny.
- Bubble placement details and breakpoints, within the rules in section 6.
- Pause lengths, typing speed, blink timing.
- Whether `/learn/first-battle` or `/play/<code>` hosts the table.
- The crop rectangle for each source card.
- How the build scripts get the licensed card fonts (a local folder, as the
  print-parity script does, or the private store).
- A dev-only way to skip to a step, if it helps testing.

## What this leaves for later

- **A free-playing opponent.** v1 leaves three things it would build on: a seat
  that no person occupies and that never becomes the seat in hand, a driver
  that carries out opponent actions through the ordinary reducers, and a
  signed-out way onto the table. It would still need something that decides
  moves, and the table would need to know enough rules to offer legal ones.
- More lessons (artifacts, sites, banding, deck building).
- Resuming a lesson after a refresh.
- Completion tracking for signed-in users.
