# Learn lesson 6 (Protect) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Lesson 6 of /learn, "Protect". It is the first intermediate lesson. The learner runs their own phases, chooses their own cards, and meets one rewinding trap, one catch, and routes on the opponent's turns that carry on.

**Architecture:**
- The engine stays one ordered list of steps (`lesson.steps`). It gains:
  - two step kinds: `branch` (picks a route from the table) and `rewind` (puts the table back to how it was when an earlier step began);
  - a `route` tag on steps, so a step belongs to one route of one branch and is skipped when that route wasn't taken.
- Route steps sit inline after their branch. The main script carries on after the last route step.
- One helper decides "the next step" everywhere the runner now does `stepIndex + 1`.
- The routes taken, and the baselines a rewind may return to, live in the progress record and in the saved position.
- **Why not the spec's `DoStep.routes`:** the spec (`What the software needs`, item 3) describes routes as a field on a `do` step and leaves the mechanism to the builder. The engine map found more than ten places that assume strict step order, plus `scriptAt` and `lessonLines` replaying `lesson.steps` from 0. Inline route steps keep all of that working with one helper. The behaviour the spec describes is unchanged.

**Tech Stack:** TypeScript, Next.js 15 client components, vitest (node only, no DOM), the in-memory table model (`app/learn/runner/tableModel.ts`), SpacetimeDB (no server change).

**Spec:** `docs/superpowers/specs/2026-12-02-learn-lesson-6-design.md` (revision 2.4, approved by Tim 2026-12-02; signed off by a rules reviewer and a common-sense reviewer).

## Global Constraints

- **Where to work.**
  - Worktree `/Users/timestes/projects/rtt-lesson6`, branch `feat/learn-lesson-6`. It is stacked on `feat/learn-lessons-4-5-review` (PR #799).
  - Use absolute paths. Never touch `/Users/timestes/projects/redemption-tournament-tracker` (another agent's checkout).
  - `git add` named files only: never `-A`, `.` or `-a`. Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- **What must not change.**
  - No change under `spacetimedb/`. The server already keeps a battle open when one side is empty, and `move_card` can move a card from a deck into an active battle (engine map).
  - Lessons 1 to 5 behave exactly as before: every existing test under `app/learn` and `app/play/lesson` stays green. New fields are optional, and a lesson that doesn't set them runs the old paths.
- **Checks.**
  - Test command: `cd /Users/timestes/projects/rtt-lesson6 && npx vitest run app/learn app/play/lesson app/shared lib/cards`
  - Type check: `cd /Users/timestes/projects/rtt-lesson6 && npx tsc --noEmit -p .`. Skip full `next build` (Tim's preference).
- **House rules for lines** (enforced by each lesson's `lesson.test.ts`, copy lesson 5's checks):
  - one or two sentences, at most 125 characters;
  - name the outcome, never the gesture;
  - banned phrases: "so say so", "it will keep", "go with the battle";
  - a card named in a line is in the preview;
  - name both numbers in every comparison. The only exception is turn 5's route lines, which point at the totals instead.
- **Cast.** No red and no evil gold. Gray is the new evil brigade for the Herods. Card names come from `app/learn/lessons/cardNames.ts`.
- **Live writes.** Seeding Beginnings cards writes the live Forge database and blob store. Only Task 6 does it, only with the `beginnings-card` skill, and always with `--only <new keys>`.
- **Lesson id** `protect`, folder `app/learn/lessons/protect/`, `COURSE` minutes `15`, level `intermediate`.

## Review Focus

1. **A reload mid-route or mid-trap** (after Make Bricks, before the rewind) resumes inside the same route, and the rewind still returns the table to the enhancement choice. → Task 4, `resume keeps the route and the rewind baseline`.
2. **Phase controls the learner may press out of order:** a chip two phases ahead, the previous arrow, Enter, or the next arrow on Discard (which ends the turn). Each is refused with the right line, and the lesson never locks. → Task 2, `gate refuses every out-of-order phase control`.
3. **Taps during a trap's play-out.** The opponent's steps run, and the learner taps a card or the phase bar. Nothing moves, and the play-out isn't knocked off course. → Task 4, `moves during a route's opponent steps are refused`.
4. **Back/Next re-reading inside a route** shows that route's earlier lines, never another route's or the skipped main lines. → Task 3, `linesBefore follows the routes taken`.
5. **A branch read on a table mid-update** (a card half moved) picks no route until the table settles. → Task 3, `branch waits for a settled table`.

---

### Task 1: Expectations `allOf`, `not` and `battleWinning`

**Files:**
- Modify: `app/learn/lessons/types.ts` (the `Expectation` union, `TableSnapshot`)
- Modify: `app/learn/runner/lessonRunner.ts` (`isMet`, `wrongSideRepairs`, `tidyRepairs`)
- Modify: `app/play/lesson/lessonTable.ts` (snapshot builder), `app/learn/runner/tableModel.ts` (snapshot)
- Create: `app/learn/runner/expectations.ts` (the `flattenExpectations` helper)
- Test: `app/learn/runner/__tests__/expectations.test.ts`

**Interfaces:**
- Produces:
  - `Expectation` gains:
    - `{ type: 'allOf'; of: Expectation[] }`
    - `{ type: 'not'; of: Expectation }`
    - `{ type: 'battleWinning'; seat: Seat }`
  - `TableSnapshot.battleAttackerSeat?: Seat`
  - `flattenExpectations(e: Expectation): Expectation[]` returns every leaf inside `anyOf`, `allOf` and `not`.
  - `isMet(expectation, table, cards, lesson)`: the new `lesson` parameter is for card numbers.
- **`battleWinning` rule.** It holds when, in an active battle, `seat`'s side has a character in battle and either:
  - the other side has no character in battle; or
  - `seat`'s total strength ≥ the other side's total toughness, and the other side's total strength < `seat`'s total toughness.

  Totals add up characters and enhancements on each side. Numbers come from the lesson decks by name, the way `isCharacter` looks them up. Blank numbers count as 0. Use `battleMath.ts` helpers where they already sum a side. No protection rules.

- [ ] **Step 1: Write failing tests** in `expectations.test.ts`. Build snapshots with the table model, using lesson 5's cards for numbers:
  - `allOf is met only when every part is`
  - `not inverts its part`
  - `battleWinning: 8/8 against 9/10 is not winning, 10/10 against 9/10 is` (ties defeat, as the spec says)
  - `battleWinning: no Evil Character left in battle counts as winning for the Hero side`
  - `battleWinning is false with no active battle`
  - `flattenExpectations unwraps nested anyOf/allOf/not`
  - `tidyRepairs places a card named inside an anyOf of allOf` (today it only reads top-level `cardInBattle`)
- [ ] **Step 2: Run them.** `npx vitest run app/learn/runner/__tests__/expectations.test.ts`. Expected: FAIL (unknown types).
- [ ] **Step 3: Implement.**
  - The new union members and `isMet` cases.
  - Thread `lesson` into `isMet`'s callers.
  - Fill `battleAttackerSeat` from `lessonTable.ts`'s attacker seat and the model's `attackerSeat`.
  - Make `wrongSideRepairs` and `tidyRepairs` walk `flattenExpectations`.
- [ ] **Step 4: Run the full test command.** Expected: all pass, including lessons 1 to 5.
- [ ] **Step 5: Commit** `feat(learn): allOf, not and battleWinning expectations`.

### Task 2: The learner runs their own phases

**Files:**
- Modify: `app/learn/lessons/types.ts` (`Lesson`)
- Modify: `app/learn/runner/lessonRunner.ts`:
  - `setPhaseMove`, so it doesn't set the learner's phase;
  - `LessonGate.phases`;
  - `noteMiss` takes a reason;
  - `doBubble` picks a refusal line.
- Modify: `app/play/lesson/lessonGate.ts`:
  - `LessonGate.phases?`;
  - `judgeGatedCall` `case 'setPhase'` reads `args[0]` and the current phase;
  - `GateTableView.currentPhase`.
- Modify: `app/play/lesson/LessonLayer.tsx` (pass `phases` and `currentPhase` through; send the refusal reason to `miss`)
- Modify: `app/learn/runner/useLessonRunner.ts` (`miss(isDrop, cardId, reason?)`; `actAsLearner` presses the phase bar)
- Modify: `app/learn/runner/__tests__/playLesson.ts` (`learnerActs` presses `phase-bar` to `gate.phases[0]`)
- Test: `app/play/lesson/__tests__/lessonGate.test.ts`, `app/learn/runner/__tests__/learnerPhases.test.ts` (new)

**Interfaces:**
- Produces:
  - `Lesson.learnerRunsPhases?: true`
  - `Lesson.phaseRefusals?: { back: string; skip: string; notNow: string }`
    - `skip` may contain `{next}`, which is replaced with the next phase's label: Draw, Upkeep, Preparation, Battle or Discard.
    - `notNow` is for a phase move while the step doesn't allow one, such as leaving Battle with a battle open.
  - `LessonGate.phases?: Phase[]`: the phases `setPhase` may go to now. It is set only on a `do` step whose `expect` holds `{ type: 'phase', phase: P }`, and then it is `[P]`.
  - `LessonDenied.detail` for a refused `setPhase` is `'phase-back'`, `'phase-skip'` or `'phase-not-now'`.
  - `noteMiss(progress, cardId?: string, reason?: 'phase-back' | 'phase-skip' | 'phase-not-now'): LessonProgress` sets the new `LessonProgress.missReason?` (cleared by `atStep`).
  - When the miss has a reason and the lesson has `phaseRefusals`, `doBubble` shows the reason's line in place of `notThatOne`.
- **Behaviour.**
  - With `learnerRunsPhases`, `setPhaseMove` returns null whenever `table.turnSeat === lesson.learnerSeat`.
  - Opponent turns and lessons without the flag are unchanged.
  - The `end-turn` control keeps today's gating. The next arrow on the last phase calls end turn and is gated as `end-turn`.

- [ ] **Step 1: Write failing tests.**
  - lessonGate.test, `gate refuses every out-of-order phase control` (Review Focus 2). With `phases: ['upkeep']` and current phase `draw`:
    - `setPhase('upkeep')` is allowed;
    - `setPhase('preparation')` is denied with detail `phase-skip`;
    - from `preparation`, `setPhase('draw')` is denied with `phase-back`;
    - with no `phases`, any `setPhase` is denied with `phase-not-now`.
  - learnerPhases.test, on a three-step toy lesson with `learnerRunsPhases`:
    - `runner does not set the learner's phase`;
    - `runner still sets the opponent's phase`;
    - `a skip miss shows phaseRefusals.skip with the next phase named` (asserts the text `One phase at a time. Next is Upkeep.`);
    - `lessons without the flag still have their phase set`. Run lesson 5 to step `t1-attack` and assert the phase was set by the runner.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement** the fields, gate check, miss reason and refusal line, as specified above.
- [ ] **Step 4: Run the full test command and tsc.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(learn): a lesson can let the learner run their own phases`.

### Task 3: Branch steps and routes (no rewind)

**Files:**
- Modify: `app/learn/lessons/types.ts`
  - `BranchStep { kind: 'branch'; id: string; routes: Array<{ id: string; when: Expectation }> }`
  - `StepBase.route?: { branch: string; id: string }`
  - `Step` union
- Create: `app/learn/runner/stepOrder.ts`
- Modify: `app/learn/runner/lessonRunner.ts`:
  - `LessonProgress.routes`;
  - `atStep` carries `routes`;
  - every `stepIndex + 1` site: `nextBubble`, `finishOpponentStep`, `evaluate`, `evaluateOpponent`, `earlyDoStep`;
  - the `branch` evaluation;
  - `scriptAt(lesson, stepIndex, routes)`.
- Modify: `app/learn/runner/lessonLines.ts` (`linesBefore` skips untaken route steps)
- Modify: `app/learn/runner/lessonResume.ts` (saved position `v: 2` with `routes`; a `v: 1` position parses with `routes: {}`)
- Modify: `app/learn/runner/useLessonRunner.ts`, `app/play/lesson/LessonLayer.tsx`, `app/learn/components/LessonDebugPanel.tsx`: read the step through the helper; the cheer and `liveStep` use `stepBefore`/`stepAt`.
- Test: `app/learn/runner/__tests__/routes.test.ts` (new), `lessonResume.test.ts`, `lessonLines.test.ts`

**Interfaces:**
- Produces, in `stepOrder.ts`:
  - `stepApplies(step: Step, routes: Record<string, string>): boolean`. It is true when the step has no `route`, or when `routes[step.route.branch] === step.route.id`.
  - `nextStepIndex(lesson: Lesson, from: number, routes: Record<string, string>): number`. The first index after `from` whose step applies. It is `lesson.steps.length` when none does.
  - `prevStepIndex(lesson, from, routes): number | null`
  - `LessonProgress.routes: Record<string, string>`: branch id to route id. `'main'` means no route matched.
- **A `branch` step** is evaluated as soon as it is reached and the table is settled (`isSettled`).
  - The first route whose `when` is met (`isMet`) is recorded in `routes`; if none is, `'main'` is recorded.
  - The runner then moves to `nextStepIndex`. A branch has no bubble and asks the learner nothing.
- **Route tags.** A route's steps directly follow their branch, tagged `route: { branch, id }`. A step tagged with a route not taken is skipped everywhere: running, `scriptAt`, `linesBefore`, the debug panel's "skip to".
- **The saved position** gains `routes`. `resumeProgress` checks that every saved step applies under the saved routes.

- [ ] **Step 1: Write failing tests** in `routes.test.ts`. Use a toy lesson on the model: one `do` step whose expect is `anyOf` of two moves; a branch with two routes, each with one `say` step; then a main `say` step.
  - `takes the matching route and skips the other`
  - `records main when no route matches and skips every route step`
  - `rejoins the main script after the route`
  - `scriptAt ignores the steps of an untaken route` (an untaken route's `opponent` step has `fromDeck`, and the expected deck is unchanged)
  - `branch waits for a settled table` (Review Focus 5): a snapshot with a card in `battle` and `battleState ''` picks nothing.
  - lessonLines.test, `linesBefore follows the routes taken` (Review Focus 4).
  - lessonResume.test:
    - `a v2 position round-trips routes`;
    - `a v1 position parses with routes {}`;
    - update the exact-shape assertion at `lessonResume.test.ts:165-175`.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.**
  - `stepOrder.ts`.
  - Replace every `stepIndex + 1` and `lesson.steps[progress.stepIndex ± 1]` in the files above with the helpers. The engine map lists them: lessonRunner.ts :145, :147, :151, :157, :174, :177, :939, :967, :972, :992, :1030, :1102, :1164; useLessonRunner.ts :312, :336-337; LessonLayer.tsx :663, :831, :835; LessonDebugPanel.tsx :181.
  - The early-move `+2` at :1030 becomes two `nextStepIndex` calls.
- [ ] **Step 4: Run the full test command and tsc.** Expected: PASS. Lessons 1 to 5 have no branches, so they are unchanged.
- [ ] **Step 5: Commit** `feat(learn): branch steps and routes that rejoin the script`.

### Task 4: Rewind steps

**Files:**
- Modify: `app/learn/lessons/types.ts`: `RewindStep { kind: 'rewind'; id: string; to: string }` in the `Step` union. `to` is a `do` step id at or before the rewind.
- Modify: `app/learn/runner/lessonRunner.ts`:
  - `LessonProgress.rewindBaselines`, captured in `evaluate` where `progress.baseline` is first taken, when the step is a rewind target;
  - the `rewind` evaluation;
  - `atStep` carries `rewindBaselines`.
- Modify: `app/learn/runner/lessonResume.ts`: saved `rewindBaselines`. `isBaselineEntry` is unchanged.
- Modify: `app/learn/runner/__tests__/battleChecks.ts`: repairs made by a rewind are not battle moves.
- Test: `app/learn/runner/__tests__/rewind.test.ts` (new), `lessonResume.test.ts`

**Interfaces:**
- Consumes: Task 3's `nextStepIndex`, `routes`.
- Produces:
  - `LessonProgress.rewindBaselines: Record<string, Baseline>`, by step id.
  - The rewind targets come from the script: every `to` of a `rewind` step.
- **A `rewind` step:**
  1. builds repairs: for every card in `rewindBaselines[to]` whose zone or owner differs now, a `returnCard` to its baseline zone, seat and spot. That includes a card now in a deck.
  2. hands them to the caller as `{ kind: 'repair', silent: true }`;
  3. once the table matches the baseline, sets `stepIndex` to `to`'s index;
  4. deletes `routes` entries for branches after `to`;
  5. keeps `rewindBaselines`;
  6. leaves `missCount` at 0.
  - It ends no battle: the steps before it keep it open.
  - It never draws, and its route's steps may not draw (Task 7's lesson test checks).
- A card's spot is compared only when it changed zone, as `strayCardRepairs` does today.

- [ ] **Step 1: Write failing tests** in `rewind.test.ts`. Use a toy lesson on the model:
  - an attack, a block, then a `do` step allowing a plain enhancement or a band;
  - a branch whose `trap` route plays an opponent `underdeck` of the attacker, a `say` step, and `rewind` to the `do` step.

  Tests:
  - `rewind puts the enhancement back in hand and the battle stays open`
  - `rewind brings an underdecked Hero back into battle from the deck`
  - `after a rewind the same trap springs again` (the spec: made again, it springs again)
  - `moves during a route's opponent steps are refused` (Review Focus 3): the gate at an opponent step allows nothing.
  - `resume keeps the route and the rewind baseline` (Review Focus 1): save mid-route through `toSavedPosition`, resume through `resumeProgress`, play on, and land at the `do` step with the table restored.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement** as specified above.
- [ ] **Step 4: Run the full test command and tsc.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(learn): rewind steps return the table to an earlier step`.

### Task 5: Whole-script harness: route plans, protection, previews

**Files:**
- Modify: `app/learn/runner/__tests__/playLesson.ts`
- Modify: `app/learn/runner/__tests__/battleChecks.ts`
- Test: `app/learn/runner/__tests__/playLesson.test.ts` (new, or the existing harness test)

**Interfaces:**
- Consumes: Tasks 1 to 4.
- Produces:
  - `PlayOptions.choose?: Record<string, LearnerChoice>`, by `do` step id. `LearnerChoice` is `{ card: CardRef; to: ZoneRef } | { control: LessonControl } | 'next'`.
    - At a step listed in `choose`, `learnerActs` makes that move instead of the first allowed one.
    - The test learner can't act on a choice the gate doesn't allow; the harness throws `choice not allowed at <stepId>`.
  - `withBattleChecks(lesson, model, options?: { loneHeroProtected?: string[] })`. Against an Evil Character named there, a side with one Hero in battle has its strength counted as zero. That covers Pharaoh, Hard Hearted and the Herod who is protected from lone heroes.
  - Rewind repairs (Task 4) are exempt from the battle check.

- [ ] **Step 1: Write failing tests:**
  - `choose drives a do step to the named move`
  - `choose throws on a move the gate refuses`
  - `battle check accepts a lone Hero who cannot beat a lone-hero-protected blocker`, using a toy battle: a 6/6 Hero against a 6/6 blocker so protected.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement** in `playLesson.ts` and `battleChecks.ts`.
- [ ] **Step 4: Run the full test command.** Expected: PASS.
- [ ] **Step 5: Commit** `test(learn): route plans and lone-hero protection in the whole-script harness`.

### Task 6: The cards: four gray cards seeded, seven pulled

Independent of Tasks 1 to 5, so it may run alongside them.

**Files:**
- Modify: `.claude/skills/beginnings-card/SKILL.md`: the brigade table gains `Gray = the Gospel-era rulers and their men (the Herods, Romans).`
- Modify: `scripts/learn/beginnings/cards.json` (four entries)
- Modify: `app/learn/lessons/cardNames.ts`, `app/learn/lessons/cards.ts`
- Generated: `app/learn/lessons/beginnings.generated.json`, `public/learn/cards/*.jpg` (by `make pull-beginnings`)

**Interfaces:**
- Produces these constants in `cards.ts`, with matching keys in `cardNames.ts`:
  - `HEROD_ARCHELAUS`, `HEROD_AGRIPPA`, `GRAY_BLOCKER_BIG`, `GRAY_BLOCKER_SMALL`;
  - `ISHBIBENOBS_SWORD`, `LOYALTY_OF_JONATHAN`, `BRAVERY_OF_DAVID`.
  - The two blocker constants are named by role. Their card names are the builder's (below).

**The four cards (spec, "The cards"):**

| Key name | Type | Brigade | Numbers | rawText | Art |
|---|---|---|---|---|---|
| Herod Archelaus | EvilCharacter, class Warrior | Gray | 9/10 | `Protected from lone heroes.` | `208-Herod-Archelaus-R` (GoC) |
| Herod Agrippa | EvilCharacter, class Warrior | Gray | 11/9 | `While more than one Hero is in battle, protect this card from Heroes.` | `207-Herod-Agrippa-I` (GoC) |
| big blocker, a Gospel-era name | EvilCharacter | Gray | 6/12 | none | catalog printing, builder's pick |
| small blocker, a Gospel-era name | EvilCharacter | Gray | 5/5 | none | catalog printing, builder's pick |

- Identifiers: `Herod` on both Herods.
- References and verses come from `kjv.ts`, never from memory: Matthew 2:22 for Archelaus, Acts 12:1 for Agrippa, the builder's for the other two.
- Beginner-safe art and verses (skill rules).

- [ ] **Step 1: Watermark check first.** Run `art-sheet.ts --grid` on both GoC scans and read the credit line.
  - If either says © 2024 or © 2026 (the Cactus watermark), **stop and report** to the controller. Tim picked that art, so he decides. Do not substitute other art.
- [ ] **Step 2: Run `check-names.ts`** on all four names. Each must print `ok` or `ok catalog-name`. On `ABILITIES`, stop and report.
- [ ] **Step 3: Pick art and names** for the two blockers, with `find-art.ts --type "Evil Character"` and Gospel references.
- [ ] **Step 4: Render all four** (`render.ts --only ...`) and look at each render. Re-crop until clean.
- [ ] **Step 5: Seed.**
  - Owner id: `select user_id from playtest_members where display_name = 'baboonytim'`.
  - A dry run first, then `seed.ts --only <four keys> --apply`.
  - Confirm the rows with the skill's step 1 query.
- [ ] **Step 6: Pull.**
  - Add the seven names to `cardNames.ts` and the constants to `cards.ts`.
  - Run `make -C /Users/timestes/projects/rtt-lesson6 pull-beginnings FORGE_FONTS_DIR=/Users/timestes/projects/redemption-tournament-tracker/tmp`.
  - Check `git diff --stat`: only the seven new cards' images and JSON rows change.
- [ ] **Step 7: Run the full test command.** Expected: PASS. `cards.test.ts` checks that no lesson name has right-click abilities.
- [ ] **Step 8: Commit** cards.json, SKILL.md, cardNames.ts, cards.ts, the generated JSON and the seven images: `feat(learn): gray Herods and blockers for lesson 6, and four cards pulled`.
- [ ] **Step 9: Report** each card as name, brigade, type, numbers, art source and artist, plus anything Tim may want to change.

### Task 7: Lesson 6 script, setup and turns 1 to 2

**Files:**
- Create: `app/learn/lessons/protect/lesson.ts` (exports `protectLesson: Lesson`)
- Create: `app/learn/lessons/protect/__tests__/lesson.test.ts`
- Create: `app/learn/lessons/protect/__tests__/wholeScript.test.ts`

**Interfaces:**
- Consumes:
  - Tasks 1 to 5: `allOf`, `not`, `battleWinning`, `learnerRunsPhases`, `phaseRefusals`, `branch`, `route`, `rewind`, `choose`, `loneHeroProtected`.
  - Task 6's card constants.
  - `SON_OF_GOD_NEGATE` from `cards.ts`.
- Produces: `protectLesson` with `id: 'protect'`, `learnerSeat` and `firstSeat` as in lesson 5, `learnerRunsPhases: true`, and these `phaseRefusals`:

```ts
phaseRefusals: {
  back: 'A turn only moves forward.',
  skip: 'One phase at a time. Next is {next}.',
  notNow: 'Finish the battle first.',
}
```

**What to script.** Spec, "The game", turn 1 (steps 1 to 6) and turn 2 (steps 1 to 3, plus "On both of their turns"). The decks are set by the spec's "The decks" constraints.
- Lines are the spec's drafts ("Lines that carry the rules", turns 1 and 2, and the refusals).
- **Turn 1 banner.** Every step from Pharaoh's block until the band sets `banner` (at most 30 characters), for example `Pharaoh: protected from lone heroes`, trimmed to fit. The table's own line, worked out from the numbers, would be wrong.
- **Turn 1 catch.** A `do` step allows Loyalty of Jonathan or Royal Parade onto the attacking Hero. Its expect is `anyOf` of the two.
- **Turn 1 branch `t1-catch`.** Route `royal-parade`: when Royal Parade is in battle, a `say` step with the catch line, previewing Loyalty of Jonathan, then `rewind` to that `do` step.
- **Turn 2.** A `do` step allows the big blocker, the small one, or `battle-lost`. Then branch `t2-block`:
  - route `small`: Caleb wins, the learner presses Battle Lost, gives up a soul, then the line;
  - route `none`: soul choice, then the line;
  - main: the big blocker holds, they pass, the script ends the battle.

**Tests.**
- `lesson.test.ts`: copy lesson 5's checks (line rules, previews, refs only to cards in that seat's deck, hand sizes ≤ 8 at each turn end). Add:
  - every ref inside `allOf`, `not` and a branch's `when` (through `flattenExpectations`);
  - `a route's steps do not draw` (no `draws`, and no `fromDeck` to hand);
  - `every rewind targets a do step at or before it`.
- `wholeScript.test.ts`: play to the end of turn 2 on these routes, each with `withBattleChecks` and `loneHeroProtected: ['Pharaoh, Hard Hearted']`:
  - Joab attacks + Loyalty;
  - Sibbechai attacks + Royal Parade, caught and rewound, then Loyalty;
  - each turn 2 route: big, small, none.

  Assert after each:
  - the learner has 1 soul after turn 1;
  - the opponent has 0 or 1 by the turn 2 route;
  - after the catch, Royal Parade is back in hand and the battle stayed open.

- [ ] **Step 1: Write `lesson.test.ts` and `wholeScript.test.ts`** for turns 1 and 2. Expected: FAIL (no lesson).
- [ ] **Step 2: Write `protect/lesson.ts`** through the end of turn 2 (a `complete` step may stand at the end until Task 8).
- [ ] **Step 3: Run** `npx vitest run app/learn/lessons/protect`. Expected: PASS. Then run the full test command.
- [ ] **Step 4: Commit** `feat(learn): lesson 6, Protect: setup and turns 1 to 2`.

### Task 8: Lesson 6 script, turns 3 to 5 and the course entry

**Files:**
- Modify: `app/learn/lessons/protect/lesson.ts`, `__tests__/lesson.test.ts`, `__tests__/wholeScript.test.ts`
- Modify: `app/learn/lessons/registry.ts`: the `Protect` `COURSE` entry gets `lesson: protectLesson, minutes: 15`
- Modify: `docs/superpowers/specs/2026-11-28-learn-roadmap.md`: lessons 5 and 6 built; lesson 6's cards as the spec has them; the moved items listed under "Not in this lesson"
- Modify: lesson 5's outro line, only if it no longer fits (it says "Next lesson: Protect, and the characters that cannot be touched.", which fits; leave it)

**Interfaces:**
- Consumes: Task 7's `protectLesson` and everything it consumed.

**What to script.** Spec, "The game", turns 3, 4 and 5 and the outro, with the spec's lines.
- **Turn 3 trap.** The `do` step allows Bravery of David or Royal Parade. Then branch `t3-order`, route `royal-parade-first` (when `allOf(Royal Parade in battle, not(Bravery in battle))`):
  1. the opponent plays Make Bricks;
  2. an `optional` `do` step for Special Initiative, with `allow: {}`, Next to move on, and `notThisCard` lines for Bravery and Son of God;
  3. the opponent `underdeck`s the Hero (the battle stays open);
  4. the harm line;
  5. a last bubble in that same `say` step: "Let's take that back. Your Hero comes back: choose again.";
  6. `rewind` to the enhancement step.
  - A route's lines all come before its `rewind`, because the route is forgotten once the rewind lands.
- **Turn 4.**
  - Preparation: the opponent `playToTerritory` Philistine Charioteers, then `equip` Ishbibenob's Sword. Extend the `equip` doc comment in `types.ts`: it may also equip from hand in a Preparation Phase.
  - A `do` step allows Archelaus, Agrippa, either gray blocker, or `battle-lost`. Branch `t4-block` has routes `agrippa`, `big`, `small` and `none`; main is Archelaus.
- **Turn 5.**
  - Preparation refusals: a `notThisCard` line for equipping Shields, and one for Stones.
  - The attack `do` step.
  - The block.
  - A goal `do` step. It allows Five Smooth Stones and Shields of Gold onto the attacker, and the Charioteers to the opponent's discard pile, only once Stones is in battle. The Sword's drag gets its `notThisCard` line. Expect is `anyOf(battleWinning(learner), allOf(Shields in battle, not(battleWinning(learner)), not(Stones in battle)))`.
  - Branch `t5-nudge`: route `short` says the nudge line, then a second goal `do` step expecting `battleWinning(learner)`.
  - Branch `t5-how` picks the reaction pair: routes `stones-abishai`, `stones-six` and `shields-abishai`, each with its two lines (the spec's turn 5 table). The Special Initiative line goes in the Stones routes, and the Make Bricks line in `shields-abishai`.
  - Win Battle.
  - Son of God: a `do` step, rescue in the Battle or Discard Phase.
  - End Turn.
  - `complete` with `learned: ['Protect', 'Banding past it', 'Harm', 'Regardless', 'Your own turn']`.
- **Christian Martyr** lies in the opponent's never-drawn cards, for the turn 3 preview. The whole-script preview check exempts that one name.

**Tests.** `wholeScript.test.ts` plays to the end on:
- the main route (Joab; Loyalty; big; Bravery then Royal Parade; Archelaus; Abishai with Stones);
- each of these, with the main route everywhere else:
  - turn 3's trap then right;
  - each turn 4 route under turn 2's big route;
  - turn 4 `small`, under turn 2 `none`;
  - turn 5 `stones-six`, then `short` (Joab, Shields then Stones);
  - turn 5 `shields-abishai`.

Assert on every route:
- the learner ends with 4 souls and the opponent with 0 to 2;
- hands are ≤ 8 at every turn end;
- the spec's opponent-hand constraints hold at each turn ("The decks", opponent).

`lesson.test.ts` gains a test that each branch in turns 3 to 5 has a route for every move its `do` step allows, or a main.

- [ ] **Step 1: Extend the tests** for turns 3 to 5. Expected: FAIL.
- [ ] **Step 2: Script turns 3 to 5, the outro and `complete`.** Add the `COURSE` entry.
- [ ] **Step 3: Run the full test command and tsc.** Expected: PASS.
- [ ] **Step 4: Update the roadmap doc.**
- [ ] **Step 5: Commit** `feat(learn): lesson 6, Protect: turns 3 to 5, on /learn`.

### Task 9: Browser walk, fixes, pull request

**Files:**
- Fix-ups anywhere the walk shows a problem, each with a test where vitest can reach it.
- Walk script: `/Users/timestes/projects/rtt-lesson6/.playwright-mcp/walk-l6.mjs` (git-ignored)

- [ ] **Step 1: Start the dev server** with `npx next dev -p 3056` in the worktree (`run_in_background`), then wait for `/learn`. The DEV game server already has every reducer lesson 6 uses.
- [ ] **Step 2: Walk lesson 6 at 1440x900 with a mouse and at 844x390 with touch.** Use the `verify` skill's Playwright patterns, and the debug hooks `sessionStorage.lessondebug = 'hooks'` and `window.__lessonDebug.fastForwardTo(stepId)`. Cover the spec's "Checking it" list:
  - the first phase press, and a backward phase refused;
  - turn 1's catch;
  - turn 2's three routes;
  - turn 3's trap, with the Hero back from the deck bottom;
  - turn 4: Archelaus, Agrippa, and one other;
  - turn 5 by each route;
  - reloads mid-trap, mid-turn 4 route, and mid-turn 5;
  - on a phone, the Sword on the Charioteers: readable and previewable by tap.
- [ ] **Step 3: Fix what the walk finds.** Re-run the full test command and tsc.
- [ ] **Step 4: Commit the fixes.** Push with `git push -u origin feat/learn-lesson-6`. Open a PR with base `feat/learn-lessons-4-5-review` while #799 is open (retarget to `main` once it merges). The body says what Tim reviews, what was walked, and what was not (real phone, Safari).
- [ ] **Step 5: Adversary review of the PR** (Tim's pattern). Use the rules reviewer, giving it the spec and the diff. Fix every BLOCKING finding before handing over.
