import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { FLOOR, HEAD, HEAD_FLOOR, atRest, dropBanana, dropOnHead, reachBelow, stepBanana, type Banana } from '../bananaFall';
import { frameSetFor } from '../baboonyTimFrames';

const PUBLIC_DIR = fileURLToPath(new URL('../../../../public', import.meta.url));
const FRAME_DT = 1 / 60;

/** Runs a banana for `seconds` at 60 frames a second: every position, and how many times it bonked him. */
function fall(start: Banana, seconds = 4, dt = FRAME_DT) {
  const path: Banana[] = [start];
  let bonks = 0;
  let banana = start;
  for (let t = 0; t < seconds; t += dt) {
    const step = stepBanana(banana, dt);
    banana = step.banana;
    if (step.bonked) bonks += 1;
    path.push(banana);
  }
  return { path, bonks, end: banana };
}

const over = (x: number, angle = 0): Banana => ({ x, y: -1, vx: 0, vy: 0, angle, spin: 200, grounded: false });

describe('a falling banana', () => {
  it('bonks him once when it falls on his head, then rolls off and lies still on the ground', () => {
    const { bonks, end } = fall(over(0.52));
    expect(bonks).toBe(1);
    expect(atRest(end)).toBe(true);
    expect(end.y).toBeCloseTo(FLOOR - reachBelow(end.angle));
    // Off to the side of him, not balanced on his head.
    expect(Math.abs(end.x - HEAD.x)).toBeGreaterThan(0.15);
  });

  it('misses him when it falls wide, and still lands', () => {
    const { bonks, end } = fall(over(0.12));
    expect(bonks).toBe(0);
    expect(atRest(end)).toBe(true);
  });

  it('never sinks into the ground or leaves his box sideways', () => {
    for (let seed = 0; seed < 40; seed++) {
      let n = seed + 1;
      const random = () => ((n = (n * 16807) % 2147483647) / 2147483647);
      for (const { x, y, angle } of fall(dropBanana(-1.5, random)).path) {
        expect(y + reachBelow(angle)).toBeLessThanOrEqual(FLOOR + 1e-9);
        expect(x).toBeGreaterThan(0);
        expect(x).toBeLessThan(1);
      }
    }
  });

  it('lies still within three seconds wherever it starts', () => {
    for (let seed = 0; seed < 40; seed++) {
      let n = seed + 7;
      const random = () => ((n = (n * 16807) % 2147483647) / 2147483647);
      expect(atRest(fall(dropBanana(-1.5, random), 3).end)).toBe(true);
    }
  });

  it('always bonks him when let go over his head, however high up', () => {
    for (let seed = 0; seed < 40; seed++) {
      let n = seed + 3;
      const random = () => ((n = (n * 16807) % 2147483647) / 2147483647);
      for (const fromY of [-0.4, -3]) expect(fall(dropOnHead(fromY, random)).bonks).toBeGreaterThan(0);
    }
  });

  it('lands the same at 30 frames a second as at 60', () => {
    const smooth = fall(over(0.2), 3).end;
    const choppy = fall(over(0.2), 3, 1 / 30).end;
    expect(atRest(choppy)).toBe(true);
    expect(choppy.y).toBeCloseTo(smooth.y, 2);
  });
});

describe('where he is in the drawing', () => {
  // Fails when he is exported again somewhere else in the frame.
  it.each([frameSetFor('body', 'happy').rest, frameSetFor('body', 'angry').rest])(
    'his head and the ground line up with %s',
    async (frame) => {
      const size = 1000;
      const data = await sharp(path.join(PUBLIC_DIR, frame)).resize(size, size).ensureAlpha().raw().toBuffer();
      const opaque = (x: number, y: number) => data[(Math.round(y * size) * size + Math.round(x * size)) * 4 + 3] > 128;
      // The top of his head, either side of the tuft: drawn just inside the circle, nothing just outside it.
      for (const deg of [-135, -120, -60, -45]) {
        const [cx, cy] = [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)];
        expect(opaque(HEAD.x + cx * HEAD.r * 0.85, HEAD.y + cy * HEAD.r * 0.85), `${deg} inside`).toBe(true);
        expect(opaque(HEAD.x + cx * HEAD.r * 1.2, HEAD.y + cy * HEAD.r * 1.2), `${deg} outside`).toBe(false);
      }
      // Nothing of him below the ground, and his feet reach it.
      let lowest = 0;
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x += 4) if (opaque(x / size, y / size)) lowest = y / size;
      expect(Math.abs(lowest - FLOOR)).toBeLessThan(0.01);
    },
  );
});

describe('bananas on the head alone', () => {
  it('bonk him and come to rest at the bottom of his drawing, not down where his feet would be', () => {
    let banana = over(0.52);
    let bonks = 0;
    for (let t = 0; t < 4; t += FRAME_DT) {
      const step = stepBanana(banana, FRAME_DT, HEAD_FLOOR);
      banana = step.banana;
      if (step.bonked) bonks += 1;
    }
    expect(bonks).toBe(1);
    expect(atRest(banana)).toBe(true);
    expect(banana.y).toBeCloseTo(HEAD_FLOOR - reachBelow(banana.angle));
  });
});
