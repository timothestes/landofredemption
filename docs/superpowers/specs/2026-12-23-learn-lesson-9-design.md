# Learn to Play, lesson 9: First strike and paralyze

The first **Advanced** drill on the course roadmap (`2026-11-28-learn-roadmap.md`): not a whole game but a few minutes on a board already under way.

**Status: approved by Tim, 2026-12-23**, and built in `app/learn/lessons/firstStrike/`. The script's header comment has the drill turn by turn and the rules with their pages.

## What Tim decided

- An enhancement's strength counts for first strike.
- Goliath stays paralyzed after Elhanan is discarded.
- This is lesson 9. Mass banding becomes 10 and the rest shift by one: 14 places.
- A Paralyzed icon, in normal games too.

## What it teaches

| Turn | Who | What it teaches | The learner's call |
|---|---|---|---|
| 1 | Learner | **Paralyze.** Elhanan (10 / 10) keeps a blocker out of battle | Goliath is right; Pharaoh's Horsemen are a trap, explained and taken back |
| 2 | Opponent | **Paralyze lasts.** Christian Martyr discards Elhanan, and Goliath stays paralyzed | None |
| 3 | Learner | **First strike.** Gideon (6 / 6) and Pharaoh's Horsemen (7 / 6) would both fall | Shamgar's Oxgoad wins; Samson's Strength is refused with the numbers |

It starts at two souls each and ends 4 to 2.

## New on the table

- **A lesson can begin mid-game** (`Lesson.start`). The deal is as always; then the runner moves the named cards into place with the game server's own moves, under a "Setting up the table" cover, before the first line. No game server change. A reload part-way carries on.
- **"Paralyzed" in the card menus**, beside "Negated", for one card or several, in every game. It writes the note "Paralyzed", drawn as a padlock on a slightly greyed card (`app/shared/utils/paralyzedBadge.ts`). "Clear note" takes it off. A card has one note, so it cannot be marked Negated and Paralyzed at once.
- The padlock over a stamp was the project's pick, and Tim may still change it. To swap, add `PARALYZED` to the stamp words in `app/shared/utils/negatedStamp.ts`; a stamped note never gets the padlock.
- The battle banner works from the numbers alone and knows no first strike, so the steps after the Oxgoad give it their own line.

## Cards

New to the lessons: Shamgar's Oxgoad (already in Beginnings: gold weapon, 6 / 0, "Hero has first strike.").

## Not in this lesson

First strike on both sides or on an Evil Character, healing, and a paralyze with a time limit.
