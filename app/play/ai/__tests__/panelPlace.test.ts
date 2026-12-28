import { describe, expect, it } from 'vitest';
import { panelPlace } from '../GamePanel';

describe('where the panel lies', () => {
  it.each([
    ['a desktop', { left: 8, top: 560, width: 940, height: 68 }, 576, false],
    ['a small laptop', { left: 8, top: 480, width: 840, height: 60 }, 500, false],
    ['a phone', { left: 4, top: 230, width: 630, height: 41 }, 353, true],
  ])('is centered on the hand and clear of the label on %s', (_, row, center, compact) => {
    const { left, width } = panelPlace(row, center, compact);
    expect(left + width / 2).toBeCloseTo(center);
    expect(left + width).toBeLessThanOrEqual(row.left + row.width - (compact ? 60 : 118));
    // Room for the Lost Souls.
    expect(left - row.left).toBeGreaterThan(140);
  });

  it('gives up the center, not the label, where there is no room', () => {
    const { left, width } = panelPlace({ left: 0, top: 0, width: 700, height: 60 }, 420, false);
    expect(width).toBe(440);
    expect(left + width).toBe(700 - 118);
  });
});
