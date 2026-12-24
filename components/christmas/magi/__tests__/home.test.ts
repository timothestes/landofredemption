import { describe, expect, it } from 'vitest';
import { STEP } from '../game';
import { HOME_X, litBy, newHome, stepHome } from '../home';

/** Walks home hiding whenever a light would be on them within `warning` seconds, walking or standing. */
function walk(warning: number) {
  const h = newHome();
  let caught = 0;
  while (!h.done && h.time < 120) {
    h.held = [0, 0.25, 0.5, 0.75, 1].some((k) => {
      const t = warning * k;
      return litBy(h.dist, h.time + t) !== -1 || litBy(h.dist + 150 * t, h.time + t) !== -1;
    });
    const was = h.seen;
    stepHome(h, STEP);
    if (h.seen > was) caught += 1;
  }
  return { ...h, caught };
}

describe('the walk home', () => {
  it.each([0.3, 0.45, 0.6])('can be made unseen by hiding %s s before the light', (warning) => {
    const h = walk(warning);
    expect(h.caught).toBe(0);
    expect(h.dist).toBeGreaterThanOrEqual(HOME_X);
    expect(h.time).toBeLessThan(60);
  });

  it('sends them back when they are seen, and never past where they were', () => {
    const h = newHome();
    let furthest = 0;
    while (h.seen === 0) {
      stepHome(h, STEP);
      furthest = h.dist;
    }
    while (h.seen > 0) stepHome(h, STEP);
    expect(h.dist).toBeLessThan(furthest);
    for (let t = 0; t < 1; t += STEP) stepHome(h, STEP);
    expect(h.seen).toBe(0);
  });

  it('keeps hidden men still and safe', () => {
    const h = { ...newHome(), dist: 620, cloak: 1, held: true };
    for (let t = 0; t < 12; t += STEP) stepHome(h, STEP);
    expect(h.dist).toBe(620);
    expect(h.seen).toBe(0);
  });
});
