# Lesson 6 turn 5 negate war Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** On turn 5 of lesson 6, whichever way the learner beats the protected Charioteers, the opponent negates and discards that good enhancement and the learner negates their negate to get it back.

**Architecture:** Two new Beginnings cards (a black EE, a purple GE) seeded in the Forge and pulled into the lessons. A new deal so each card is in hand only when the design allows. Turn 5's `t5-target` branch gains a `shields` route, and both routes run new opponent and learner steps around one shared "play your negate" step. No engine change.

**Tech Stack:** TypeScript, vitest (node only), the lesson runner's script vocabulary (`playEnhancement`, `discard`, `setNote`, `moveCard`).

**Spec:** `docs/superpowers/specs/2026-12-03-learn-lesson-6-negate-war-design.md`

## Global Constraints
- Black EE, 0 / 0: "Negate and discard a Good Enhancement." Purple GE, 0 / 0: "Negate an Evil Enhancement." (0 / 0 so the purple card can't win turn 5 by numbers before the war: rules re-review.)
- Lines: at most two sentences and 125 characters (lesson.test.ts enforces both), natural voice, never "immune" or "ignore", numbers named only where the route fixes them.
- No line says "a negate isn't harm". On the Shields way, ours undoes their discard (Shields has no ability to negate).
- Lessons 1 to 5 unchanged. Before turn 5 only the deal changes, plus the Shields guardrail lines.
- Card names, art and stats are Tim's to edit in the Forge afterwards. Tests pin the numbers and the ability texts, so an edit breaks them loudly.

## Review Focus
1. A line naming numbers that differ by route (6 / 6 vs Abishai's 8 / 8, short vs not), on either way of the war. Every new line with a number is checked against the totals on every PLAN.
2. Their negated card left in battle after the battle ends. `t5-soul` discards it on both ways.
3. The learner playing Five Smooth Stones (Shields way) or Shields of Gold (Stones way) after their card is spent, which would skip our negate. `t5-negate` refuses both with a "this time" line that doesn't say either would fail.
4. Shields of Gold, a weapon, tried on turns 1 and 3 now that it's in hand from the deal, including equipped in Preparation; and the purple card tried before the war (`t5-to-battle`, `t5-attack`, `t5-goal`, `t5-short`).
5. A reload mid-war. The saved position after `t5-negate` resumes on the right route. The existing "reload" whole-script check is extended to a stop at `t5-negate`.

---

### Task 1: The two cards

**Files:**
- Modify: `scripts/learn/beginnings/cards.json` (two entries, through the `beginnings-card` skill)
- Modify: `app/learn/lessons/cardNames.ts`, `app/learn/lessons/cards.ts` (constants `THEIR_NEGATE`-style names chosen in Step 1; below `THEIR_NEGATE_CARD` / `OUR_NEGATE_CARD` stand for them)
- Modify (generated): `app/learn/lessons/beginnings.generated.json`, `public/learn/cards/<keys>.jpg`
- Test: `app/learn/lessons/protect/__tests__/lesson.test.ts`

**Interfaces:**
- Produces: `cards.ts` exports two `LessonCard` constants, the black EE and the purple GE, used by Tasks 2 and 3.

- [ ] **Step 1:** Follow the `beginnings-card` skill (Steps 1 to 7) for the two cards. Black EE: a Philistine scene. Purple GE: David's mighty men. Both 0 / 0, no class (not weapons), with `rawText` set to the ability texts above. Names must print `ok` in check-names. Seed with `--only <the two keys>`, dry run first.
- [ ] **Step 2: Failing test** in lesson.test.ts, beside the existing card checks (near the Esau's Anger card check):
  ```ts
  expect(card(THEIR_NEGATE_NAME)).toMatchObject({ type: 'EE', brigade: 'Black', strength: '0', toughness: '0', ability: 'Negate and discard a Good Enhancement.' });
  expect(card(OUR_NEGATE_NAME)).toMatchObject({ type: 'GE', brigade: 'Purple', strength: '0', toughness: '0', ability: 'Negate an Evil Enhancement.' });
  ```
  (Field names as the existing checks use them. Read the `card()` helper first.) Run it and watch it fail: the names are not pulled yet.
- [ ] **Step 3:** Add both names to `cardNames.ts` and constants to `cards.ts`. Run `make pull-beginnings` the way the memory note says: clone `node_modules`, copy `.env.local`, `FORGE_FONTS_DIR=/Users/timestes/projects/redemption-tournament-tracker/tmp`. Confirm the generated JSON has both cards with those texts.
- [ ] **Step 4:** Run `npx vitest run app/learn/lessons/protect`. Expected: PASS.
- [ ] **Step 5:** Commit cards.json, cardNames.ts, cards.ts, the generated JSON and the two images.

### Task 2: The deal and the Shields guardrails

**Files:**
- Modify: `app/learn/lessons/protect/lesson.ts` (the deck lists, the header comment's hand rules, `NOT_GRAY` and its uses, `t1-enhance`, `t3-enhance`, `t3-parade`)
- Test: `app/learn/lessons/protect/__tests__/lesson.test.ts`, `wholeScript.test.ts`

**Interfaces:**
- Consumes: Task 1's two constants.
- Produces: `const SAVE_SHIELDS = { card: shields, line: 'Save Shields of Gold for a later battle.' }` in lesson.ts.

- [ ] **Step 1: Failing tests:**
  - lesson.test.ts `dealt(LEARNER)` is `['Joab', 'Sibbechai', 'Loyalty of Jonathan', 'Royal Parade', 'Prison Keepers', 'Roman Spearman', 'Son of God', 'Shields of Gold']`.
  - The learner's turn 5 draw is `['Abishai', 'Five Smooth Stones', <purple GE>]`. Read how the test reads a draw (`deckAt`) and match it.
  - The opponent's `deckAt('t1-end-turn', OPPONENT).slice(0, 4)` is `['Egyptian Charioteers', soul('Shepherds'), 'Make Bricks', <black EE>]`.
  - The `NOT_GRAY` / Esau's Anger expectations (lesson.test.ts around 1039-1058, wholeScript.test.ts 1044 and 1053) become Shields of Gold answered with `"An Evil Character can't use a good enhancement."` on the same blocker steps.
  - Every turn 1 and turn 3 `do` step that takes a card (`t1-territory`, `t1-to-battle`, `t1-attack`, `t1-enhance`, `t1-band`, `t3-to-battle`, `t3-attack`, `t3-enhance`, `t3-parade`, and the trap's do steps if any take cards) answers Shields of Gold with `'Save Shields of Gold for a later battle.'`. Assert it with a loop over those ids, as the `KEEP_SON` lines are asserted.
  - The purple card: `t5-start` rings it in Shields' place. `t5-to-battle` answers it with `IN_BATTLE`, `t5-attack` with `ATTACK_FIRST`, and `t5-goal` / `t5-short` with `'<Y> negates an evil enhancement, and they haven't played one.'`.
  - The card-list test (lesson.test.ts:181) gets the two new names and loses Esau's Anger and Seventy Elders.
- [ ] **Step 2:** Run both files. Expected: FAIL on the deal and the missing lines.
- [ ] **Step 3:** Make the swaps: `SHIELDS_OF_GOLD` for `ESAUS_ANGER` in the deal, the purple GE for `SHIELDS_OF_GOLD` in the turn 5 draw, the black EE for `SEVENTY_ELDERS` in the opponent's turn 2 draw.
  - `NOT_GRAY` becomes `{ card: shields, line: "An Evil Character can't use a good enhancement." }` at its uses. Remove the `esausAnger` / `seventyElders` refs if now unused.
  - Add `SAVE_SHIELDS` to the turn 1 and turn 3 steps listed above, and the purple card's answers to the turn 5 steps.
  - Reword the header comment: turn 3's "Make Bricks its only evil enhancement" becomes "its only evil enhancement that matches (the black one can't go on the pale green Charioteers)". Add the two new cards to the turn 2 and turn 5 lines.
  - Comments on the deck lists say why each card is where it is (the purple card can't be in hand on turn 3).
- [ ] **Step 4:** Run `npx vitest run app/learn/lessons/protect`. Expected: PASS. The old turn 5 still plays: Shields comes from the deal instead of the draw, and the purple card sits unplayed in hand. `handsFor` is unchanged, because the swaps are one for one. If Shields being a weapon changes how the deal or the hand renders on turn 1, note it for the browser check.
- [ ] **Step 5:** Commit lesson.ts and both test files.

### Task 3: The war on turn 5

**Files:**
- Modify: `app/learn/lessons/protect/lesson.ts` (turn 5 steps, `done.learned`)
- Test: `app/learn/lessons/protect/__tests__/wholeScript.test.ts`, `lesson.test.ts`

**Interfaces:**
- Consumes: Task 1's constants, Task 2's deal. The refs are `theirNegate = theirs(<black EE>)` and `ourNegate = mine(<purple GE>)`.
- Produces: steps `t5-harm`, `t5-stones-war`, `t5-stones-negated`, `t5-shields-war`, `t5-shields-discarded`, `t5-negate`, `t5-stones-back`, `t5-stones-again`, `t5-shields-back`. `t5-target` routes are `stones` and `shields`.

Step order after `t5-numbers`:
- `t5-harm` (say)
- `t5-goal`
- `t5-nudge`, `t5-short`
- `t5-target` (branch: `stones` when Stones is in battle, `shields` when Shields is in battle and Stones isn't)
- **[stones]**
  - `t5-stones-war` (opponent, banner `THEIR_ONE_CHANCE`, `playEnhancement` black on Charioteers)
  - `t5-stones-negated` (opponent, `abilityEffect`, `discard` Stones)
- **[shields]**
  - `t5-shields-war` (opponent, `playEnhancement` black on Charioteers)
  - `t5-shields-discarded` (opponent, `abilityEffect`, `discard` Shields)
- `t5-negate` (do: play the purple GE)
- **[stones]**
  - `t5-stones-back` (opponent, `abilityEffect`: `setNote` black 'Negated', `moveCard` Stones to the learner's battle side at its enhancement place)
  - `t5-stones-again` (opponent, banner `THEIR_ONE_CHANCE`, no actions)
  - `t5-stones-discard`, `t5-sword` (existing)
- **[shields]**
  - `t5-shields-back` (opponent, `abilityEffect`: `setNote` black 'Negated', `moveCard` Shields back)
- `t5-how` and its routes (existing, lines trimmed)
- `t5-win`
- `t5-soul` (adds `{ type: 'discard', card: theirNegate }`)
- the rest as now

Lines (Task 3's copy, my draft; each must pass the 125-character and two-sentence checks; `X` = the black card's name, `Y` = the purple card's):
- `t5-harm`: "Protected from harm means abilities on your cards can't touch them. Their numbers can still be beaten." (atTotals)
- `t5-goal`: "You're losing, so it's your move. Find a way to win this battle." (rest unchanged)
- `t5-stones-war`: "Five Smooth Stones would discard their last character, so they get Special Initiative. They play X ${EVIL_ENH}." (atCard X)
- `t5-stones-negated`: "X negates Five Smooth Stones and discards it. Their Charioteers stay in battle." (atCard philistineCharioteers)
- `t5-shields-war`: "Abishai's winning, so the initiative is theirs. They play X ${EVIL_ENH}." (atCard X)
- `t5-shields-discarded`: "X discards Shields of Gold. Abishai's 8 / 8 again, and losing." (atTotals)
- `t5-negate`: "Y ${GOOD_ENH} says: Negate an Evil Enhancement. Play it to negate X." (atCard Y). notThatOne: "Play Y on your Hero: put it into battle with him." and "Y is in your hand. Put it into battle to negate X." notThisCard:
  - Stones and Shields alike: "This time, answer X first: negate it with Y."
  - `KEEP_SON`
- `t5-stones-back`: "X is negated, so its negate never happened. Five Smooth Stones comes back, and its discard goes on."
- `t5-stones-again`: "Five Smooth Stones is discarding their last character again. Special Initiative again, but they have nothing left."
- `t5-shields-back`: "X is negated, so its discard never happened. Shields of Gold is back: 10 / 10 against 9 / 10." (atTotals)
- `t5-shields-pass`: unchanged.
- The `t5-how-*` lines lose their "would've worked too" half where `t5-harm` now says it. Each keeps one bubble naming the way not taken.
- `done.learned` gains `'Negating a negate'`. The 80-character check still has to pass: shorten another entry if it doesn't.

- [ ] **Step 1: Failing tests** (wholeScript.test.ts):
  - `STONES` becomes `['t5-stones-war', 't5-stones-negated', 't5-negate', 't5-stones-back', 't5-stones-again', 't5-stones-discard', 't5-sword']`.
  - New `SHIELDS = ['t5-shields-war', 't5-shields-discarded', 't5-negate', 't5-shields-back']`.
  - `stepsFor` puts `t5-harm` after `t5-numbers` and `SHIELDS` on `shields-abishai`.
  - `routesFor` gives `'t5-target': usesStones(p) ? 'stones' : 'shields'`. The routes-seen test expects `'t5-target': ['shields', 'stones']`.
  - `handsFor` end: the learner is one fewer (the purple card played) and the opponent `theirs4 - 1` (the black card played).
  - A new test, "the negate war: their card is negated and in battle with its numbers until the battle ends, and the enhancement comes back", on every PLAN:
    - at `t5-negate`, the good enhancement taken is in the learner's discard and the black card in battle;
    - after the back step, the black card has note 'Negated' and the enhancement is in battle on the learner's side;
    - after `t5-soul`, the black card is in the opponent's discard.
  - `t5-negate` answers Stones on a Shields-way plan, and Shields on a Stones-way plan, with the "this time" line. Use the existing wrong-move harness, as the KEEP_SON checks do.
  - The battle checks' `problems` stay empty on every PLAN (existing assertion).
  - The reload check is extended with a stop at `t5-negate` on one Stones plan and one Shields plan.
- [ ] **Step 2:** Run `npx vitest run app/learn/lessons/protect`. Expected: FAIL on the step lists and the new test.
- [ ] **Step 3:** Write the steps above in lesson.ts.
- [ ] **Step 4:** Run `npx vitest run app/learn app/play/lesson app/shared lib/cards` and `npx tsc --noEmit`. Expected: all pass, tsc exit 0.
- [ ] **Step 5:** Commit lesson.ts and both test files.

### Task 4: Browser check and hand-off
- [ ] On :3057 at 1440×900, play turn 5 by hand on both ways: Abishai with Shields, and Joab with Stones. Screenshot their card landing, the war's totals, and the stamp.
- [ ] Update PR #802's body (the "Fix" and "Checks" sections) and the lesson 6 memory file.
- [ ] Final whole-branch review by a fresh reviewer, on this plan's commits only.
