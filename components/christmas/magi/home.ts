/**
 * The rules of the walk home: "being warned of God in a dream that they should
 * not return to Herod, they departed into their own country another way"
 * (Matthew 2:12). They walk by themselves. Holding makes them stop and hide
 * under dark cloaks while a guard's lantern goes by. To be seen costs only the
 * way back to the last quiet spot. Units as in game.ts.
 */

/** They keep closer together than on the way there. */
export const HUDDLE = 26;

/** Each walks to and fro about `x`, `reach` either way, once every `period` seconds. */
export const GUARDS = [
  { x: 620, reach: 190, period: 7.4, from: 0 },
  { x: 1090, reach: 210, period: 7, from: 2 },
  { x: 1580, reach: 220, period: 6.6, from: 4 },
  { x: 2060, reach: 210, period: 6.2, from: 1 },
  { x: 2560, reach: 230, period: 6.4, from: 3 },
];
export const HOME_X = 3150;
const SPEED = 150;
/** Half the width of a lantern's light, and how far before him he holds it. */
export const LIGHT = 48;
const HELD_OUT = 44;
/** Seconds for the cloaks to go up or down. */
const CLOAK = 0.22;
export const SEEN_FOR = 1.3;

export interface Home {
  time: number;
  dist: number;
  held: boolean;
  /** 0 out in the open, 1 hidden. */
  cloak: number;
  /** Seconds left of having been seen, before they are back at a quiet spot. */
  seen: number;
  /** Seconds in which no one looks their way, once they are back at a quiet spot. */
  calm: number;
  /** The guard who saw them. */
  by: number;
  done: boolean;
}

export const newHome = (): Home => ({ time: 0, dist: 0, held: false, cloak: 0, seen: 0, calm: 0, by: 0, done: false });

/** Where a guard is, which way he walks (from -1 to 1), and the middle of his light. */
export function guardAt(i: number, time: number) {
  const { x, reach, period, from } = GUARDS[i];
  const turn = (time / period) * Math.PI * 2 + from;
  const way = Math.cos(turn);
  const at = x + reach * Math.sin(turn);
  return { x: at, way, light: at + way * HELD_OUT };
}

/** The first guard whose light is on any of the three, or -1. */
export function litBy(dist: number, time: number): number {
  return GUARDS.findIndex((_, i) => {
    const { light } = guardAt(i, time);
    return light > dist - 2 * HUDDLE - LIGHT && light < dist + LIGHT;
  });
}

export function stepHome(h: Home, dt: number) {
  h.time += dt;
  if (h.done) return;
  if (h.seen > 0) {
    h.seen -= dt;
    if (h.seen <= 0) {
      h.seen = 0;
      h.calm = 1.2;
      const { x, reach } = GUARDS[h.by];
      // Clear of this guard's furthest light.
      h.dist = Math.max(0, Math.min(h.dist, x - reach - HELD_OUT - LIGHT - 20));
    }
    return;
  }
  h.calm = Math.max(0, h.calm - dt);
  h.cloak = Math.max(0, Math.min(1, h.cloak + (h.held ? dt : -dt) / CLOAK));
  if (h.cloak < 0.3) h.dist += SPEED * dt;
  const by = litBy(h.dist, h.time);
  if (by !== -1 && h.cloak < 0.6 && h.calm === 0) {
    h.seen = SEEN_FOR;
    h.by = by;
  }
  if (h.dist >= HOME_X) h.done = true;
}
