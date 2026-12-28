// How long the scripted opponent takes over a move, and how long a line of
// Tim's stays up afterwards. Pure numbers: the React glue does the waiting.
//
// An opponent step runs in this order. The "thinking" indicator shows; after
// a first pause the first action lands and the step's line appears with it;
// each later action follows its own shorter pause; once the last has landed
// the line stays for the rest of its reading time, and the lesson moves on.
//
// A step that acts out a card's ability (`abilityEffect`) shows no indicator
// and has no first pause: every one of its actions follows the shorter pause.
//
// A step that stops for the learner (`waitForNext`) has no reading time at
// its end. `after`: once the last action has landed its line shows Next and
// waits. `before`: its line and Next come first; the actions then run like an
// ability's (no indicator, the shorter pause, counted from when the line
// appeared, so a Next after a read is acted on at once) and the lesson moves
// on as the last one lands.

import { TRAVEL_MS } from '@/app/play/lib/cardTravel';

/** The pause before an opponent step's first action is somewhere in this
 *  range: long enough to read as thinking, short enough not to drag. */
export const THINK_FIRST_MIN_MS = 1200;
export const THINK_FIRST_MAX_MS = 1800;
/** The pause before each later action of the same step: the card before it
 *  travels to its place and lies there a moment, long enough for a line that
 *  waits for the table to come to rest (lineHold.ts) to come up. */
export const THINK_NEXT_MS = TRAVEL_MS + 450;
/** The least time an opponent step's last move is left on show, once its card
 *  has travelled there, before the lesson moves on, whatever is left of the
 *  line's reading time. */
export const LAST_MOVE_ON_SHOW_MS = TRAVEL_MS + 700;

/**
 * How long the opponent thinks before an action. `roll` (0 to 1, for example
 * Math.random()) picks the spot in the first-action range, so two turns do
 * not tick over at exactly the same beat.
 */
export function thinkingPauseMs(firstAction: boolean, roll: number): number {
  if (!firstAction) return THINK_NEXT_MS;
  const spot = Math.min(1, Math.max(0, roll));
  return Math.round(THINK_FIRST_MIN_MS + (THINK_FIRST_MAX_MS - THINK_FIRST_MIN_MS) * spot);
}

/** Time to read a line. The bubble types at about 50 characters a second;
 *  this allows for that and a read-through. */
export function readingTimeMs(text: string): number {
  return Math.min(6000, Math.max(1600, 600 + text.length * 50));
}

/**
 * How much longer an opponent step stays up once its last action has landed:
 * what is left of the line's reading time (`shownForMs` is how long the line
 * has been showing), and never less than a look at the move itself. A step
 * with no line (`text` empty) gets only that look.
 */
export function lingerMs(text: string, shownForMs: number): number {
  const leftToRead = text ? readingTimeMs(text) - Math.max(0, shownForMs) : 0;
  return Math.max(LAST_MOVE_ON_SHOW_MS, leftToRead);
}
