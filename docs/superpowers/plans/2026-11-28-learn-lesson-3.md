# Learn to Play lesson 3 (Interrupt and prevent) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A third scripted lesson on the play table that teaches prevent, interrupt, the three "cannot be" modifiers and bounce, and introduces the card menu.

**Architecture:** Plain-data script in `app/learn/lessons/interruptAndPrevent/lesson.ts`, run by the existing pure runner (`app/learn/runner/lessonRunner.ts`). New script vocabulary: a card-menu allowance, a note expectation, a line hint, and an opponent `fromDeck` action. The play table learns to open the card menu for one allowed card and to stamp "Prevented" / "Interrupted".

**Tech Stack:** Next.js 15, React 19, TypeScript, Konva (play table), vitest (node only, no DOM).

**Spec:** `docs/superpowers/specs/2026-11-28-learn-lesson-3-design.md`

## Global Constraints

- Worktree `/Users/timestes/projects/rtt-lesson3`, branch `feat/learn-lesson-3`; absolute paths; `git add` named files only.
- Never change, rename, archive or delete a Beginnings card in the Forge; only `make pull-beginnings` reads it.
- BaboonyTim lines: at most two sentences and 125 characters; never a gesture word (drag, drop, click, tap, press, swipe, hover); every "not that one" line restates the whole instruction; a line naming a card previews it; "beat" for strength against toughness; "BaboonyTim" one word.
- No game-server change. `MultiplayerCanvas.tsx` changes stay small and behind the lesson gate.
- Tests: `npm --prefix /Users/timestes/projects/rtt-lesson3 exec -- vitest run --root /Users/timestes/projects/rtt-lesson3 app/learn app/play/lesson app/shared` and `npm --prefix /Users/timestes/projects/rtt-lesson3 exec -- tsc --noEmit -p /Users/timestes/projects/rtt-lesson3/tsconfig.json`.

## Review Focus

- The learner opens the menu on a card the step does not name: nothing opens (or a long-press reads the card), and BaboonyTim says "not that one".
- The learner picks Top of Deck instead of Bottom of Deck: refused by the gate, the card stays in battle.
- A reload in the middle of turn 3's pause (Dagger stamped "Interrupted") resumes with the stamp still shown and the right step.
- The opponent's two drawn cards and Taskmaster's two discarded cards are exactly the top of their deck at that step, or the runner repairs the deck against the script.
- A real game (not a lesson) with a card noted "Prevented" shows the stamp; one noted "prevented " (stray space, lower case) too; any other note keeps its pill.

---

### Task 1: Script vocabulary in the runner (types, runner, driver, test table)

**Files:**
- Modify: `app/learn/lessons/types.ts`, `app/learn/runner/lessonRunner.ts`, `app/learn/runner/opponentDriver.ts`, `app/learn/runner/tableModel.ts`, `app/learn/runner/__tests__/playLesson.ts`
- Test: `app/learn/runner/__tests__/scriptVocabulary.test.ts`

**Interfaces (produced, used by Tasks 2 and 4):**
- `types.ts`: `export type LessonMenuItem = 'bottom-of-deck' | 'negated'`; `Allowance.menu?: Array<{ card: CardRef; from: ZoneRef; item: LessonMenuItem }>`; `Expectation | { type: 'note'; card: CardRef; text: string }` (met when the card's note equals `text`, trimmed, case-insensitive); `Bubble.hint?: 'card-menu'`; `OpponentAction | { type: 'fromDeck'; cards: CardRef[]; to: 'hand' | 'discard' }` (the named cards must be the top of their deck at that step; Lost Souls not allowed).
- `lessonRunner.ts`: runner `LessonGate` gains `menus: Array<{ cardId: string; items: LessonMenuItem[] }>` and `notes: Array<{ cardId: string; text: string }>` (both `[]` in `EMPTY_GATE`). A `bottom-of-deck` item also adds a move to `{ zone: 'deck', seat: card's owner }` in `gate.moves`, and counts as an allowed move for `strayCardRepairs`. A `negated` item adds `{ cardId, text: 'Negated' }` to `notes`. `TutorLine.hint: 'card-menu' | null`.
- `scriptAt` removes `fromDeck` cards from their seat's deck for past steps; `drawsDuring` is that seat during the step (so `deckRepairs` leaves it alone).
- `opponentDriver.ts`: `DriverAction | { type: 'fromDeck'; cardIds: string[]; toZone: 'hand' | 'discard'; seat: Seat }`, planned as one `moveCard(id, toZone, '', '', seat)` per card.
- `tableModel.ts`: `moveCardToBottomOfDeck(cardId): Promise<void>` on `TableModel` (home deck, index past the last; clears note and attachments as `moveCardToTopOfDeck` does).
- `playLesson.ts` `learnerActs`: a gate move to `deck` calls `moveCardToBottomOfDeck`; `gate.notes[0]` calls `setNote`.

- [ ] Step 1: Add failing tests to `scriptVocabulary.test.ts`: (a) a `do` step with `menu: [{ card, from: battle/1, item: 'bottom-of-deck' }]` gives a gate with `menus: [{cardId, items:['bottom-of-deck']}]` and a deck move; after `moveCardToBottomOfDeck` the step advances and no repair is issued; (b) `item: 'negated'` gives `notes: [{cardId, text:'Negated'}]` and an `expect: [{type:'note', ...}]` step advances after `setNote(id, 'negated ')`; (c) an opponent step `fromDeck` of the top two cards to `hand` moves them and the next step issues no deck repair; the same to `discard`; (d) `hint: 'card-menu'` reaches `out.tutor.hint`.
- [ ] Step 2: Run `vitest run app/learn/runner/__tests__/scriptVocabulary.test.ts`: the new tests fail.
- [ ] Step 3: Implement the interfaces above.
- [ ] Step 4: Run all lesson tests and `tsc`: pass (lessons 1 and 2 unchanged).
- [ ] Step 5: Commit `feat(learn): card menu, note and draw-from-deck steps for lesson scripts`.

### Task 2: Play table: card menu in a lesson, new stamps, the line hint

Delegated to one helper agent working in its own worktree off Task 1's commit.

**Files:**
- Modify: `app/play/lesson/lessonGate.ts` (+ its test), `app/play/lesson/LessonLayer.tsx`, `app/play/components/MultiplayerCanvas.tsx`, `app/shared/components/CardContextMenu.tsx`, `app/shared/utils/negatedStamp.ts` (+ test), `app/shared/components/GameCardNode.tsx`, `app/learn/components/TutorBubble.tsx`

**Interfaces:**
- Consumes: runner `LessonGate.menus`, `.notes`; `TutorLine.hint` (Task 1).
- Produces: play `LessonGate.menus?: readonly { cardId: string; items: readonly string[] }[]`, `.notes?: readonly { cardId: string; text: string }[]`; `judgeGatedCall('setNote', [cardId, text])` allowed only for a listed note (trimmed, case-insensitive), else denied `{ kind: 'menu', cardId, detail: 'note' }`; `noteStampWord(note): 'NEGATED' | 'PREVENTED' | 'INTERRUPTED' | null`.

- [ ] Step 1: Failing tests: `lessonGate.test.ts` for the `setNote` judgement and that `moveCardToBottomOfDeck` still needs a deck move; `negatedStamp.test.ts` for `noteStampWord` (the three words, any case and spacing; anything else null) and that the plate for "INTERRUPTED" fits a 59 px card.
- [ ] Step 2: Implement: stamps by word; the card menu opens (right-click and long-press) only for a card in `gate.menus`, with every item but the allowed ones dimmed and inert and the allowed one outlined; LessonLayer passes `menus` and `notes` through `setGate`; TutorBubble shows the hint under the line: "Right-click the card to open its menu." with a mouse, "Press and hold the card to open its menu." on touch.
- [ ] Step 3: Tests and `tsc` pass; a goldfish game still opens its card menus and stamps "Negated".
- [ ] Step 4: Commit on its branch; the lead merges it.

### Task 3: The cards

**Files:**
- Modify: `app/learn/lessons/cardNames.ts`, `app/learn/lessons/cards.ts`, `app/learn/lessons/beginnings.generated.json`, `public/learn/cards/*.jpg` (generated)
- Test: `app/learn/lessons/__tests__/cards.test.ts`

- [ ] Step 1: Name the new cards in `cardNames.ts`: Prayer at Mizpeh, Jashobeam's Spear, Make Bricks, Philistine Chariots, Egyptian Chariots, Five Smooth Stones, Displeased Philistines, Jawbone of a Donkey, Shields of Gold, Philistine Raiders, Egyptian Wise Men, Cruel Taskmaster, Sibbechai; Lost Soul names as used by the decks.
- [ ] Step 2: Pull with a script that `cd`s to the worktree and runs `make pull-beginnings FORGE_FONTS_DIR=/Users/timestes/projects/redemption-tournament-tracker/tmp`; check `git diff --stat` touches only the new cards (and any Tim has edited since, which is fine).
- [ ] Step 3: Constants in `cards.ts`; `cards.test.ts` passes; commit `feat(learn): pull lesson 3 cards`.

### Task 4: The lesson script, registry and tests

**Files:**
- Create: `app/learn/lessons/interruptAndPrevent/lesson.ts`, `__tests__/lesson.test.ts`, `__tests__/wholeScript.test.ts`
- Modify: `app/learn/lessons/registry.ts` (place 3 gets the script, `minutes: 14`), lesson 2's outro if the hook changes

- [ ] Step 1: Copy lesson 2's tests as the pattern: line rules, previews, no card named that the learner cannot see, `OWNERS_LINES` empty, every card in the decks is in `cardNames.ts`, `fromDeck` cards are the top of the deck at their step, and the hand checks listed in the spec ("What each hand must and must not hold").
- [ ] Step 2: Write the script turn by turn from the spec (decks, steps, banners, `leavesBattleByAbility` for Benaiah, the Giant, the Stones, Deborah and Samson).
- [ ] Step 3: Whole-script test plays it to the end neatly and by hand; battle numbers at each scripted beat match the spec.
- [ ] Step 4: Lesson tests, all lesson tests and `tsc` pass; commit `feat(learn): lesson 3, interrupt and prevent`.

### Task 5: Browser walk and PR

- [ ] Step 1: Dev server on port 3220 in the background; Playwright at 1440x900 mouse and 844x390 touch with the debug hooks (`sessionStorage.lessondebug = 'hooks'`); screenshot each new thing: both menu uses, the three stamps, the hint, Special Initiative banners, the band, the end screen; reload once mid-pause.
- [ ] Step 2: Goldfish game: right-click menu and "Negated" stamp unchanged.
- [ ] Step 3: Push, open the PR against `main`, report what was and was not checked.
