import { describe, expect, it } from 'vitest';
import { HOLD_MAX_MS, STILL_MS, isCalm, mayShowLine, moveMade } from '../lineHold';

describe('mayShowLine', () => {
  it('shows a new line at once when nothing has moved lately: an ordinary Next waits for nothing', () => {
    expect(mayShowLine({ waitedMs: 0, stillMs: 5000, calm: true })).toBe(true);
  });

  it('holds it while the table is still moving', () => {
    expect(mayShowLine({ waitedMs: 300, stillMs: 0, calm: true })).toBe(false);
    expect(mayShowLine({ waitedMs: 300, stillMs: STILL_MS - 1, calm: true })).toBe(false);
    expect(mayShowLine({ waitedMs: 300, stillMs: STILL_MS, calm: true })).toBe(true);
  });

  it('holds it on a still table while the lesson is about to move something', () => {
    expect(mayShowLine({ waitedMs: 300, stillMs: 5000, calm: false })).toBe(false);
  });

  it('never holds it for longer than the cap', () => {
    expect(mayShowLine({ waitedMs: HOLD_MAX_MS, stillMs: 0, calm: false })).toBe(true);
  });
});

describe('isCalm', () => {
  it('is calm while waiting on the learner, once the runner has seen the table as it is', () => {
    expect(isCalm('wait', true)).toBe(true);
    expect(isCalm('wait', false)).toBe(false);
  });

  it('is not calm while the turn bar is being moved or a card is being put back', () => {
    expect(isCalm('setPhase', true)).toBe(false);
    expect(isCalm('repair', true)).toBe(false);
  });

  it('is calm through the pause before an opponent\'s move, and while its line is left up', () => {
    expect(isCalm('opponent', false)).toBe(true);
    expect(isCalm('linger', false)).toBe(true);
  });
});

describe('moveMade', () => {
  it('is false while every card the line opened can still be moved', () => {
    expect(moveMade([], [])).toBe(false);
    expect(moveMade(['samson'], ['samson'])).toBe(false);
    // A move that opens later is not one that was made.
    expect(moveMade(['samson'], ['samson', 'strength'])).toBe(false);
  });

  it('is true once one of them has been moved, whichever of two it was', () => {
    expect(moveMade(['samson'], [])).toBe(true);
    expect(moveMade(['archer', 'charioteers'], ['charioteers'])).toBe(true);
  });
});
