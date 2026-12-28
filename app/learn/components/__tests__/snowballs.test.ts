import { describe, expect, it } from 'vitest';
import { FLOOR, HEAD_FLOOR } from '../bananaFall';
import { hitsEyes, nearestOnHim } from '../snowballs';

describe('where a snowball is aimed', () => {
  it('is where he was tapped, anywhere on him', () => {
    for (const at of [
      { x: 0.45, y: 0.4 }, // an eye
      { x: 0.5, y: 0.7 }, // his belly
      { x: 0.22, y: 0.87 }, // a foot
      { x: 0.53, y: 0.12 }, // his hat
    ]) {
      expect(nearestOnHim(at)).toEqual(at);
    }
  });

  it('is on him when the pointer is not', () => {
    const left = nearestOnHim({ x: -3, y: 0.3 });
    expect(left.x).toBeGreaterThan(0.1);
    expect(left.x).toBeLessThan(0.4);
    const below = nearestOnHim({ x: 0.5, y: 5 });
    expect(below.x).toBeCloseTo(0.5);
    expect(below.y).toBeLessThanOrEqual(FLOOR);
  });

  it('stays on his head where only his head shows', () => {
    expect(nearestOnHim({ x: 0.3, y: 0.9 }, HEAD_FLOOR).y).toBeLessThan(HEAD_FLOOR);
  });
});

describe('a snowball in the eyes', () => {
  it('is one on his glasses, and not on his hat, belly or feet', () => {
    expect(hitsEyes({ x: 0.43, y: 0.41 })).toBe(true);
    expect(hitsEyes({ x: 0.57, y: 0.42 })).toBe(true);
    for (const y of [0.14, 0.56, 0.7, 0.87]) expect(hitsEyes({ x: 0.5, y })).toBe(false);
  });
});
