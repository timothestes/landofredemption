import { describe, expect, it } from 'vitest';
import { LESSONS } from '../registry';
import type { Bubble, Step } from '../types';

// What holds for BaboonyTim's lines in every lesson.

const bubblesOf = (step: Step): Bubble[] =>
  step.kind === 'say' ? step.bubbles : 'bubble' in step && step.bubble ? [step.bubble] : [];

describe("BaboonyTim's lines, course-wide", () => {
  // Tim, 12/03: "I don't think we need to grey out the screen to point out
  // the new 3 cards that were drawn each turn."
  it('leave the table bright when they show the learner the cards they drew', () => {
    const drawn = LESSONS.flatMap(({ lesson }) =>
      lesson.steps.flatMap(bubblesOf).filter((b) => b.text === 'Your turn. These are the three cards you drew.'));
    expect(drawn.length).toBeGreaterThanOrEqual(8);
    for (const b of drawn) expect(b.dim).toBe(false);
  });
});
