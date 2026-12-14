import { describe, it, expect } from 'vitest';
import { territoryCardFitScale } from '../territoryCardFit';

// 1920x1080 Standard profile: a 98x137 card, a 300px idle territory that the
// battle band squeezes to 227px.
const CARD = { cardWidth: 98, cardHeight: 137 };
const ZONE_WIDTH = 1600;
const IDLE = 300;
const BATTLE = 227;

const fit = (positions: Array<{ x: number; y: number }>, zoneHeight = BATTLE) =>
  territoryCardFitScale(positions, CARD, ZONE_WIDTH, zoneHeight, IDLE);

describe('territoryCardFitScale', () => {
  it('leaves cards full size when the territory is not squeezed', () => {
    expect(fit([{ x: 0, y: 0 }, { x: 0, y: 0.5 }], IDLE)).toBe(1);
  });

  it('leaves an empty territory alone', () => {
    expect(fit([])).toBe(1);
  });

  it('leaves a single top row full size: it still fits', () => {
    expect(fit([{ x: 0, y: 0.05 }, { x: 0.1, y: 0.05 }])).toBe(1);
  });

  it('shrinks two rows just enough that the second row clears the first', () => {
    const s = fit([{ x: 0, y: 0 }, { x: 0, y: 0.5 }]);
    expect(s).toBeCloseTo((0.5 * BATTLE) / 137, 4);
    // The second row's top sits exactly on the first row's bottom.
    expect(0.5 * BATTLE).toBeGreaterThanOrEqual(0 + s * 137 - 1e-9);
    // And it still ends inside the squeezed territory.
    expect(0.5 * BATTLE + s * 137).toBeLessThanOrEqual(BATTLE + 1e-9);
  });

  it('cards in different columns do not push each other smaller', () => {
    const sameColumn = fit([{ x: 0, y: 0 }, { x: 0, y: 0.46 }]);
    const apart = fit([{ x: 0, y: 0 }, { x: 0.3, y: 0.46 }]);
    expect(sameColumn).toBeCloseTo((0.46 * BATTLE) / 137, 4);
    // Apart, only the bottom edge matters.
    expect(apart).toBeCloseTo((0.54 * BATTLE) / 137, 4);
  });

  it('cards the player stacked on purpose do not force a tiny size', () => {
    // 15px apart at full size: they already overlap, so that is the intent.
    expect(fit([{ x: 0, y: 0 }, { x: 0, y: 0.05 }])).toBe(1);
  });

  it('shrinks rows that only barely overlap at full size', () => {
    // From a real game: two rows a few pixels into each other outside battle
    // were read as a deliberate stack, and overlapped by a quarter in it.
    const s = territoryCardFitScale(
      [{ x: 0, y: 0.013 }, { x: 0, y: 0.429 }],
      { cardWidth: 91, cardHeight: 127 },
      1350,
      228,
      300,
    );
    expect(s).toBeCloseTo(228 / 300, 6);
  });

  it('never shrinks more than the territory itself did', () => {
    // 136.5px apart at idle counts as clear (half-pixel slack), and on its own
    // would ask for slightly less than 227/300.
    expect(fit([{ x: 0, y: 0 }, { x: 0, y: 0.455 }])).toBeCloseTo(BATTLE / IDLE, 6);
  });
});
