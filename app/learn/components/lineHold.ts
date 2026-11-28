// When the line on show may change. Pure, so it is tested in node.
//
// Tim's bubble and the ring take their places from where things are on the
// table. A line that came up while the table was still moving (cards gliding
// home after a battle, a draw landing in the hand, the battle zone opening, a
// card the learner has just let go of) took a place for a half-moved table,
// and hopped when the rest arrived. So what is drawn changes only when the
// table is at rest: until then the line before stays up, in its place, and
// the new one then appears at its own place in one step, ring and all.
//
// It costs an ordinary Next nothing: with nothing moving, the new line may be
// shown at once.

import type { NextMove } from '../runner/lessonRunner';

/** Nothing on the table has moved for this long: it is at rest. */
export const STILL_MS = 160;
/** A table that never comes to rest cannot hold a line back for longer than this. */
export const HOLD_MAX_MS = 1500;

export interface HoldClock {
  /** How long the new line has been waiting to be shown. */
  waitedMs: number;
  /** How long it is since anything on the table last moved. */
  stillMs: number;
  /** The lesson is not about to move anything itself (see isCalm). */
  calm: boolean;
}

/** Whether a line that is waiting may be shown now. */
export function mayShowLine({ waitedMs, stillMs, calm }: HoldClock): boolean {
  return waitedMs >= HOLD_MAX_MS || (calm && stillMs >= STILL_MS);
}

/**
 * Whether the runner's answer is one the table will stay put under. A turn
 * bar it is about to move, or a card it is about to put back, will move the
 * table in a moment. While it waits on the learner it has to have seen the
 * table as it is now (`caughtUp`): a card just dropped is on the table a
 * moment before the runner says what comes of it. An opponent's next move
 * comes after a pause, and its line is there to be read meanwhile.
 */
export function isCalm(next: NextMove['kind'], caughtUp: boolean): boolean {
  if (next === 'opponent' || next === 'linger') return true;
  return next === 'wait' && caughtUp;
}

/**
 * Whether a move the line on show opened has been made: a card that could be
 * moved when the line came up (`opened`, by card id) can no longer be
 * (`openNow`). The line has done its job, and its ring is not drawn on the
 * card where it has landed while the lesson works out what comes next.
 */
export function moveMade(opened: string[], openNow: string[]): boolean {
  return opened.some((id) => !openNow.includes(id));
}
