import { describe, expect, it } from 'vitest';
import { hasParalyzedBadge, paralyzedBadgeLayout } from '../paralyzedBadge';

describe('the padlock on a paralyzed card', () => {
  it('is for the note "Paralyzed", however it was typed, and no other', () => {
    for (const note of ['Paralyzed', 'paralyzed', ' PARALYZED\n']) expect(hasParalyzedBadge(note)).toBe(true);
    for (const note of ['', 'Negated', 'Paralyzed until turn 5', 'Not paralyzed', null, undefined]) expect(hasParalyzedBadge(note)).toBe(false);
  });

  it('stays on the card, whatever its size, and big enough to see on a phone', () => {
    for (const width of [30, 59, 84, 140]) {
      const height = width * 1.4;
      const { x, y, radius } = paralyzedBadgeLayout(width, height);
      expect(radius).toBeGreaterThanOrEqual(10);
      expect(x + radius).toBeLessThanOrEqual(width);
      expect(x - radius).toBeGreaterThan(0);
      expect(y + radius).toBeLessThan(height);
    }
  });

  // On a phone the battle zone covers the top half of the cards in both territories.
  it('shows below the middle of a card, on a phone and up', () => {
    for (const width of [52, 59, 84, 140]) {
      const height = width * 1.4;
      const { y, radius } = paralyzedBadgeLayout(width, height);
      expect(y - radius).toBeGreaterThanOrEqual(height * 0.49);
    }
  });
});
