import { describe, expect, it } from 'vitest';
import { STEP } from '../game';
import { CAMEL_X, CAUGHT_FOR, DRAW, FURTHEST, GUARDS, HEAPS, HOME_STONES, HOME_X, HUDDLE, NEAREST, OUT, POSTS, REACH, WALLS, behind, drawBack, letGo, newHome, seenBy, stepHome, throwAhead, type Home } from '../home';

/** How far to throw, where it does not matter. */
const THROW = 300;

const wait = (h: Home, seconds: number) => {
  for (let t = 0; t < seconds; t += STEP) stepHome(h, STEP);
  return h;
};

/** Walks straight to `to`, and gives the walk as it is then, or null if a guard saw anything of it. */
function walk(from: Home, to: number): Home | null {
  const h = structuredClone(from);
  h.way = to > h.dist ? 1 : -1;
  while ((to - h.dist) * h.way > 0 && h.phase === 'walking') {
    stepHome(h, STEP);
    if (h.noticed > 0) return null;
  }
  h.way = 0;
  return h;
}

/** Waits behind the wall for a moment to go on to `to`, and goes. */
function sneak(from: Home, to: number, patience = 14): Home | null {
  const h = structuredClone(from);
  for (let t = 0; t < patience; t += 0.2) {
    const there = walk(h, to);
    if (there) return there;
    wait(h, 0.2);
  }
  return null;
}

/** The guards who do not walk a round. */
const STANDING = GUARDS.filter(({ a, b }) => a === b);
const stops = [...WALLS.map((_, i) => behind(i)), HOME_X];

describe('the walk home', () => {
  it('can be walked unseen from wall to wall, with a stone wherever a guard stands still', () => {
    let h: Home = newHome();
    let thrown = 0;
    for (const to of stops) {
      let there = sneak(h, to);
      // One stone to lure the guard, and another if a second one came along.
      for (let n = 0; n < 2 && !there; n++) {
        if (n > 0) wait(h, 2);
        throwAhead(h, THROW);
        thrown += 1;
        there = sneak(h, to, n > 0 ? 14 : 3);
      }
      expect(there, `on the way to ${to}`).not.toBe(null);
      h = there!;
    }
    expect(h.phase).toBe('home');
    expect(h.men.length).toBe(3);
    expect(thrown).toBeGreaterThanOrEqual(STANDING.length);
    expect(thrown).toBeLessThanOrEqual(2 * STANDING.length);
  });

  it('has a heap of stones before each guard who stands still, with nothing in between that needs one', () => {
    STANDING.forEach(({ a }, i) => {
      expect(HEAPS[i]).toBeLessThan(a);
      expect(HEAPS[i]).toBeGreaterThan(i ? STANDING[i - 1].a : 0);
    });
    const h = newHome();
    h.dist = HEAPS[0] - 30;
    h.guards = [];
    h.way = 1;
    wait(h, 0.4);
    expect(h.stones).toBe(HOME_STONES);
  });

  it('hides men behind a wall from a guard who walks right past', () => {
    const h = newHome();
    h.dist = behind(0);
    wait(h, 20);
    expect(h.noticed).toBe(0);
    expect(h.men.length).toBe(3);
  });

  it('draws a guard to where a stone falls, and lets him go back', () => {
    const h = newHome(2);
    h.stones = 1;
    const post = STANDING[0].a;
    const guard = () => h.guards[GUARDS.indexOf(STANDING[0])];
    wait(h, 0.1);
    expect(guard()).toMatchObject({ x: post, face: -1 });
    throwAhead(h, THROW);
    wait(h, 3);
    expect(guard()).toMatchObject({ x: behind(2) + THROW, face: 1 });
    wait(h, 6);
    expect(guard()).toMatchObject({ x: post, face: -1 });
    h.stones = 0;
    throwAhead(h, THROW);
    expect(h.flying).toBe(null);
  });

  /** Walks out into the light after the first stone heap. */
  function getCaught(h: Home) {
    h.way = 1;
    while (h.phase === 'walking') stepHome(h, STEP);
    return h;
  }

  it('costs a wise man to be caught, puts the others back behind the last wall, and ties him up further on', () => {
    const h = getCaught(newHome(2));
    expect(h.men).toEqual(['frankincense', 'myrrh']);
    expect(h.tied).toEqual([{ gift: 'gold', x: POSTS[0] }]);
    wait(h, CAUGHT_FOR + 0.1);
    expect(h.phase).toBe('walking');
    expect(h.dist).toBe(behind(2));
  });

  it('sets a man free when they reach him', () => {
    const h = getCaught(newHome(2));
    wait(h, CAUGHT_FOR + 0.1);
    h.guards = [];
    h.dist = POSTS[0] - 40;
    h.way = 1;
    wait(h, 0.5);
    expect(h.men).toEqual(['frankincense', 'myrrh', 'gold']);
    expect(h.tied).toEqual([]);
  });

  it('is lost with the third man, and starts again from the last wall with all three', () => {
    const h = newHome(2);
    for (let i = 0; i < 3; i++) {
      getCaught(h);
      wait(h, CAUGHT_FOR + 0.1);
    }
    expect(h.phase).toBe('lost');
    const again = newHome(h.wall);
    expect(again.dist).toBe(behind(2));
    expect(again.men.length).toBe(3);
    expect(again.stones).toBe(HOME_STONES);
  });

  it('can be gone on with from any wall', () => {
    WALLS.forEach((_, i) => {
      const h = newHome(i);
      const to = stops[i + 1];
      const plain = sneak(h, to);
      if (!plain) {
        expect(h.stones).toBe(HOME_STONES);
        throwAhead(h, THROW);
      }
      expect(plain ?? sneak(h, to), `from wall ${i}`).not.toBe(null);
    });
  });

  it('has a hood up for each man no guard can see, and for no one else, on the way in and out from either side', () => {
    const wall = WALLS[1];
    for (const way of [1, -1] as const) {
      const h = newHome();
      // A guard whose light is on the wall and on both sides of it.
      const lights = [
        { x: wall.to + 60, face: -1 as const, to: 'a' as const, still: 999, heard: null, out: 0 },
        { x: wall.from - 60, face: 1 as const, to: 'a' as const, still: 999, heard: null, out: 0 },
      ];
      h.guards = lights;
      h.dist = way > 0 ? wall.from - 30 : wall.to + 90;
      const flips = [0, 0, 0];
      for (let t = 0; t < 2.2; t += STEP) {
        const was = h.cover.map((man) => man.hidden);
        h.way = way;
        h.noticed = 0;
        stepHome(h, STEP);
        h.cover.forEach((man, i) => (flips[i] += man.hidden === was[i] ? 0 : 1));
        // They are seen just when someone with no hood up is in the light.
        const near = h.men.some((_, i) => {
          const x = h.dist - i * HUDDLE;
          return !h.cover[i].hidden && lights.some((g) => Math.abs(x - g.x) < 15 || ((x - g.x) * g.face > 0 && (x - g.x) * g.face < REACH));
        });
        expect(seenBy(h) !== -1).toBe(near);
      }
      // In once and out once, or still in.
      expect(Math.max(...flips)).toBeLessThanOrEqual(2);
    }
  });

  it('does not flicker for a man who steps to and fro at the end of a wall', () => {
    const h = newHome();
    h.guards = [];
    h.dist = WALLS[1].to - 4;
    wait(h, 0.1);
    let flips = 0;
    for (let n = 0; n < 20; n++) {
      const was = h.cover[0].hidden;
      h.way = n % 2 ? -1 : 1;
      wait(h, 0.08);
      flips += h.cover[0].hidden === was ? 0 : 1;
    }
    expect(flips).toBe(0);
  });

  it('has them peek over the wall, and huddle down while a light is on it', () => {
    const h = newHome(1);
    const guard = { x: h.dist + 400, face: 1 as 1 | -1, to: 'b' as const, still: 99, heard: null, out: 0 };
    h.guards = [guard];
    wait(h, 0.7);
    const { crouch } = h.cover[0];
    expect(h.cover[0]).toMatchObject({ hood: 1, low: false });
    Object.assign(guard, { x: h.dist + 100, face: -1 });
    wait(h, 0.4);
    expect(h.cover[0]).toMatchObject({ hood: 1, low: true });
    expect(h.cover[0].crouch).toBeGreaterThan(crouch + 0.2);
    expect(h.noticed).toBe(0);
  });

  it('throws further the longer they draw back, up to a point, and nothing if they are caught first', () => {
    const thrown = (seconds: number) => {
      const h = Object.assign(newHome(2), { guards: [] });
      drawBack(h);
      wait(h, seconds);
      letGo(h);
      return h.flying ? h.flying.to - h.dist : null;
    };
    expect(thrown(0)).toBe(NEAREST);
    expect(thrown(DRAW / 2)).toBeCloseTo((NEAREST + FURTHEST) / 2, -1);
    expect(thrown(DRAW * 3)).toBe(FURTHEST);

    const h = newHome(2);
    drawBack(h);
    Object.assign(h, { dist: h.guards[1].x - 60, way: 1 });
    while (h.phase === 'walking') stepHome(h, STEP);
    letGo(h);
    expect(h.flying).toBe(null);
  });

  it('knocks a guard out when a stone hits him, until he comes to', () => {
    const h = newHome(2);
    const go = (seconds: number) => {
      for (let t = 0; t < seconds; t += STEP) stepHome(h, STEP);
    };
    const g = { x: h.dist + THROW + 10, face: -1 as const, to: 'a' as const, still: 99, heard: null, out: 0 };
    h.guards = [g];
    throwAhead(h, THROW);
    go(0.75);
    expect(h.fell?.hit).toBe(true);
    expect(g.out).toBeGreaterThan(OUT - 0.2);
    // They can walk right by him.
    h.dist = g.x - 60;
    go(1);
    expect(h.noticed).toBe(0);
    h.dist = 0;
    go(OUT);
    expect(g.out).toBe(0);
    h.dist = g.x - 60;
    go(0.1);
    expect(h.noticed).toBeGreaterThan(0);
  });

  it('never gives them more stones than there are guards', () => {
    const between = (from: number, to: number) => GUARDS.filter(({ a }) => a > from && a < to).length;
    expect(between(HEAPS[0], HEAPS[1])).toBeGreaterThanOrEqual(HOME_STONES);
    expect(between(HEAPS[1], HOME_X)).toBeGreaterThanOrEqual(HOME_STONES);
  });

  it('knocks out every guard in a bunch with one stone', () => {
    const h = newHome(2);
    const at = h.dist + THROW;
    const guard = (x: number) => ({ x, face: -1 as const, to: 'a' as const, still: 99, heard: null, out: 0 });
    h.guards = [guard(at + 5), guard(at + 40), guard(at + 150)];
    throwAhead(h, THROW);
    wait(h, 0.75);
    expect(h.guards.map((g) => g.out > 0)).toEqual([true, true, false]);
    // The third comes to look.
    expect(h.guards[2].heard).not.toBe(null);
  });

  it('never leaves them stuck: from any wall with no stones, wherever the guards are, there is a way on', () => {
    let seed = 7;
    const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    WALLS.forEach((_, i) => {
      for (let n = 0; n < 20; n++) {
        const h = newHome(i);
        h.stones = 0;
        h.guards.forEach((g, k) => {
          const { a, b } = GUARDS[k];
          g.x = a + (b - a) * chance();
          g.to = chance() < 0.5 ? 'a' : 'b';
        });
        wait(h, 0.1);
        let there: Home | null = null;
        for (let tries = 0; tries < 4 && !there; tries++) {
          there = sneak(h, stops[i + 1], 5);
          if (there) break;
          // One stone draws them together, and the next knocks out the bunch.
          wait(h, 5);
          throwAhead(h, THROW);
          there = sneak(h, stops[i + 1], 3);
          if (there) break;
          wait(h, 2);
          throwAhead(h, THROW);
        }
        expect(there, `from wall ${i}, try ${n}`).not.toBe(null);
      }
    });
  });

  it('has the camel take a stone badly without a moment of difference to the walk', () => {
    // The same walk with and without the stone, wherever it is thrown from, whatever the last guard is up to, and whether they walk on, wait or turn back.
    for (const from of [CAMEL_X - THROW - 40, CAMEL_X - THROW, CAMEL_X - THROW + 40]) {
      for (const way of [1, 0, -1] as const) {
        for (const [x, face, to] of [[4290, -1, 'a'], [4200, 1, 'b'], [4060, 1, 'b'], [4000, -1, 'a']] as const) {
          const plain = newHome(WALLS.length - 1);
          Object.assign(plain, { dist: from, way, stones: 1, cover: newHome().cover });
          Object.assign(plain.guards[plain.guards.length - 1], { x, face, to });
          const hit = structuredClone(plain);
          throwAhead(hit, THROW);
          let landed = false;
          for (let t = 0; t < 5; t += STEP) {
            stepHome(plain, STEP);
            stepHome(hit, STEP);
            landed ||= hit.camel !== null;
            const { dist, phase, noticed, men, guards } = plain;
            expect(hit, `thrown from ${from}, way ${way}, guard at ${x}`).toMatchObject({ dist, phase, noticed, men, guards });
          }
          expect(landed || plain.caught !== null).toBe(true);
        }
      }
    }
  });

  it('leaves no hood halfway when a man is caught coming out from a wall, nor on one who is set free', () => {
    const h = newHome(1);
    h.guards = [{ ...h.guards[0], x: WALLS[1].to + 60, face: -1, still: 99 }];
    h.way = 1;
    while (h.phase === 'walking') stepHome(h, STEP);
    wait(h, 0.5);
    for (const man of h.cover) expect(man.hood % 1).toBe(0);

    // The two who are left are behind the wall again. The third has none until he is hidden himself.
    wait(h, CAUGHT_FOR);
    expect(h.cover.map((man) => man.hood)).toEqual([1, 1, 0]);
    h.guards = [];
    h.dist = h.tied[0].x - 23;
    h.way = 1;
    while (h.men.length < 3) stepHome(h, STEP);
    expect(h.cover[2].hood).toBe(0);
  });
});
