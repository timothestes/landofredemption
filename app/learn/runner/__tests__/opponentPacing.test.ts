import { describe, expect, it } from 'vitest';
import { STILL_MS } from '@/app/learn/components/lineHold';
import { TRAVEL_MS } from '@/app/play/lib/cardTravel';
import {
  LAST_MOVE_ON_SHOW_MS,
  THINK_FIRST_MAX_MS,
  THINK_FIRST_MIN_MS,
  THINK_NEXT_MS,
  lingerMs,
  readingTimeMs,
  thinkingPauseMs,
} from '../opponentPacing';

describe('opponent pacing: thinking', () => {
  it('thinks 1.2 to 1.8 seconds before a first action', () => {
    expect(THINK_FIRST_MIN_MS).toBe(1200);
    expect(THINK_FIRST_MAX_MS).toBe(1800);
    expect(thinkingPauseMs(true, 0)).toBe(1200);
    expect(thinkingPauseMs(true, 0.5)).toBe(1500);
    expect(thinkingPauseMs(true, 1)).toBe(1800);
    for (let roll = 0; roll < 1; roll += 0.07) {
      const ms = thinkingPauseMs(true, roll);
      expect(ms).toBeGreaterThanOrEqual(1200);
      expect(ms).toBeLessThanOrEqual(1800);
    }
  });

  it('stays inside the range whatever it is handed', () => {
    expect(thinkingPauseMs(true, -3)).toBe(1200);
    expect(thinkingPauseMs(true, 7)).toBe(1800);
  });

  it('lets a card land and the table come to rest before each later action, with no variation', () => {
    expect(THINK_NEXT_MS).toBeGreaterThan(TRAVEL_MS + STILL_MS + 200);
    expect(thinkingPauseMs(false, 0)).toBe(THINK_NEXT_MS);
    expect(thinkingPauseMs(false, 0.99)).toBe(THINK_NEXT_MS);
  });
});

describe('opponent pacing: how long the line stays once the last action has landed', () => {
  const line = 'This time your opponent blocks with Goliath!';

  it('is the whole reading time for a line that has only just appeared', () => {
    expect(lingerMs(line, 0)).toBe(readingTimeMs(line));
  });

  it('is what is left of the reading time when the line appeared with an earlier action', () => {
    expect(lingerMs(line, 1000)).toBe(readingTimeMs(line) - 1000);
  });

  it('is never less than a look at the last move', () => {
    expect(lingerMs(line, readingTimeMs(line) - 10)).toBe(LAST_MOVE_ON_SHOW_MS);
    expect(lingerMs(line, 60_000)).toBe(LAST_MOVE_ON_SHOW_MS);
  });

  it('is only that look when the step has no line', () => {
    expect(lingerMs('', 0)).toBe(LAST_MOVE_ON_SHOW_MS);
  });

  it('treats a clock that ran backwards as no time passed', () => {
    expect(lingerMs(line, -500)).toBe(readingTimeMs(line));
  });
});
