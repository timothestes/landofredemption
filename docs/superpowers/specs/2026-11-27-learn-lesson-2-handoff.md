# Handoff: build lesson 2 of Learn to Play (banding and negate)

You are picking up a feature in the Land of Redemption repo (a web app for the Redemption card game). Read `CLAUDE.md` at the repo root first: it sets the rules for worktrees, Bash commands and git that apply to everything below.

## The job

Build the second "Learn to play" lesson: a scripted game on the real play table, tutored by the mascot BaboonyTim, that teaches **banding** and **negate**. Lesson 1 exists and works; lesson 2 must sit beside it, be reachable from `/learn`, and be offered as "Next lesson" when lesson 1 ends.

Done means: a signed-out visitor can finish lesson 1, start lesson 2 from its end screen or from `/learn`, and play lesson 2 to its end on a desktop (1280x800, mouse) and a phone held sideways (844x390, touch); a reload mid-lesson keeps their place; lesson 1 still plays to its end; tests and the type check pass.

## What the site owner (Tim) has decided

His words, 2026-11-26 and 27:

- "have some subagents think about how we can start to expand the lessons over the course of the game. Want to cover some banding and some negates, interrupts, and prevents"
- "yes, we'll do more games, feel free to trim length of first lesson by going down to 3 or 4 lost souls"
- "Abilities that hit both sides are fine." (Card wording such as Shamgar's "Prevent enhancements." is left as it is.)
- "As more lessons are done, we'll turn off the guardrails more and more but for the beginning heavily scripted is nice"
- First player skips the draw on turn 1: confirmed.

So: lesson 2 is heavily scripted like lesson 1. Every learner step allows exactly one move, and the table refuses anything else. Do not build free choices, wrong-pick replays or branching for this lesson. Lesson 3 (prevent and interrupt) comes later and is not your job, but do not make it harder (see "Lesson 3" at the end).

Lesson 1 was cut on 2026-11-27 to a short game of four souls. Three things it used to teach were removed and now belong to lesson 2: **the hand limit of eight**, **a stalemate and who may play in one**, and **an enhancement with a special ability where the learner chooses the target** (Ehud's Dagger).

## Where the work lives

- Worktree `/Users/timestes/projects/rtt-learn-to-play`, branch `feat/learn-to-play`. Not pushed; there is no PR. Commit locally on this branch (or on a branch off it in your own worktree, then merge back). Do not push or open a PR unless Tim asks.
- Never touch the main checkout `/Users/timestes/projects/redemption-tournament-tracker` except to read `tmp/` (mascot originals and Forge fonts).
- Dev server: `npm --prefix /Users/timestes/projects/rtt-learn-to-play run dev -- -p 3210`, started in the background. The lesson is at `http://localhost:3210/learn`.
- Game server (SpacetimeDB): the lesson module is published to the DEV database only (`redemption-multiplayer-dev`); production publishes when the branch merges to main. No server change should be needed. If you find one is, read `spacetimedb/CLAUDE.md`, publish to dev only, never with `--clear`, and say so in your report.
- Design spec for lesson 1, with later changes listed at the top: `docs/superpowers/specs/2026-11-25-learn-to-play-lesson-design.md`.

## How lesson 1 is built (read these before designing)

| What | Where |
|---|---|
| The script: decks in dealt order, steps, every line BaboonyTim says | `app/learn/lessons/firstBattle/lesson.ts` |
| The script's vocabulary (step kinds say / do / opponent / complete, actions, targets, controls) | `app/learn/lessons/types.ts` |
| Card constants and names | `app/learn/lessons/firstBattle/cards.ts`, `cardNames.ts`; card data in `app/learn/lessons/beginnings.generated.json` |
| The pure runner (decides what to show and do from the script and the table) | `app/learn/runner/lessonRunner.ts` |
| The scripted opponent's calls, pauses, and the React glue | `app/learn/runner/opponentDriver.ts`, `opponentPacing.ts`, `useLessonRunner.ts` |
| Keeping your place across a reload | `app/learn/runner/lessonResume.ts` |
| What the learner may touch (default: nothing) | `app/play/lesson/lessonGate.ts` |
| The overlay on the table: balloon, ring, thinking sign, end screen | `app/play/lesson/LessonLayer.tsx`, `app/learn/components/` |
| Lesson registry and play-page wiring | `app/play/lesson/lessonHost.ts`, `app/play/[code]/client.tsx` |
| `/learn` page and its buttons | `app/learn/page.tsx`, `LearnStart.tsx`, `startLesson.ts`, `lessonProgress.ts` |
| An in-memory table that plays a whole script in tests | `app/learn/runner/tableModel.ts`, `__tests__/playLesson.ts` |
| Lesson 1's tests | `app/learn/lessons/firstBattle/__tests__/lesson.test.ts`, `wholeScript.test.ts` |

Facts that are easy to miss:

- **Abilities are not carried out by the software.** A lesson card has no mechanized ability. The learner or the scripted opponent acts the ability out (a `do` step with `draws: 2`; an opponent `discard` action). A prevented or negated ability is simply one the script never acts out, or one it undoes with moves.
- **An opponent step's line appears when its first action lands**, not before. A line that must be read before anything moves needs a `say` step, or an opponent step with no actions (it shows its line for the reading time and moves on).
- **The "Opponent is thinking" sign shows for any opponent step with an action pending.** If the script moves the learner's own card as the effect of an ability, the sign will wrongly say the opponent is thinking; that needs a small step flag.
- **A saved place is tied to a fingerprint of the whole lesson object**, so any script edit drops saved places (fine). Any new runner state must be added to `SavedPosition` in `lessonResume.ts` or a reload loses it.
- **Server limits:** a lesson game ends when either seat has five redeemed souls; a deck is at most 40 cards; a hand at most 16; a lesson id at most 40 characters. One lesson game per browser identity: `create_lesson_game` deletes the sender's other lesson games.
- **Battle maths** (`app/play/lib/battleMath.ts`): totals are summed per side. The banner above the battle ("Initiative: You (losing)") is computed from the numbers alone.
- Debug hooks for driving the lesson from a browser script: set `sessionStorage.lessondebug = 'hooks'`, then `window.__lessonDebug` has `state()`, `table()`, `cardRect()`, `zoneRect()`, `denied()` and `fastForwardTo(stepId)`.

## Rules for BaboonyTim and his lines

- His name is "BaboonyTim", one word, in anything a visitor reads.
- He is the sitting figure only. Moods are happy, question, surprised, sad. Never add or use an "excited" face.
- Each line: one or two short sentences, at most 125 characters, and it names the outcome, never the gesture (no drag, drop, click, tap, press, swipe, hover), because a phone taps where a desktop drags. Tests enforce this.
- Every "not that one" line restates the whole instruction, because it replaces the bubble.
- Plain words. He reads a card's ability aloud before it is used ("Under its picture it says: ...").
- Tim's rule (2026-11-27): "if you are trying to reference a card, you should always try to highlight it in the preview pane". A line that names a card shows it in the card preview: point at the card, or give the bubble `preview` when it points somewhere else. Lesson 1's test "show a card in the preview whenever they name one" is the pattern to copy. Never preview a card the learner cannot see (in a hand or a deck).
- A line about who is winning a battle points at the battle totals (`{ kind: 'battleTotals' }`, the two numbers at the foot of the battle zone), as lesson 1 does; Tim asked for it the same day.
- Characters attack and block from the hand as well as the territory, and Tim asked that the lessons keep saying so: when a character goes into battle, Tim says which it came from.
- Character, as suggested by an earlier design pass and not yet confirmed by Tim, so keep it light: a keen student of the game, not a master. He reads cards aloud and counts twice. He is never wrong about a rule but can be surprised by the opponent. Wins are "you", losses are "us". At most one light joke a lesson, no banana jokes. He says "Good game" at the end. On return he names one moment from the last lesson ("Last time Samson did all the work. Today he gets some help.").

## The rules being taught (REG v11.1)

The official rules document is `DOCS.reg` in `lib/resources.ts` (a public PDF). Check any line you are unsure of against it. The points this lesson rests on:

**Banding**
- "A band effect moves a character into battle to assist another character that is already in the battle." Targets "must be in a territory or the hand of the player carrying out the band effect", of matching alignment.
- Only a card that says "band" can do it, and only at the moment that card is played. Everyone on a side adds up: the battle is total against total.
- "If a band effect is negated, the characters it moved into battle from a hand or territory return to the territory of the player with permanent control."
- The friend's own special ability also goes off when it arrives, so band to characters with no ability.
- Put the friend in territory first: a character that entered battle from territory goes back to its exact spot afterwards.

**Negate**
- "A negate effect undoes active or completed abilities ... and keeps the ability and its effects from ever completing." It works after the fact, in the same phase.
- "Negate a card" means negate its abilities. The card stays on the table and its numbers still count. The usual wrong idea is "negate removes the card".

**Stalemate and who plays**
- "Initiative is always given to the player who is losing the current battle."
- "When there is a stalemate or a mutual destruction, the player who did not play the last card in battle has initiative, but they must pass initiative if they do not play a card in battle."
- A stalemate rescues nothing and the characters go home.

**Abilities in general**
- A character's ability activates when it is put into battle; an enhancement's when it is played on a character.
- "If a player or players is mentioned in the ability, the effect is carried out by those players; otherwise the controller carries out the effect." Whoever plays the card does what it says and picks the target.
- When an opponent's ability would leave you with no character in battle, you get one chance to play an enhancement that interrupts or negates it (the REG calls this Special Initiative). A prevent cannot be played then.
- A weapon that stays equipped fires again each battle. Discard weapons at the end of a battle or plan for it.
- Hand limit (Discard Phase): the hand "must be reduced to eight or fewer cards" by putting a character in territory, discarding, and a few other ways.

## The cards

Teaching cards live in a private set called "Beginnings" in the site's card design tool (the Forge, in the live Supabase database). Tim edits that set by hand, often. **Never change, re-art, rename, archive or delete a card in it.** To use a card, add its name to the lesson's name list and pull.

- Colours: the learner plays gold Judges (good) with pale green Egyptians (evil); the opponent plays purple David's men (good) with black Philistines (evil). No red and no evil gold.
- To see the set as it is now (read-only), list `forge_cards` for the set with slug `beginnings` using the service key in the worktree's `.env.local`; `scripts/learn/beginnings/pull.ts` shows how. Do this before you design: names, numbers and abilities change. A snapshot from 2026-11-27 of the cards most useful here:

| Card | Side | Numbers | Ability |
|---|---|---|---|
| Samson | gold Hero, Judge | 10/10 | none |
| Deborah the Judge | gold Hero, Judge | 4/4 | May band to a Judge. |
| Gideon | gold Hero, Judge | 6/6 | none |
| Jephthah, the Rash | gold Hero, Judge | 7/4 | none |
| Gideon's 300 | gold Hero | 3/3 | May band to Gideon. |
| Strength | gold Enhancement | 4/4 | none |
| Honey from a Lion | gold Enhancement | 2/2 | none |
| Ehud's Dagger | gold Enhancement, Weapon | 2/0 | Discard an evil character. |
| Sling | gold/purple Enhancement | 4/2 | Negate and discard an Evil Enhancement. |
| Tall Egyptian | pale green, Egyptian | 9/9 | none |
| Egyptian Archer | pale green, Egyptian | 3/5 | May band to an Egyptian. |
| Egyptian Charioteers | pale green, Egyptian | 6/8 | If an Evil Weapon is in battle, protect this character from harm. |
| Goliath | black, Philistine, Giant | 12/12 | none |
| The Twelve-Fingered Giant | black, Philistine, Giant | 6/12 | Negate band abilities. |
| Philistine Archer | black, Philistine | 3/5 | May band to a Philistine. |
| Philistine Charioteers | black, Philistine | 6/8 | If an evil weapon is in battle, protect this character from harm. |
| Philistine Governors | black, Philistine | 2/4 | none |
| Come and Fight | black Enhancement | 3/3 | none |
| No Blacksmiths in Israel | black Enhancement | 4/2 | none |
| Sword | pale green/black Enhancement, Weapon | 3/4 | Discard a card. |
| Lahmi's Spear | black Enhancement, Weapon | 3/4 | Negate a card. |
| Abishai, Benaiah | purple Heroes | 8/8 | none |
| Jonathan | purple Hero | 6/6 | May band to David. |
| David | purple Hero | 10/3 | none |
| Hinds' Feet | purple Enhancement | 3/1 | Negate other cards in battle. |

- A fourth batch of thirteen cards went into the set as drafts on 2026-11-27, and Tim may since have edited, renamed or archived any of them, so check before use:

| Card | Side | Numbers | Ability |
|---|---|---|---|
| The Sword of Gideon | gold Enhancement, Weapon | 2/2 | Negate an Evil Enhancement. |
| Trumpets and Torches | gold Enhancement | 2/2 | Interrupt the battle. You may play a good Enhancement. |
| Prayer at Mizpeh | gold Enhancement | 2/3 | Prevent the next Evil Enhancement. |
| Deborah's Directive | gold Enhancement | 1/1 | Hero may band to a Judge. |
| Samson's Strength | gold Enhancement | 3/1 | none |
| Deborah's Palm Tree | gold Enhancement | 1/3 | none |
| Eli | gold Hero, Judge | 8/8 | none |
| Hannah, Mother of Samuel | gold Hero | 2/2 | none |
| Shields of Gold | purple Enhancement, Weapon | 2/2 | none |
| Royal Parade | purple Enhancement | 3/3 | none |
| Jonathan's Arrows | purple Enhancement, Weapon | 3/1 | Negate an Evil Enhancement. |
| Counsel of Abigail | purple Enhancement | 1/3 | Interrupt the battle. You may play a good Enhancement. |
| Kindness of David | purple Enhancement | 1/1 | Draw 2 cards. |

- For the learner's own negate (scene 5) use The Sword of Gideon, not Sling: Sling also discards, so it cannot show that a negated card stays on the table with its numbers. With it Samson is 12/12 against the Governors' 5/8. It is a weapon, so discard it after the battle.
- Keep these out of the learner's hand, because their wording would confuse this lesson: Barak ("May band to opponent's hero."), Shamgar ("Prevent enhancements.", lesson 3), Tola and Samuel (abilities that go off if banded to).
- Pulling: `scripts/learn/beginnings/pull.ts` writes the card images under `public/learn/cards/` and the data file. It imports lesson 1's name list only and stops on a name it cannot find, so it must take the union of every lesson's names. It needs `--env-file=.env.local` relative to the worktree, and Node here refuses an absolute path for that flag: write a three-line shell script that does `cd` to the worktree and then `exec npx tsx --env-file=.env.local --tsconfig scripts/learn/tsconfig.json scripts/learn/beginnings/pull.ts --fonts /Users/timestes/projects/redemption-tournament-tracker/tmp`.
- A lesson card whose name exactly matches a modern catalog card with right-click abilities would get those abilities on the table. Each lesson's test checks its own names; keep that test for lesson 2.

## Scenes to build the game from

These were worked out against the REG and the card numbers above. Check the numbers again against the pulled data, then arrange them into a short game. Lesson 1 runs five turns to four souls in about ten minutes; aim for the same length, and have BaboonyTim say the target at the start as lesson 1 does ("Today we play a shorter game. The first to rescue four wins."). Three or four souls are both fine with Tim. Turns that use only lesson 1 ideas should go fast: one line naming the goal, then the move.

1. **Banding, you do it.** Samson is in your territory. Deborah attacks and brings Samson: 14/14. The opponent blocks with Goliath, 12/12. Last lesson Samson needed two enhancements to beat him; with a friend he needs none. The opponent must hold no black enhancement.
2. **Banding, on defence.** Abishai (8/8) attacks, as he did when he beat Pharaoh's Horsemen in lesson 1. Egyptian Archer blocks and brings Egyptian Charioteers: 9/13. The Charioteers alone would lose (8 reaches their 8). No Evil Weapon is in battle, so the Charioteers' own ability does nothing; BaboonyTim can say so in one line.
3. **Negate, done to you, then a stalemate.** Deborah attacks and brings Samson again. The opponent blocks with The Twelve-Fingered Giant, and BaboonyTim reads the card: "Negate band abilities." Samson goes back to your territory. Deborah, 4/4, is losing to 6/12, so you play Strength: 8/8. Now neither can defeat the other. Teach the stalemate rule: the player who did not play the last card may play next, which is the opponent, who has nothing and passes. Nobody is rescued. The learner must not hold Ehud's Dagger here.
4. **An enhancement's ability, and choosing the target.** Samson attacks alone. The opponent blocks with Philistine Archer, who brings Philistine Charioteers: 9/13 against 10/10, a stalemate, and the opponent played last, so you may play. Ehud's Dagger makes Samson 12/10, still short of 13, so the numbers do not win it; the ability does. You choose the Charioteers (a good weapon does not trigger their protection), they are discarded, and 12 beats the Archer's 5. Either target wins here, which is worth saying, but allow only the one BaboonyTim names. Discard the Dagger after the battle.
5. **Negate, you do it.** Samson attacks. The opponent blocks with Philistine Governors, 2/4, and plays Sword on them: "Discard a card." They choose Samson. You get one chance to answer, and you play your negate on Samson. The Sword's words never happened; Samson stays; its 3/4 still counts (5/8 against Samson), and Samson's 10 beats 8. The opponent must hold no second black enhancement. Do not use Goliath's Armor in this lesson ("Cannot be interrupted" makes a later negate fail).
6. **The hand limit**, at the end of a learner turn where the hand is nine: a hand is cut to eight by putting a character in territory or discarding.

Each new idea should be met more than once: you do it, it is done to you, and BaboonyTim names what happened. End with a hook for lesson 3.

## What the software needs

None of this needs a game-server change. In the order I would do it:

1. **More than one lesson.** Today these are wired to lesson 1 only:
   - `LearnStart.tsx` uses `FIRST_BATTLE_LESSON_ID` three times; `startLesson` and `continueLesson` default to it. `/learn` needs a short numbered list (title, what it teaches, minutes, done or next), one primary button for the next unfinished lesson, and no locks ("Best after lesson 1" is enough).
   - `LessonComplete.tsx` has fixed next steps and no "Next lesson".
   - `firstBattle/cards.ts` exports every card in the generated file as `FIRST_BATTLE_CARDS`, and `lesson.test.ts` asserts there are exactly 44 and that each is in a lesson 1 deck. The first card added for lesson 2 breaks those tests. Move the card constants to a shared module and make each lesson's tests about its own cards.
   - `lessonGate.test.ts` asserts the registry "knows first-battle, and nothing else".
   - Starting lesson B deletes lesson A's game on the server while `/learn` may still offer "Continue" for A. Clear the other lessons' saved places when a lesson starts.
2. **Cards in battle must not stack.** Every character goes to one fixed spot and every enhancement to another (`BATTLE_CHARACTER_SPOT`, `BATTLE_ENHANCEMENT_SPOT` in `opponentDriver.ts`, used by `resolveAction` and `wrongSideRepairs` in `lessonRunner.ts`). A second character lands exactly on the first, and on touch the learner's second enhancement lands on the first one (this happens in lesson 1 today: Honey sits on Strength). Use the first free slot on the owner's half. On a phone the battle band is about 755x92 px and a card 59x83 px, so six fit on a half; Win / Lost / End sit at the band's bottom left. The test player `learnerActs` in `playLesson.ts` puts every battle card at 0.62, so vary it there too.
3. **A way for the script to show "Negated".** The table already has a note pill on a card (the right-click menu's "Negated" item calls the `set_note` reducer; it survives a move between battle and territory and clears when the card leaves play). Add a script action that sets it: the action type, `resolveAction` / `isApplied`, the driver's reducer set (`LessonReducers`, `lessonActions` in `client.tsx`), notes carried by `readLessonTable` in `app/play/lesson/lessonTable.ts`, and the test table model. The pill is about 5 px tall on a phone, so also draw a larger lesson-only stamp over any card with a note, placed with `canvas.getCardRect` the way `LessonHighlight` places its ring. Do not change how notes look in real games.
4. **A script action that moves a card** (card to a zone and seat, optional position), for acting out an ability's effect such as Samson going home when the band is negated. With it, the flag from "facts that are easy to miss" so the thinking sign stays off while the script moves cards for an ability.
5. **`'end-battle'` as a learner control**, for a stalemate that ends with no winner. The gate and the button's `data-lesson-target` exist; the control name is missing from `LessonControl`.
6. **The banner can contradict BaboonyTim.** In scene 5 the numbers say the opponent is losing while the learner is the one who may play. Either pick numbers where the banner agrees, or add a per-step banner text (the banner is drawn by `battleChromeNode` in `app/play/components/MultiplayerCanvas.tsx`).
7. **Tests.** `wholeScript.test.ts` is hand-written per lesson and its battle check asserts that a character only leaves battle when the numbers have it losing; a removal by ability breaks that on purpose, so the check needs an exception the script declares. The test table model mirrors the reducers by hand and lacks notes.

`MultiplayerCanvas.tsx` is about 12,000 lines and shared with real games. Keep changes there small and guarded by the lesson gate, and afterwards check a goldfish game (`/goldfish`, no account needed) still plays.

## Known flaws in lesson 1 you may meet (not part of this job unless cheap)

On a phone the ring and the top half of a territory card can sit under the battle band; the initiative banner is clipped at some steps on a phone; Escape does not close "Leave the lesson?"; the camera buttons (Fit / Theirs / Mine) are live during a lesson and overlap on a phone; the card BaboonyTim points at is too small to read on a phone. One reload in about 160 once showed "The lesson can't start right now" and could not be reproduced.

## Checking your work

- `npm --prefix /Users/timestes/projects/rtt-learn-to-play exec -- vitest run --root /Users/timestes/projects/rtt-learn-to-play app/learn app/play/lesson` (167 tests pass today) and `npm --prefix /Users/timestes/projects/rtt-learn-to-play exec -- tsc --noEmit -p /Users/timestes/projects/rtt-learn-to-play/tsconfig.json` (clean today).
- Play both lessons end to end in a real browser with Playwright (`node_modules/playwright` is installed) at 1280x800 with a mouse and 844x390 with touch, using the debug hooks above. Konva fires `tap`, not `click`, on touch. Look at screenshots of every new thing: two characters side by side in battle, the "Negated" stamp, the stalemate, the `/learn` list, "Next lesson". Reload once mid-lesson in each lesson and confirm the place is kept.
- A driver script from the earlier work may still exist at `/private/tmp/claude-501/-Users-timestes-projects-redemption-tournament-tracker/120db900-1282-4f39-9d3a-ccd6b97fbec1/scratchpad/lesson-run.mjs` (arguments: `desktop` or `touch`, an output folder, a base URL). That folder is temporary; if it is gone, write your own.

## Report back

Say what you built, the turn-by-turn game you settled on and why, what you checked in a browser and at which sizes, what you did not check, any rule you were unsure of, any card you wished existed, and every decision you made that Tim might want to reverse. Report failures plainly.

## Lesson 3, for context only

Prevent and interrupt, built on the same parts. Scenes already worked out: Shamgar ("Prevent enhancements.") attacks and the opponent's Sword does nothing but still adds its numbers; the opponent's Jashobeam's Spear ("Prevent the next evil card played in battle.") stops only your next card; the opponent's Philistine Chariots ("Interrupt the battle. Draw 2 cards. You may play an Evil Enhancement.") pause your Dagger, and then it carries on anyway; your Egyptian Chariots pause their Five Smooth Stones and you discard the Stones in the pause. Lesson 3 will want the same "Negated" stamp with other words ("Prevented", "Interrupted"), so make the stamp take its text from the note.
