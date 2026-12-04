# Learn: no dim on the learner's move, and a stuck hint — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Stop dimming the table while it is the learner's move, and after 10 s with nothing done give a hint line and ring everything the step accepts.

**Architecture:** The pure part (which line, which things to ring) lives in a new runner file and is tested against the real course. The ring overlay learns to draw several rings with or without the dim. `LessonLayer` runs a 10 s clock, started when TutorBubble has typed the line, and swaps in the hint line and rings.

**Tech Stack:** Next.js 15 / React 19 / TypeScript, vitest (node only, `.test.ts`, no DOM).

**Spec:** `docs/superpowers/specs/2026-12-02-learn-stuck-hint-design.md`

## Global Constraints
- Work only in `/Users/timestes/projects/rtt-lesson6` (branch `feat/learn-lesson-6`, PR #802), with absolute paths. Never touch `/Users/timestes/projects/redemption-tournament-tracker`.
- Run tests with `npx vitest run --root /Users/timestes/projects/rtt-lesson6 <paths>`. Run tsc with `npx tsc --noEmit -p /Users/timestes/projects/rtt-lesson6/tsconfig.json`.
- `git add` named files only. Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Hint delay: `10_000` ms.
- Hint line: the step's `notThatOne[0]` with a leading `Not quite. `, `Not that. ` or `Not that one. ` removed. No new copy anywhere.
- The dim is drawn only when `status !== 'do'`.
- A hint never rings only the "right" card: it rings every card the gate lets move or open a menu on, plus every live control. A step whose gate has `phases` rings the phase bar (`control: 'phase-bar'`) only.
- No lesson line may say "immune" or "ignore" (the existing course test covers hint lines, because they come from `notThatOne`).

## Review Focus
1. **A hint already shown, and a rewind back to the same step later.** The clock should start fresh. A hint keyed on `stepIndex` alone stays "already shown" and never fires again. Test: Task 3 browser check, the lesson 6 turn 3 trap. Wait for the hint on t3-enhance, spring the trap, and on the rewound t3-enhance the hint comes again after 10 s.
2. **Holding a card for more than 10 s** (a slow drag on a phone). There should be no hint mid-drag, and the clock restarts on release. Test: Task 3 browser check.
3. **The soul chooser open on touch.** The chooser sheet hides the highlight, so the hint must not draw rings over the sheet. The hint line still shows. Test: Task 3 browser check at 844×390 on t2-small-soul.
4. **A step whose accepted card is in a deck** (lesson 5 `find-soul`, an ability's discards). Discards aren't rung. A searched card is rung in its window, and if nothing measures, the step's own ring stays. Test: Task 1 unit tests.
5. **A look back (←) while the hint is showing.** Back shows the earlier line, and → returns to the hint already typed. The clock never fires during a look back. Test: Task 3 browser check.

---

### Task 1: The hint's line and targets (pure)

**Files:**
- Create: `app/learn/runner/stuckHint.ts`
- Test: `app/learn/runner/__tests__/stuckHint.test.ts`

**Interfaces:**
- Consumes: `DoStep`, `TableSnapshot` from `app/learn/lessons/types.ts`; `LessonGate`, `ResolvedTarget`, `runLesson` from `app/learn/runner/lessonRunner.ts`.
- Produces:
  - `export const STUCK_HINT_MS = 10_000;`
  - `export function hintLine(step: DoStep): string | null`. It returns the first `notThatOne` line with the leading phrase removed, or null when the step has none.
  - `export function hintTargets(gate: LessonGate, table: TableSnapshot): ResolvedTarget[]`.

- [ ] **Step 1: Write the failing tests** in `stuckHint.test.ts`:
  - `hintLine` strips each lead: `'Not quite. Take Samson from your hand and put him into battle.'` → `'Take Samson from your hand and put him into battle.'`; `'Not that. Choose Win Battle, beside the battle zone.'` → `'Choose Win Battle, beside the battle zone.'`; `'Not that one. Choose Win Battle, next to the battle zone.'` → `'Choose Win Battle, next to the battle zone.'`; `'Put one of your Heroes into battle to attack.'` unchanged; `notThatOne: []` → `null`.
  - "every action step in the course has a hint": for each `LESSONS` entry (`app/learn/lessons/registry`) and each `do` step, `hintLine(step)` is a non-empty string that doesn't match `/^Not\b/`.
  - `hintTargets` with hand-built gates and a hand-built `TableSnapshot`:
    - a gate with `phases: ['battle']` and two moves gives exactly `[{ kind: 'control', control: 'phase-bar' }]`;
    - a gate with moves for two hand cards, a menu on a third card and controls `['battle-lost']` gives the two `card` targets, then the menu card, then the control, in that order;
    - a card both in moves and in menus appears once;
    - a moved card whose `zone` is `'deck'` is left out, unless `gate.search` is its id, when it is `{ kind: 'windowCard', cardId, card }`;
    - a menu card in a deck is a `windowCard`.
    - `card` targets carry `card: { seat: homeSeat, name }`.
  - "Pick a Hero rings both Heroes": play the real Protect lesson (`protectLesson` from `app/learn/lessons/protect/lesson`) with `playLesson(lesson, model, { onOutput })` and `createTableModel(lesson)`. Capture `hintTargets(out.gate, model.snapshot())` when `out.stepId === 't1-attack'` and the gate has moves. The card names are exactly Joab and Sibbechai. At `'t1-to-battle'` the result is `[{ kind: 'control', control: 'phase-bar' }]`.

- [ ] **Step 2: Run them and see them fail.** `npx vitest run --root /Users/timestes/projects/rtt-lesson6 app/learn/runner/__tests__/stuckHint.test.ts`. Expected: FAIL, because the module can't be found.

- [ ] **Step 3: Implement `stuckHint.ts`.** The strip regex is `/^Not (quite|that one|that)\.\s+/`. Look up table cards by id from `table.cards`; a gate id with no table card is skipped.

- [ ] **Step 4: Run the tests and see them pass.** Run the same command, then `app/learn` in full. Expected: all pass.

- [ ] **Step 5: Commit** `app/learn/runner/stuckHint.ts` and its test. Message: `feat(learn): stuck hint line and targets`.

### Task 2: Rings without the dim

**Files:**
- Modify: `app/learn/components/LessonHighlight.tsx`
- Modify: `app/play/lesson/LessonLayer.tsx:850-858` (the one caller)
- Test: `app/learn/components/__tests__/lessonHighlight.test.ts` (create; uses `createElement` + `renderToStaticMarkup`, as `app/learn/__tests__/lessonList.test.ts` does)

**Interfaces:**
- Produces:
  - `LessonHighlightProps` becomes `{ rects: Rect[]; dim: boolean; bounds?: Rect | null; zIndex?: number }`. One `[data-lesson-ring]` per rect. The far `9999px` spread (the dim) goes on the ring only when `dim` is true and there is exactly one rect. Every ring keeps the near glow. With no rects it draws nothing.
  - `export function useLessonTargetRects(targets: ResolvedTarget[], canvas: LessonCanvasHandle | null): Rect[]`. This is `useFollowed` (chased) over `measureLessonTarget` for each target, dropping nulls, compared with a rect-list equality (move `sameRects` from LessonLayer into this file and export it; LessonLayer imports it).

- [ ] **Step 1: Write the failing tests.**
  - Two rects with `dim: false` and an explicit `bounds` give two `data-lesson-ring` and no `9999px`.
  - One rect with `dim: true` contains `9999px`.
  - One rect with `dim: false` doesn't.
  - `rects: []` renders `''`.
- [ ] **Step 2: Run them and see them fail** (`rects` is not a prop yet).
- [ ] **Step 3: Implement** the props and hook above. In LessonLayer, pass `rects={ringRect ? [ringRect] : []}` and `dim={status !== 'do'}`, and nothing else for now.
- [ ] **Step 4: Run** the new test, `app/learn`, `app/play/lesson` and tsc. Expected: all pass, and tsc is clean.
- [ ] **Step 5: Commit**: `fix(learn): no dim while it is the learner's move`.

### Task 3: The 10-second clock and the hint on screen

**Files:**
- Modify: `app/learn/components/TutorBubble.tsx` (new prop `onSaid`)
- Create: `app/play/lesson/useStuckHint.ts`
- Modify: `app/play/lesson/LessonLayer.tsx`

**Interfaces:**
- Consumes: Task 1's `STUCK_HINT_MS`, `hintLine` and `hintTargets`; Task 2's `useLessonTargetRects`, `sameRects` and the new `LessonHighlight` props.
- Produces:
  - `TutorBubbleProps.onSaid?: () => void`. It is called once per line (per `sayKey` + text) when the line is fully shown: typed out, skipped by a press, or shown at once (`said` or reduced motion).
  - `export function useStuckHint(stepKey: string, armed: boolean): boolean`. It returns true once the hint has fired for this `stepKey`. While `armed` stays true for `STUCK_HINT_MS` without a break, it fires. When `armed` goes false, the timer clears; when it goes true again, the timer starts from zero. A new `stepKey` resets it to not fired.

- [ ] **Step 1: Add `onSaid` to TutorBubble.** Fire it from an effect on `done` (from `useTypedText`), guarded so a line reports once.
- [ ] **Step 2: Write `useStuckHint.ts`.** It uses `setTimeout`, with state `{ key, fired }`.
- [ ] **Step 3: Wire LessonLayer.**
  - **`stepKey`:** a counter bumped each time `drawn.out.progress.stepIndex` changes, combined with the index. Coming back to the same step after a rewind gets a new key (Review Focus 1).
  - **`saidId`:** the `occasion` that TutorBubble's `onSaid` last reported.
  - **`armed`:** all of these hold:
    - `status === 'do'` and `showTutor`;
    - `!pastLine` and `!passing`;
    - `!handling && !moving && !cardHeld`;
    - `!manual`;
    - `saidId === occasion`.
  - **`hinted = useStuckHint(stepKey, armed)`.**
  - **The `do` step:** `liveStep` when its kind is `'do'`.
  - **When hinted, and on the step's own line or one of its refusals (not a look back):**
    - **Text:** `hintLine(doStep) ?? tutor.text`, with mood `'question'` and no `reaction`.
    - **`sayKey`:** `${drawn.lineKey}|hint`. Show the hint text only on the line that was up when it fired, until a new line comes up; after that, refusal lines show as the runner says them.
  - **Rings, from the hint firing to the end of the step:**
    - **Targets:** `hintTargets(drawn.out.gate, table)` (`[]` while `table` is null) mapped through the same touch swap as `highlight` (`draw` becomes the learner's deck zone), measured with `useLessonTargetRects`.
    - **Overlay:** when that list is non-empty it replaces `[ringRect]` in `LessonHighlight`. Otherwise `ringRect` stays.
    - **The balloon:** TutorBubble gets `targetRect` = the first hint rect, and the rest are appended to `avoidRects`.
    - **Touch:** if any hint rect is off screen when the hint fires, call `canvas.showWholeBoard()` once.
  - **The soul chooser sheet** keeps the existing rule: no highlight over the sheet (Review Focus 3).
- [ ] **Step 4: Run** `app/learn`, `app/play/lesson`, `app/shared` and `lib/cards` in vitest, and tsc. Expected: all pass, and tsc is clean.
- [ ] **Step 5: Browser check on `:3057`** (the lesson 6 dev server already running; `/learn` → Protect), at 1440×900 and at 844×390 touch:
  - t1-attack: the table isn't dimmed.
  - After 10 s: "Put one of your Heroes into battle to attack." with rings on Joab and Sibbechai.
  - t1-band: no dim, and the hint rings only the Hero still in hand.
  - t1-to-battle: the hint rings the phase bar.
  - A say line still dims.
  - Lesson 1 attack-1: no dim. After 10 s: "Take Samson from your hand and put him into battle."
  - Review Focus 1, 2, 3 and 5 as written.
  - Take screenshots under `.playwright-mcp/`.
- [ ] **Step 6: Commit** TutorBubble, `useStuckHint.ts` and LessonLayer. Message: `feat(learn): BaboonyTim hints after 10 s with nothing done`.

### Task 4: Close out
- [ ] Commit the spec and plan (`docs(learn): stuck hint design and plan`).
- [ ] Push. Add a short section to the #802 PR body via the scratchpad file at `/private/tmp/claude-501/-Users-timestes-projects-redemption-tournament-tracker/125b30b0-2252-42e9-a2e4-281a6b507f11/scratchpad/pr-l6-body.md` and `gh pr edit 802 --body-file`. Update the test count.
- [ ] Update memory `project_learn_lesson6_protect.md`.
