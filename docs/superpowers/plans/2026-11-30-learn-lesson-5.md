# Learn to Play lesson 5 (Lost Souls) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Lesson 5 of /learn: a scripted five-turn game teaching bringing souls out, protected souls, capture and Harvest Time tokens, ending 4-1.

**Architecture:** The lesson is data (`app/learn/lessons/lostSouls/lesson.ts`) played by the existing pure runner (`app/learn/runner/lessonRunner.ts`) over the real table. Four small runner/table additions carry it: a soul taken from a deck, tokens made by the existing `spawn_lost_soul` reducer, cards that share a name told apart by number, and a soul chooser limited to named souls. No game server change.

**Tech Stack:** TypeScript, React 19, Next.js 15, vitest (node only), SpacetimeDB client reducers.

**Spec:** `docs/superpowers/specs/2026-11-30-learn-lesson-5-design.md` (revision 2.1, signed off by the adversarial reviewer in Tim's place).

## Global Constraints

- Lines: one or two sentences, at most 125 characters (Tim's own lines 140); name the outcome, never the gesture; both numbers in every comparison; "beat", not "reach"; banned: "so say so", "it will keep", "go with the battle"; no line says an ability is used up.
- Every learner `do` step allows exactly one move; every non-block and losing block has a reason in a line.
- Hands at eight or fewer at each turn's end, both seats; the hand constraints in the spec's "What each hand must and must not hold" are asserted by the whole-script test.
- Token name on the table: `Lost Soul Token "Harvest" [John 4:35]` (server `spawn_lost_soul`, testament `NT`). A repeated name within a seat is read as `<name> #2`, `<name> #3` in id order; the first keeps the plain name.
- Lesson id `lost-souls` (at most 40 characters); `COURSE` place 5, minutes 12.

## Review Focus

- A reload mid-turn-5 after the tokens appear must not make more tokens: `soulTokens` is applied when the seat already has `count` tokens. Test in Task 1.
- The learner tapping Not by Might in the chooser gets the refusal line, and the chooser stays usable: `canPickSoul(cardId)` refuses without locking. Test in Task 3 (gate) and the walk.
- The learner dragging Hardened toward their Land of Redemption on the Son of God step is refused with its own line (`notThisCard`). Test in Task 6.
- The script's deck idea drops Lost Boy after Samuel's search, so no later step "repairs" it back on top: Task 2's test plays past the search and checks `expectedDeck`.
- The development fast-forward and the whole-script test give up Prisoner, not Not by Might (first soul dealt): Task 3.

---

### Task 1: Tokens and repeated names

**Files:**
- Create: `app/learn/runner/repeatedNames.ts`, `app/learn/runner/__tests__/repeatedNames.test.ts`
- Modify: `app/learn/lessons/types.ts` (OpponentAction `soulTokens`), `app/learn/runner/opponentDriver.ts` (DriverAction + `LessonReducers.spawnLostSoul`), `app/learn/runner/lessonRunner.ts` (resolveAction, isApplied), `app/learn/runner/tableModel.ts` (spawn + snapshot numbering), `app/play/lesson/lessonTable.ts` (numbering), `app/play/lesson/LessonLayer.tsx` (`LessonTableActions.spawnLostSoul`, reducers mapping), `app/play/[code]/client.tsx` (implementation), `app/learn/runner/__tests__/opponentDriver.test.ts`

**Interfaces:**
- Produces: `export const SOUL_TOKEN_NAME = 'Lost Soul Token "Harvest" [John 4:35]'` and `numberRepeatedNames<T extends { id: string; homeSeat: Seat; name: string }>(cards: T[]): T[]` and `baseName(name: string): string` in `repeatedNames.ts`.
- Produces: `OpponentAction` `{ type: 'soulTokens'; seat: Seat; count: number }` ("makes `count` Lost Soul tokens in `seat`'s Land of Bondage, acting out Harvest Time"); `DriverAction` `{ type: 'soulTokens'; seat: Seat; count: number }` planned as `count` calls of `spawnLostSoul(seat)`; `LessonReducers.spawnLostSoul(seat: Seat): Promise<unknown>`; `LessonTableActions.spawnLostSoul(seat: LessonSeat): Promise<void>`.

- [ ] Test `numberRepeatedNames`: three cards `X` of seat 1 with ids '9003', '9001', '9002' come back named `X` (9001), `X #2` (9002), `X #3` (9003); a lone name is untouched; the same name in two seats numbers each seat on its own. `baseName('X #3') === 'X'`, `baseName('Lost Soul "Hungry" [Luke 15:16]')` unchanged.
- [ ] Test the driver: `planAction({ type: 'soulTokens', seat: 0, count: 3 })` is three `spawnLostSoul(0)` calls.
- [ ] Test the runner: an opponent step `[{ type: 'soulTokens', seat: 1, count: 3 }]` on a table with one seat-1 token resolves to count 2; with three it is applied and the step lingers.
- [ ] Implement; the tableModel's `spawnLostSoul(seat)` adds a `ModelCard` with a synthetic `def` (`type: 'Lost Soul'`, name `SOUL_TOKEN_NAME`) in that seat's Land of Bondage, ids ascending from 900000, and `snapshot()` passes cards through `numberRepeatedNames`; `readLessonTable` does the same.
- [ ] client.tsx: `spawnLostSoul: (seat) => done(conn.reducers.spawnLostSoul({ gameId, testament: 'NT', posX: '', posY: '', targetPlayerId: String(owner.id) }))` with the seat's player row as `moveCard` finds it.
- [ ] `npx vitest run app/learn app/play/lesson` and `npx tsc --noEmit` pass; commit.

### Task 2: A soul from a deck

**Files:** `app/learn/lessons/types.ts`, `app/learn/runner/lessonRunner.ts` (resolveAction, isApplied, takenFromDecks), test in `app/learn/runner/__tests__/scriptVocabulary.test.ts`

**Interfaces:**
- Produces: `OpponentAction` `{ type: 'soulFromDeck'; card: CardRef }`: "a Lost Soul from anywhere in its seat's deck to that seat's Land of Bondage, acting out a search ('Play a lost soul from opponent's deck')". Resolves to the existing `DriverAction` `moveCard` with `toZone: 'land-of-bondage'`, `toSeat: card.seat`; applied when the card is in a Land of Bondage.

- [ ] Test: a two-seat lesson with a soul fourth in the opponent's deck; after the step, `expectedDeck(lesson, i + 1, 1)` lacks it and the in-memory table shows it in seat 1's Land of Bondage; `runLesson` at the next step returns no repair.
- [ ] Implement (`takenFromDecks` lists `soulFromDeck` cards); tests + tsc pass; commit.

### Task 3: The soul chooser limited to named souls

**Files:** `app/learn/lessons/types.ts` (`Allowance.souls?: CardRef[]`), `app/learn/runner/lessonRunner.ts` (`LessonGate.souls?: string[]`, buildGate), `app/play/lesson/lessonGate.ts` (`LessonGate.souls?`, `gateAllowsSoul`, `judgeGatedCall` surrenderSoul), `app/play/lesson/LessonLayer.tsx` (pass `souls` into the table gate), `app/play/components/BattleResolutionUI.tsx` (`canPickSoul?: (cardId: bigint) => boolean`), `app/play/components/MultiplayerCanvas.tsx` (build it), `app/learn/runner/useLessonRunner.ts` (`actAsLearner`), `app/learn/runner/__tests__/playLesson.ts` (`learnerActs`); tests in `app/play/lesson/__tests__/` (gate) and `app/learn/runner/__tests__/lessonRunner.test.ts`.

**Interfaces:**
- Produces: `gateAllowsSoul(gate: LessonGate, cardId: string): boolean`: the `soul-chooser` control is live and, when `gate.souls` is set, it lists the card. A refused pick of a listed-out soul reports `{ kind: 'card', cardId, detail: 'soul' }` so the runner's `notThisCard` answers it.

- [ ] Tests: `judgeGatedCall(gate, 'surrenderSoul', ['7'], view)` allows '7' when `souls: ['7']`, refuses '8' with `denied.cardId === '8'`, and with no `souls` behaves as before. `buildGate` turns `allow.souls` into the ids of those souls in a Land of Bondage.
- [ ] Implement; `actAsLearner` and `learnerActs` pick `gate.souls[0]` when set; tests + tsc pass; commit.

### Task 4: A token in the card preview

**Files:** `app/play/lesson/LessonLayer.tsx`

- [ ] When the preview's ref is in neither lesson deck, use the table row of that seat whose name, read with `baseName`, matches `baseName(ref.name)`: its `cardName` and `cardImgFile` from `gameState`. Check in the browser walk (vitest has no DOM). Commit.

### Task 5: The cards

**Files:** `app/learn/lessons/cardNames.ts`, `app/learn/lessons/cards.ts`, `app/learn/lessons/beginnings.generated.json`, `public/learn/cards/*.jpg`, `app/learn/lessons/__tests__/cards.test.ts`

- [ ] Add Harvest Time, Sold into Egypt, the four souls to `cardNames.ts` and `cards.ts`; worktree needs `node_modules` (CoW clone) and `.env.local`; run `make pull-beginnings FORGE_FONTS_DIR=/Users/timestes/projects/redemption-tournament-tracker/tmp` via a wrapper script that `cd`s into the worktree; check `git diff --stat` shows only the new cards.
- [ ] `cards.test.ts`: an enhancement with blank numbers passes when its ability is not blank (Sold into Egypt). Tests pass; commit.

### Task 6: The lesson

**Files:** Create `app/learn/lessons/lostSouls/lesson.ts`, `__tests__/lesson.test.ts`, `__tests__/wholeScript.test.ts`; modify `app/learn/lessons/registry.ts`.

- [ ] Write the script to the spec's game, decks and lines (lesson 4's file is the pattern). Token refs are `{ seat, name: SOUL_TOKEN_NAME }`, `#2`, `#3`.
- [ ] `lesson.test.ts`: lesson 4's house-rule checks, with token names allowed alongside deck names and the preview check covering Lost Souls with abilities; `OWNERS_LINES` empty.
- [ ] `wholeScript.test.ts`: plays to the end on the table model; asserts scores after each turn (1-0, 1-1, 2-1, 2-1, 4-1), every hand constraint of the spec, hand sizes, Lost Boy taken from the deck, six tokens after Harvest Time, Gideon's 300 in the learner's Land of Bondage, Hardened still in theirs at the end; a run where the learner first tries Not by Might in the chooser and Hardened on the Son of God step gets the refusal lines.
- [ ] Registry entry; `npx vitest run app/learn app/play/lesson app/shared lib/cards` and `npx tsc --noEmit` pass; commit.

### Task 7: Check, docs, PR

- [ ] Roadmap: lesson 5 built; convert unplaced; Not by Might note corrected (enhancements never raise a Hero's strength; REG p. 105, 113).
- [ ] Browser walk at 1440x900 (mouse) and 844x390 (touch) per the spec's "Checking it", a reload mid-turn 5; the phone pass criterion.
- [ ] PR against `main`; the adversarial reviewer reviews the PR against the signed plan; fix blocking findings; report.
