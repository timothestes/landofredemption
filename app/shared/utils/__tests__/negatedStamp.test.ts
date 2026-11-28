import { describe, expect, it } from 'vitest';
import { isNegatedNote, negatedStampLayout } from '../negatedStamp';

describe('which note is stamped', () => {
  it('is "Negated", however it was typed', () => {
    for (const note of ['Negated', 'negated', 'NEGATED', '  Negated ', 'nEgAtEd\n']) {
      expect(isNegatedNote(note)).toBe(true);
    }
  });

  it('is no other note, and no missing one', () => {
    for (const note of ['', 'Prevented', 'Negated!', 'Not negated', 'Negated by Samson', null, undefined]) {
      expect(isNegatedNote(note)).toBe(false);
    }
  });
});

describe('the stamp across a negated card', () => {
  const PHONE_CARD = 59;
  const DESKTOP_CARD = 84;

  it('is a little wider than the card, with letters that fit it', () => {
    for (const cardWidth of [PHONE_CARD, DESKTOP_CARD, 140]) {
      const plate = negatedStampLayout(cardWidth);
      expect(plate.width).toBeCloseTo(cardWidth * 1.16, 5);
      // Seven capitals at 0.74em each, inside the plate.
      expect(7 * 0.74 * plate.fontSize).toBeLessThan(plate.width);
      expect(plate.height).toBeGreaterThan(plate.fontSize);
    }
  });

  it('has letters a learner can read on a phone, and bigger ones on a bigger card', () => {
    expect(negatedStampLayout(PHONE_CARD).fontSize).toBeGreaterThanOrEqual(11);
    expect(negatedStampLayout(DESKTOP_CARD).fontSize).toBeGreaterThan(negatedStampLayout(PHONE_CARD).fontSize);
  });

  it('grows past a small card instead of shrinking the letters under 8px', () => {
    const plate = negatedStampLayout(30);
    expect(plate.fontSize).toBe(8);
    expect(plate.width).toBeGreaterThan(30 * 1.16);
    expect(7 * 0.74 * plate.fontSize).toBeLessThan(plate.width);
  });
});
