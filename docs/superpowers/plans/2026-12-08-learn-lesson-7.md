# Learn to Play Lesson 7 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build lesson 7, "Fortresses, Artifacts and the Reserve": a scripted five-turn game to five Lost Souls, with the engine pieces it needs (two card types, a Reserve per seat, face-down cards and a flip, a one-phase step) and the server change that stops a lesson game ending at five souls.

**Architecture:** A lesson is plain data (`app/learn/lessons/<name>/lesson.ts`) run by a pure runner (`app/learn/runner/`) against a table model in tests and, through a gate (`app/play/lesson/`), against a real SpacetimeDB game in the browser. Every engine addition is an optional field or a new union member, so lessons 1 to 6 are untouched. Abilities are never run by the table: the learner or the script acts each one out with ordinary moves.

**Tech Stack:** TypeScript, Next.js 15, vitest (node, no DOM; only `*.test.ts` runs), SpacetimeDB module in `spacetimedb/src`.

**Spec:** `docs/superpowers/specs/2026-12-08-learn-lesson-7-design.md`. Read it before any task. Lesson 6 is the model for everything not said here: `app/learn/lessons/protect/lesson.ts` and its two tests.

## Global Constraints

- Work only in `/Users/timestes/projects/rtt-lesson7` (branch `feat/learn-lesson-7`), with absolute paths. Never touch `/Users/timestes/projects/redemption-tournament-tracker`.
- One job per Bash call, short, literal absolute paths. Write scripts with the Write tool, never heredocs. No `git add -A` / `git add .`: add the files you changed by name.
- Tests: `npx vitest run <paths>` from the worktree root. Types: `npx tsc --noEmit`. Never run `npm run build`.
- Lessons 1 to 6 must not change behaviour. Their tests pass untouched, except a whitelist a task names.
- Read `spacetimedb/CLAUDE.md` before editing anything under `spacetimedb/`.
- BaboonyTim's lines (spec "Draft lines" and lesson 6's rules): a friend talking, contractions; at most two sentences and 125 characters; names the outcome, not the gesture; never "immune" or "ignore" (protect / withdraw); never "held him"; attack steps say "Put one of your Heroes into battle to attack."; a line naming a card shows it; every `notThatOne` line repeats the whole instruction. Tim's own lines go in word for word.
- No card ability is registered in `lib/cards/cardAbilities.ts` or `spacetimedb/src/cardAbilities.ts`. `LESSON_ABILITY_CARDS` is not changed. ("Storehouse", "Wool Fleece", "Philistine Outpost", "Altar of Dagon" are real catalog names.)
- Commit after each task, message `feat(learn): <what>`, ending with the line `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`. Do not push.

## Review Focus

1. A page reload in the middle of the lesson with an Artifact face down or face up: the lesson comes back on the same step and the flip is not repeated (a flip is a toggle on the server). Pinned in Task 2.
2. The learner turns an Artifact over, or takes a Reserve card, on a step that does not allow it: nothing changes on the table and BaboonyTim gives that step's line. Pinned in Tasks 2 and 5.
3. A lesson game reaching five souls: the game stays in play, the script's later actions run, and a reload finds the game. An ordinary game still ends at five. Pinned in Task 4 and walked in Task 8.
4. The learner jumps the phase bar past Upkeep or Preparation before the turn's set-up: refused with the step's line. Pinned in Task 3.
5. Lessons 1 to 6 after the engine changes: every existing test passes, and a fixture snapshot with no `isFlipped` field still reads as face up. Pinned in Tasks 1 and 2.

---

### Task 1: Card types and a Reserve for each seat

**Files:**
- Modify: `app/learn/lessons/types.ts` (`LessonCardType` :52, `LessonZone` :9-16, `LessonSeat` :535-541)
- Modify: `app/learn/lessons/cards.ts` (`toDeckCard` :214-229, `toDeckData` :235-237)
- Modify: `app/play/lesson/lessonHost.ts` (`getLessonSetup` :43-58)
- Create: `app/learn/runner/seatCards.ts`
- Modify: `app/learn/runner/tableModel.ts` (the deal :138-158), `app/learn/runner/lessonRunner.ts` (`isBattleWinning` :374-400, `isCharacter` :742-745, dealt check :1189)
- Modify: `app/learn/lessons/__tests__/cards.test.ts` (type whitelist :55-60)
- Test: `app/learn/runner/__tests__/reserve.test.ts`

**Interfaces:**
- Produces: `LessonCardType` gains `'Artifact' | 'Fortress'`. `LessonZone` gains `'reserve'`. `LessonSeat.reserve?: LessonCard[]`.
- Produces: `seatCards(seat: LessonSeat): LessonCard[]` in `seatCards.ts`, deck then reserve. Every runner look-up that read `seats[n].deck` for a card's type, numbers or "was it dealt" reads `seatCards` instead. `scriptAt`'s deck bookkeeping keeps reading `deck` only.
- Produces: `toDeckCard(card: LessonCard, isReserve = false)`, `toDeckData(deck: LessonCard[], reserve: LessonCard[] = []): string`, Reserve cards after the deck with `isReserve: true`. `getLessonSetup` passes each seat's `reserve`.
- Table model: a seat's `reserve` cards start in zone `'reserve'` owned by that seat, are never drawn, and can be moved out and back with `moveCard`.

- [ ] **Step 1: Write `reserve.test.ts`** with a two-seat fixture lesson (learner `reserve: [A, B]`, opponent `reserve: [C]`). Tests:
  - `deals a seat's Reserve into zone 'reserve' and never draws it`: after `createTableModel`, A, B, C are in `'reserve'`; after three `endTurn`s none is in hand.
  - `toDeckData marks Reserve cards`: parsed JSON has `isReserve: true` exactly on the reserve entries, listed after the deck.
  - `a Reserve card can be an allowed move to hand, and a stray one goes back`: a do step allowing A `reserve → hand` is met when moved; moving B instead is returned to `'reserve'` by the stray-card repair.
  - `a Hero in the Reserve counts as a character and has its numbers`: after it is moved to hand and into battle, `battleWinning` reads its strength.
  - `a lesson with no reserve field is unchanged`: `seatCards` equals `deck`.
- [ ] **Step 2: Run** `npx vitest run app/learn/runner/__tests__/reserve.test.ts`. Expected: FAIL (no `reserve` on `LessonSeat`).
- [ ] **Step 3: Implement** the interfaces above. Add `'Artifact'`, `'Fortress'` to the whitelist in `cards.test.ts`.
- [ ] **Step 4: Run** `npx vitest run app/learn app/play/lesson` and `npx tsc --noEmit`. Expected: all pass.
- [ ] **Step 5: Commit.**

### Task 2: Face-down cards and a flip

**Files:**
- Modify: `app/learn/lessons/types.ts` (`Expectation` :186-224, `LessonMenuItem` :242, `OpponentAction` :288-387, `TableCard` :586-614)
- Modify: `app/learn/runner/tableModel.ts`, `app/learn/runner/opponentDriver.ts` (`LessonReducers` :26-59, `planAction` :137-199), `app/learn/runner/lessonRunner.ts` (`isMet` :402-446, `buildGate` :1038-1089, `resolveAction` / `isApplied` :830-1007), `app/learn/runner/useLessonRunner.ts` (`actAsLearner` :95-145), `app/learn/runner/__tests__/playLesson.ts` (`learnerActs` :130-141)
- Modify: `app/play/lesson/lessonTable.ts` (`CardRowLike` :55-71, `readLessonTable`), `app/play/lesson/lessonGate.ts` (`judgeGatedCall`), `app/play/lesson/LessonLayer.tsx` (`LessonTableActions` :72-110), `app/play/[code]/client.tsx` (`lessonActions` :764-815)
- Modify: `app/shared/components/CardContextMenu.tsx` (flip button :844-851)
- Test: `app/learn/runner/__tests__/flip.test.ts`; add cases to `app/play/lesson/__tests__/lessonGate.test.ts` and `lessonTable.test.ts`

**Interfaces:**
- Consumes: Task 1's `'Artifact'` type and `seatCards`.
- Produces: `TableCard.isFlipped?: boolean` (absent means face up). `readLessonTable` copies the row's `isFlipped`.
- Produces: `Expectation` member `{ type: 'faceDown'; card: CardRef; down: boolean }`.
- Produces: `LessonMenuItem` member `'flip'`. An `AllowedMenuItem` with `item: 'flip'` opens that card's menu with only the flip button live (`data-lesson-item` on it, as the other three items have).
- Produces: `OpponentAction` member `{ type: 'flip'; card: CardRef; faceDown: boolean }`. It names the wanted state, so it is applied when the snapshot already shows that state and is never sent twice.
- Produces: `LessonReducers.flipCard(cardId)` (same id type as `setNote`), wired in `client.tsx` to `conn.reducers.flipCard({ gameId, cardInstanceId })`.
- Gate: a `flipCard` call passes only when the gate's menus hold `'flip'` for that card; otherwise it is refused as that card (`{ kind: 'card', cardId }`), so a `notThisCard` line can answer.
- Table model rule, mirroring the server (`spacetimedb/src/index.ts:4354` plus Task 4): a card entering a deck is face down; a card leaving a deck or Reserve is face up; **an `'Artifact'` moved from hand to territory lands face down**; otherwise the flag is kept. Reserve cards start face down.

- [ ] **Step 1: Write `flip.test.ts`.** Tests:
  - `an Artifact played from hand to territory lands face down; a Fortress and a Hero land face up`.
  - `a flip menu step is met when the card is face up`: do step `allow: { menu: [{ card: ark, from: territory, item: 'flip' }] }`, `expect: [{ type: 'faceDown', card: ark, down: false }]`; `playLesson` gets through it.
  - `a flip on a card the step does not allow is refused` (gate test): `judgeGatedCall(gate, 'flipCard', [cardId], view)` denies with `kind: 'card'`.
  - `the script's flip is applied once`: an opponent step `{ type: 'flip', card: altar, faceDown: false }` flips a face-down card; run again from the resulting table (resume) and `flipCard` is not called a second time.
  - `a snapshot card with no isFlipped reads as face up` (`faceDown down:false` is met).
- [ ] **Step 2: Run** `npx vitest run app/learn/runner/__tests__/flip.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** `useLessonRunner` wakes on `JSON.stringify(table)`, so the flag must be in the snapshot for a flip to advance the script.
- [ ] **Step 4: Run** `npx vitest run app/learn app/play/lesson app/shared` and `npx tsc --noEmit`. Expected: all pass.
- [ ] **Step 5: Commit.**

### Task 3: A phase step that opens one phase, and a step's own phase refusal

**Files:**
- Modify: `app/learn/lessons/types.ts` (`Expectation` phase member, `DoStep` :464-492)
- Modify: `app/learn/runner/lessonRunner.ts` (`buildGate` :1080-1081, `doBubble` :1140-1160)
- Test: add to `app/learn/runner/__tests__/learnerPhases.test.ts`

**Interfaces:**
- Produces: `{ type: 'phase'; phase: Phase; only?: true }`. With `only`, the gate's `phases` is `[phase]` alone. Whether the step is met does not change (still at-or-after on the learner's turn), so a resumed lesson that is already past the phase is not stuck.
- Produces: `DoStep.phaseRefusal?: string`. When a phase move is refused on that step for any reason but `'phase-not-now'`, BaboonyTim says this line in place of the lesson's `phaseRefusals` line.

- [ ] **Step 1: Write the tests** in `learnerPhases.test.ts`:
  - `a phase step marked only opens that phase and no later one`: on a learner turn at `draw`, a step expecting `{ phase: 'upkeep', only: true }` has `gate.phases` equal to `['upkeep']`.
  - `it is still met once the table is past it`: with the table at `preparation` the step is met.
  - `a step's phaseRefusal is said when the phase bar is refused`: a do step with `phaseRefusal: 'X'` and no phase expectation; `noteMiss(progress, undefined, 'phase-skip')` then `nextBubble` gives `'X'`. With no `phaseRefusal` the lesson's line is unchanged.
- [ ] **Step 2: Run** `npx vitest run app/learn/runner/__tests__/learnerPhases.test.ts`. Expected: the three new tests FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npx vitest run app/learn app/play/lesson` and `npx tsc --noEmit`. Expected: all pass.
- [ ] **Step 5: Commit.**

### Task 4: Server: a lesson game never ends, and an Artifact lands face down

**Files:**
- Modify: `spacetimedb/src/lessonGame.ts`, `spacetimedb/src/index.ts` (`checkAndApplyWin` :3932-3948; the `isFlipped` rule in `move_card` :4354 and `move_cards_batch` :4769)
- Test: the existing test file for `lessonGame.ts` (find it with `grep -rl lessonGame spacetimedb app --include=*.test.ts`); create `spacetimedb/src/__tests__/lessonGame.test.ts` only if none exists

**Interfaces:**
- Produces: `landsFaceDownInLesson(cardType: string, fromZone: string, toZone: string): boolean` in `lessonGame.ts`: true only for `cardType === 'Artifact'`, `fromZone === 'hand'`, `toZone === 'territory'`.
- `move_card` and `move_cards_batch`: in a lesson game (`lessonGameRow(ctx, gameId)`), a move for which the helper is true sets `isFlipped: true`. Every other move, and every non-lesson game, is unchanged.
- `checkAndApplyWin` returns before counting when `lessonGameRow(ctx, gameId)` is defined.

- [ ] **Step 1: Write tests** for `landsFaceDownInLesson`: true for `('Artifact','hand','territory')`; false for `('Fortress','hand','territory')`, `('Artifact','reserve','territory')`, `('Artifact','hand','discard')`, `('Hero','hand','territory')`.
- [ ] **Step 2: Run** that test file. Expected: FAIL (no export).
- [ ] **Step 3: Implement** the helper and the two guards.
- [ ] **Step 4: Run** `npx vitest run spacetimedb app/learn app/play/lesson` and `npx tsc --noEmit`. Expected: all pass.
- [ ] **Step 5: Commit.** Do not publish the module in this task; Task 8 publishes it with the `spacetimedb-deploy` skill.

### Task 5: The learner's own Reserve window in a lesson

**Files:**
- Modify: `app/play/components/MultiplayerCanvas.tsx` (`lessonBlockedSurface` :3017-3036 and its effect :3038-3069; `checkReserveProtection` :2104-2115)
- Modify: `app/shared/components/ZoneBrowseModal.tsx` (lesson markers, only if missing)
- Modify: `app/play/lesson/LessonLayer.tsx` (`KEPT_ZONES` :186, only if a bubble pointing at the Reserve needs it)
- Test: add to `app/play/lesson/__tests__/lessonGate.test.ts`

**Interfaces:**
- Consumes: `'reserve'` in `LessonZone` (Task 1).
- In a lesson, `browseMyZone === 'reserve'` is no longer a blocked surface: the learner can open and close their own Reserve window on their steps without a miss. The Reserve's right-click menu, every opponent pile and every deck stay blocked as now.
- `checkReserveProtection` returns `false` in a lesson, so the gate (not the first-turn prompt) answers a move out of the Reserve.
- A card taken from the Reserve window to hand goes through the wrapped `moveCard`, which the gate already judges: allowed when the step's `allow.moves` has that card `reserve → hand`, otherwise refused as that card. A card dragged from battle onto the Reserve pile is judged the same way (`battle → reserve`).
- `ZoneBrowseModal` carries `data-lesson-window` on the window and `data-lesson-card={instanceId}` on each card, as `OpponentBrowseModal` does (:497, :776), so a `windowCard` target can ring a Reserve card.

- [ ] **Step 1: Write gate tests:** `a Reserve card the step allows may go to hand`, `any other Reserve card is refused as that card`, `a card may be put in the Reserve when the step allows it`.
- [ ] **Step 2: Run** `npx vitest run app/play/lesson/__tests__/lessonGate.test.ts`. Expected: new tests FAIL or pass; if they already pass, keep them as pins and go on.
- [ ] **Step 3: Implement** the three table changes. Read how `ZoneBrowseModal` sends a card to hand (drag or a per-card control) and note it in the commit message; Task 7's lines must describe what the learner actually does.
- [ ] **Step 4: Run** `npx vitest run app/play app/shared app/learn` and `npx tsc --noEmit`. Expected: all pass.
- [ ] **Step 5: Commit.**

### Task 6: The cards

**Files:**
- Modify: `scripts/learn/beginnings/cards.json` (two new entries, through the skill), `app/learn/lessons/cardNames.ts`, `app/learn/lessons/cards.ts`
- Generated: `app/learn/lessons/beginnings.generated.json`, `public/learn/cards/*.jpg`

**Interfaces:**
- Consumes: Task 1's `'Artifact'` / `'Fortress'` types.
- Produces, in `cards.ts` (and matching `cardNames.ts` keys): `STOREHOUSE`, `ARK_OF_THE_COVENANT`, `WOOL_FLEECE`, `DAVIDS_STAFF`, `PHILISTINE_OUTPOST`, `ALTAR_OF_DAGON`, `HAND_ADVANTAGE_ENHANCEMENT`, `ACTIVATE_ARTIFACT_ENHANCEMENT`. `LAHMI` if it has no constant yet.
- Produces: three constants already in `cards.ts` chosen as the learner's "no use" cards, recorded in a comment for Task 7: good enhancements, not Purple, no ability, class not Weapon.

- [ ] **Step 1: Make the two new cards** with the `beginnings-card` skill (invoke it with the Skill tool and follow it; seed with `--only`):
  - Purple good enhancement, 3/3, text exactly `If your opponent has hand advantage, draw 1.`
  - Purple good enhancement, 1/1, text exactly `Activate an Artifact.`
  - Neither has the Weapon class. Names and art come from catalog purple enhancements whose verse fits; the skill's name check must pass. Do not edit any existing Forge card.
- [ ] **Step 2: Add the eight names to `cardNames.ts`** and run `make -C /Users/timestes/projects/rtt-lesson7 pull-beginnings`. Expected: eight new rows in `beginnings.generated.json` with types `Fortress` (Storehouse, Philistine Outpost), `Artifact` (Ark of the Covenant, Wool Fleece, Altar of Dagon), `GE` (the other three), and eight new jpgs. If the pull fails for a missing font or face file, report the exact error and stop.
- [ ] **Step 3: Check the pulled text** equals the spec's card tables for all eight, and that David's Staff and Five Smooth Stones have class `Warrior`, not `Weapon`. A mismatch is reported, not fixed in the Forge.
- [ ] **Step 4: Add the constants** to `cards.ts`.
- [ ] **Step 5: Run** `npx vitest run app/learn lib/cards` and `npx tsc --noEmit`. Expected: all pass.
- [ ] **Step 6: Commit** the json, the jpgs and the three source files, each added by name or by its folder path.

### Task 7: The lesson script and its tests

**Files:**
- Create: `app/learn/lessons/fortresses/lesson.ts`
- Create: `app/learn/lessons/fortresses/__tests__/lesson.test.ts`, `app/learn/lessons/fortresses/__tests__/wholeScript.test.ts`
- Modify: `app/learn/lessons/registry.ts` (:84), `docs/superpowers/specs/2026-11-28-learn-roadmap.md`

**Interfaces:**
- Consumes: everything Tasks 1 to 6 produce.
- Produces: `export const fortressesLesson: Lesson` with `id: 'fortresses'`, `learnerRunsPhases: true`, `tableButtons: ['pass-initiative']`, `dim: false`, both `handSize: 8`, and each seat's `reserve`.
- Registry: lesson 7's planned entry becomes `{ lesson: fortressesLesson, title: 'Fortresses, Artifacts and the Reserve', teaches: 'Cards that stay in play, and the cards set aside before the game', minutes: 18, level: 'intermediate' }`.

**The script follows the spec's "The game" turn by turn.** Decisions the spec leaves to this task:
- Step ids are `t<turn>-<what>`. Branch ids and routes: `t2-block` (`keepers` / `archelaus` / `none`), `t3-pick` (`staff` / `stones`), `t4-block` (same three, only on the routes where turn 2 lost a soul), `t5-pick` (`staff` / `stones`). The attacker is a free choice with no branch, as lesson 6's `t1-attack`.
- Phases on the learner's turns 3 and 5: a step expecting `{ phase: 'upkeep', only: true }`, then the Storehouse pick with a `phaseRefusal`, then `{ phase: 'preparation', only: true }`, then the set-up steps with a `phaseRefusal`, then lesson 6's battle step. Turn 1 starts at Preparation the same way.
- Storehouse's pick: `allow.moves` for the right Reserve cards `reserve → hand`; `notThisCard` lines for Abishai and Shields of Gold.
- The Ark and the Fleece: played `hand → territory` (they land face down), turned with a `'flip'` menu step and a `faceDown` expectation. `notThisCard` lines carry the spec's refusals for a flip the turn does not want.
- Table-carried abilities are `opponent` steps with `abilityEffect: true`: Goliath to their hand after the Staff is reserved (`moveCard`), the Ark going face down on turn 5 (`flip`), the Fleece's soul (`soulFromDeck`).
- Their Outpost on turn 3: `discard` the Outpost, then `moveCard` Goliath from their Reserve to `{ zone: 'battle', seat: OPPONENT }`. Their Altar on turn 4: `playToTerritory`, `flip` face up, `moveCard` Ishbibenob to their hand, with a line that shows him (`preview`).
- Decks are written top card first with one comment line per turn's draw, as lesson 6. The learner's Reserve is David's Staff, Five Smooth Stones, Abishai, Shields of Gold. The opponent's is Goliath, Ishbibenob and one black card never taken.
- The opponent's other Heroes are White, under strength 10, with no ability, chosen from `cards.ts`.

- [ ] **Step 1: Write `lesson.test.ts`** on lesson 6's model (`protect/__tests__/lesson.test.ts`). It asserts: both dealt hands by name (learner: Joab, Asahel, the hand advantage card, Storehouse, Ark of the Covenant, Prison Keepers, Herod Archelaus, Son of God); each turn's draw by name (learner turn 3: Wool Fleece and two no-use cards; turn 5: the activate card, New Jerusalem, one no-use card; opponent turn 4 includes Lahmi); both Reserves by name; the Lost Soul lists per seat (learner two, opponent five, none with an ability); every line rule in Global Constraints over every bubble and refusal; `learned` equals the spec's five items; the welcome contains `'From here on we play to five Lost Souls, like a real game.'`; the last soul expectation is `{ type: 'souls', seat: 0, count: 5 }`; no step allows Son of God before turn 5's battle is over; lesson 6's contraction rule (never "cannot" or "do not" outside card text).
- [ ] **Step 2: Write `wholeScript.test.ts`** on lesson 6's model (`PLANS`, `chooseFor`, `withBattleChecks`, `playLesson`). Plans cover every route of every branch: three turn-2 blocks, both turn-3 picks, the turn-4 blocks on the routes that have them, both turn-5 picks where two are allowed, and each attacker at least once. On every plan it asserts the spec's "Deck constraints" list item by item, and:
  - five souls rescued, opponent 0, 1 or 2 by route, and the Land of Redemption list;
  - both hands eight or fewer at every turn end;
  - at the step where the hand advantage card is played, the opponent holds more cards than the learner; at the line after turn 3's pick, the learner holds at least as many as the opponent;
  - on turn 5 the Ark is face up when they block and face down after the activate card; the Fleece is face up before the blocker is removed; the blocker is Goliath or Lahmi, never Ishbibenob;
  - Son of God and New Jerusalem are both played with the table in the Discard Phase;
  - the script's deck matches the table's at every waiting step (lesson 6's `expectedDeck` check).
- [ ] **Step 3: Run** both files. Expected: FAIL (no lesson).
- [ ] **Step 4: Write `lesson.ts`** until both pass. Where a spec line breaks a line rule, shorten the line and keep its meaning.
- [ ] **Step 5: Update the registry and the roadmap.** Roadmap: the Beginner row's "Four Lost Souls, finished with Son of God" now covers lessons 1 to 6, and a sentence says that from lesson 7 a game goes to five and finishes with Son of God, then New Jerusalem (Tim, 2026-12-08: "I don't need previous lessons to go to 5, I just meant this one and the ones following it"). Add lesson 7's "Built" paragraph in the style of lesson 6's.
- [ ] **Step 6: Run** `npx vitest run app/learn app/play/lesson app/shared lib/cards` and `npx tsc --noEmit`. Expected: all pass (including `app/learn/__tests__/lessonList.test.ts`; update a count there only if it counts built lessons).
- [ ] **Step 7: Commit.**

### Task 8: Publish the module and walk the lesson on the real table

**Files:** fixes only, wherever the walk finds a fault.

- [ ] **Step 1: Publish and regenerate** with the `spacetimedb-deploy` skill. Never pass `--clear`. If the skill's target is the production database, stop and report before publishing.
- [ ] **Step 2: Start the dev server** from the worktree (`npm run dev`, in the background, on a free port) and open `/learn`. Use the `verify` skill for the browser.
- [ ] **Step 3: Walk the main route** at 1440x900 with a mouse: the Reserve window, Storehouse, the Ark down and up, the hand advantage card and its draw, turn 2's Prison Keepers block, their Outpost, turn 3's pick and Goliath arriving from their Reserve, the Staff going to the Reserve and Goliath going back, their Altar and Ishbibenob shown, turn 5 in full, Son of God then New Jerusalem, the outro and the end screen.
- [ ] **Step 4: Walk the other routes' differing steps:** the Stones on turn 3 and Lahmi on turn 5; Archelaus and no block on turn 2 with Moses attacking again on turn 4.
- [ ] **Step 5: Try each refusal once:** a Reserve card taken on turn 1; the phase bar past Upkeep before the pick; the Fleece turned up on turn 3 and in turn 5's Preparation; the blocker removed before the activate card; Son of God before the battle is over; New Jerusalem before Son of God.
- [ ] **Step 6: Reload** mid-pick, with the Fleece face down, between the activate card and the removal, and after the fifth soul. Each time the lesson comes back on the same step.
- [ ] **Step 7: Check** at 844x390 with touch that the Reserve window and the flip menu item can be used.
- [ ] **Step 8: Check an ordinary solo game still ends at five souls**, and that lesson 6 still ends at four.
- [ ] **Step 9: Fix what the walk found**, re-run `npx vitest run app/learn app/play/lesson app/shared lib/cards spacetimedb` and `npx tsc --noEmit`, and commit.
