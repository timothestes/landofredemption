/**
 * The rules of the walk home: "being warned of God in a dream that they should
 * not return to Herod, they departed into their own country another way"
 * (Matthew 2:12). The player steers them past Herod's guards: behind a wall no
 * one sees them, a stone draws a guard to where it lands, and one that hits him
 * knocks him out for a while. Whoever is caught
 * is tied up further on, and can be set free on the way past. Units as in game.ts.
 */
import { GIFTS, type Gift } from './game';

/** The room between one man and the next. They keep closer together than on the way there. */
export const HUDDLE = 24;
/** Whatever they can hide behind: some are walls, and others are drawn as sheep, a well, a cart or baskets (see draw-home.ts). */
export const WALLS: { from: number; to: number }[] = [
  { from: 330, to: 460 },
  { from: 660, to: 790 },
  { from: 1140, to: 1270 },
  { from: 1450, to: 1580 },
  { from: 1860, to: 1990 },
  { from: 2210, to: 2340 },
  { from: 2560, to: 2690 },
  { from: 2960, to: 3090 },
  { from: 3280, to: 3410 },
  { from: 3640, to: 3770 },
  { from: 3990, to: 4120 },
];
/** Some walk to and fro between `a` and `b`, and some stand at `a`, looking back along the road. */
export const GUARDS: { a: number; b: number }[] = [
  { a: 300, b: 900 },
  { a: 1400, b: 1400 },
  { a: 1650, b: 1950 },
  { a: 1760, b: 2200 },
  { a: 2360, b: 2760 },
  { a: 3210, b: 3210 },
  { a: 3310, b: 3710 },
  { a: 3590, b: 3810 },
  { a: 3960, b: 4290 },
];
/** Where those who were caught are tied up. */
export const POSTS = [2100, 2820, 3560];
/** Heaps of stones by the road. They never run out. */
export const HEAPS = [1000, 2780];
export const HOME_X = 4560;
/** The most they can carry: no more than the guards between one heap and the next, so that after one miss, or one thrown to lure, some must be sneaked past. */
export const HOME_STONES = 4;

const SPEED = 135;
/** How far a guard's light reaches before him. */
export const REACH = 170;
/** Closer than this he notices them even behind his back. */
const NEAR = 15;
/** Seconds in the light before they are caught. */
export const NOTICE = 0.35;
const PATROL = 78;
const HURRY = 105;
/** Seconds a guard stands at the end of his round, and seconds he looks about where a stone fell. */
const TURN = 1.3;
const LOOK = 2.8;
/** How far a stone goes if they let go at once, and at the most, and the seconds they draw back for that. */
export const NEAREST = 110;
export const FURTHEST = 360;
export const DRAW = 1.1;
/** Seconds a stone is in the air: the further, the longer. */
const flight = (far: number) => 0.4 + far / 1000;
const HEARS = 220;
/** Once they have thrown their last, they find this many stones after so many seconds behind a wall, so that no one is ever stuck there. */
export const FOUND = 2;
export const SEARCH = 4;
/** How near to a guard a stone must land to hit him, and the seconds he is then out cold. */
export const HIT = 24;
/** Guards this near to where a stone hits one of them go down with him. */
const BUNCH = 50;
/** The room between guards who have come to look at the same stone. */
const APART = 22;
export const OUT = 6;
/** The camel that waits by their tents. It takes a stone badly: it looks round at them, spits, and knocks a hat off. */
export const CAMEL_X = HOME_X + 64;
export const hitsCamel = (x: number) => Math.abs(x - CAMEL_X) < 45;
/** Seconds after the stone when it spits, when that lands, when the hat is back on his head, and when it has had its say. */
export const SPITS = 0.7;
export const SPLAT = 1;
export const HAT_ON = 1.9;
export const CAMEL_FOR = 2.4;
/** Seconds from being caught until the others are back at the last wall. */
export const CAUGHT_FOR = 1.6;

export interface Guard {
  x: number;
  /** 1 looks to the right, -1 to the left. */
  face: 1 | -1;
  /** Which end of his round he is making for. */
  to: 'a' | 'b';
  /** Seconds left of standing still. */
  still: number;
  /** Where he heard a stone fall, until he has had a look. */
  heard: number | null;
  /** Seconds left of being out cold. */
  out: number;
}
/** How a man is behind a wall. His hood is up when no guard can see him, and only then. */
export interface Cover {
  hidden: boolean;
  /** How far his hood is up, from 0 to 1. */
  hood: number;
  /** How far down he is bent, from 0 to 1. */
  crouch: number;
  /** Whether a guard's light is on the wall before him. */
  low: boolean;
}
export interface Home {
  phase: 'walking' | 'caught' | 'home' | 'lost';
  time: number;
  /** Where the front man is. */
  dist: number;
  /** Which way the player has them go. */
  way: -1 | 0 | 1;
  face: 1 | -1;
  men: Gift[];
  tied: { gift: Gift; x: number }[];
  /** When a man was last set free. */
  freed: number | null;
  guards: Guard[];
  stones: number;
  /** Seconds they have been looking for stones behind a wall, and when they last found some. */
  search: number;
  found: number | null;
  /** When they began to draw back for a throw, until they let go. */
  drawn: number | null;
  /** `lasts` is how many seconds the stone is in the air. */
  flying: { from: number; to: number; at: number; lasts: number } | null;
  /** Where the last stone fell, when, and whether it hit a guard. */
  fell: { x: number; at: number; hit: boolean } | null;
  /** Seconds they have been in the light, and which guard sees them. */
  noticed: number;
  by: number;
  /** When someone was caught, and who. */
  caught: { at: number; gift: Gift } | null;
  /** The last wall they reached. */
  wall: number;
  /** Each man by his place in the line, front first. */
  cover: Cover[];
  /** When a stone last hit the camel. */
  camel: number | null;
  /** What the player has done at least once. */
  hid: boolean;
  threw: boolean;
  struck: boolean;
}

/** `wall` is where to set out from after all three were caught: that wall, or the start for -1. */
export function newHome(wall = -1): Home {
  return {
    phase: 'walking',
    time: 0,
    dist: wall < 0 ? 0 : behind(wall),
    way: 0,
    face: 1,
    men: [...GIFTS],
    tied: [],
    freed: null,
    guards: GUARDS.map(({ a, b }) => ({ x: b, face: -1, to: 'a', still: 0, heard: null, out: 0 })),
    stones: wall >= 0 && WALLS[wall].from > HEAPS[0] ? HOME_STONES : 0,
    search: 0,
    found: null,
    drawn: null,
    flying: null,
    fell: null,
    noticed: 0,
    by: -1,
    caught: null,
    wall,
    cover: GIFTS.map(() => (wall >= 0 ? { hidden: true, hood: 1, crouch: PEEK, low: false } : inTheOpen())),
    camel: null,
    hid: wall >= 0,
    threw: wall >= 0 && WALLS[wall].from > HEAPS[0],
    struck: false,
  };
}

/** Where the front man stands when all of them are behind a wall. */
export const behind = (wall: number) => (WALLS[wall].from + WALLS[wall].to) / 2 + HUDDLE;
/** How far past the end of a wall a man may stand and still be hidden: a little as he comes, and more as he goes, so that it never flickers. */
const COMING = 0;
const GOING = 8;
const isHidden = (x: number, was: boolean) => WALLS.some(({ from, to }) => x > from - (was ? GOING : COMING) && x < to + (was ? GOING : COMING));
/** How far they bend behind a wall, and how far with a light on it. */
const PEEK = 0.55;
const HUDDLED = 0.85;

/** Whether the camel is still telling them what it thinks of them. It is only for show: the walk goes on all the while. */
export const camelCross = (h: Home) => h.camel !== null && h.time - h.camel < CAMEL_FOR;

/** They draw back for a throw. The longer they do, the further it goes. */
export function drawBack(h: Home) {
  if (h.phase === 'walking' && h.stones > 0 && !h.flying) h.drawn ??= h.time;
}
/** How far a stone would go if they let go of it now. */
export const reachOf = (h: Home) => NEAREST + (FURTHEST - NEAREST) * Math.min(1, (h.time - (h.drawn ?? h.time)) / DRAW);
/** They let go, if they had drawn back. */
export function letGo(h: Home) {
  if (h.drawn !== null) throwAhead(h, reachOf(h));
  h.drawn = null;
}
/** Throws a stone so `far` the way they are facing. */
export function throwAhead(h: Home, far: number) {
  if (h.phase !== 'walking' || h.stones === 0 || h.flying) return;
  h.stones -= 1;
  h.threw = true;
  h.flying = { from: h.dist, to: h.dist + h.face * far, at: h.time, lasts: flight(far) };
}

/** The first guard whose light falls on any of these places, or -1. */
function lit(h: Home, places: number[]): number {
  return h.guards.findIndex((guard) =>
    guard.out === 0 && places.some((x) => {
      const before = (x - guard.x) * guard.face;
      return Math.abs(x - guard.x) < NEAR || (before > 0 && before < REACH);
    }),
  );
}
const places = (h: Home) => h.men.map((_, i) => h.dist - i * HUDDLE);
/** The first guard who can see any of them, or -1. */
export const seenBy = (h: Home) => lit(h, places(h).filter((_, i) => !h.cover[i].hidden));

function guardWalks(guard: Guard, { a, b }: { a: number; b: number }, dt: number) {
  if (guard.out > 0) {
    guard.out = Math.max(0, guard.out - dt);
    return;
  }
  if (guard.still > 0) {
    guard.still -= dt;
    if (guard.still > 0) return;
    if (guard.heard !== null) guard.heard = null;
    else guard.to = guard.to === 'a' ? 'b' : 'a';
  }
  const goal = guard.heard ?? (guard.to === 'a' ? a : b);
  const way = goal - guard.x;
  const pace = (guard.heard === null ? PATROL : HURRY) * dt;
  if (Math.abs(way) > pace) {
    guard.face = way > 0 ? 1 : -1;
    guard.x += guard.face * pace;
    return;
  }
  guard.x = goal;
  if (guard.heard !== null) guard.still = LOOK;
  else if (a !== b) guard.still = TURN;
  else guard.face = -1;
}

const inTheOpen = (): Cover => ({ hidden: false, hood: 0, crouch: 0, low: false });
/** Puts each man's hood up or down, for where he is. */
function takeCover(h: Home, dt: number) {
  places(h).forEach((x, i) => {
    const man = h.cover[i];
    man.hidden = isHidden(x, man.hidden);
    man.low = man.hidden && lit(h, [x]) !== -1;
    man.hood = Math.max(0, Math.min(1, man.hood + (man.hidden ? dt / 0.32 : -dt / 0.2)));
    // He stays bent until his hood is off. It slows as it gets there, and can turn back at any point without a jolt.
    man.crouch += ((man.low ? HUDDLED : man.hidden || man.hood > 0.3 ? PEEK : 0) - man.crouch) * (1 - Math.exp(-dt / 0.08));
  });
  // Whoever comes back to an empty place has no hood on.
  for (let i = h.men.length; i < h.cover.length; i++) h.cover[i] = inTheOpen();
}

/** Moves everything on by `dt`, which should be small (see STEP in game.ts). */
export function stepHome(h: Home, dt: number) {
  h.time += dt;
  if (h.phase === 'home' || h.phase === 'lost') return;
  if (h.phase === 'caught') {
    takeCover(h, dt);
    if (h.time - h.caught!.at < CAUGHT_FOR) return;
    if (h.men.length === 0) {
      h.phase = 'lost';
      return;
    }
    h.phase = 'walking';
    h.dist = h.wall < 0 ? 0 : behind(h.wall);
    h.face = 1;
    h.noticed = 0;
    h.guards = newHome().guards;
    h.cover = newHome(h.wall).cover;
    return;
  }

  h.guards.forEach((guard, i) => guardWalks(guard, GUARDS[i], dt));
  if (h.flying && h.time - h.flying.at >= h.flying.lasts) {
    const { to } = h.flying;
    h.flying = null;
    const near = (guard: Guard, reach: number) => guard.out === 0 && Math.abs(guard.x - to) < reach;
    const hit = h.guards.some((guard) => near(guard, HIT));
    h.fell = { x: to, at: h.time, hit };
    if (hit) {
      h.struck = true;
      for (const guard of h.guards) if (near(guard, BUNCH)) Object.assign(guard, { heard: null, out: OUT });
    }
    if (hitsCamel(to) && !camelCross(h)) h.camel = h.time;
    // The others near by hear it and come to look, side by side.
    h.guards
      .filter((guard) => near(guard, HEARS))
      .sort((a, b) => Math.abs(a.x - to) - Math.abs(b.x - to))
      .forEach((guard, i) => Object.assign(guard, { heard: to + (guard.x < to ? -i : i) * APART, still: 0 }));
  }

  if (h.way !== 0) {
    h.face = h.way;
    h.dist = Math.max(0, h.dist + h.way * SPEED * dt);
  }
  if (HEAPS.some((x) => Math.abs(x - h.dist) < 20)) h.stones = HOME_STONES;
  h.tied = h.tied.filter(({ gift, x }) => {
    if (Math.abs(x - h.dist) > 22) return true;
    h.men.push(gift);
    h.freed = h.time;
    return false;
  });
  takeCover(h, dt);
  const hidden = h.men.every((_, i) => h.cover[i].hidden);
  h.search = h.threw && hidden && h.stones === 0 && !h.flying ? h.search + dt : 0;
  if (h.search >= SEARCH) {
    h.stones = FOUND;
    h.found = h.time;
  }
  if (hidden) {
    h.wall = Math.max(h.wall, WALLS.findIndex(({ from, to }) => h.dist > from && h.dist < to));
    h.hid = true;
  }

  const by = seenBy(h);
  h.noticed = by === -1 ? Math.max(0, h.noticed - dt) : h.noticed + dt;
  if (by !== -1) h.by = by;
  if (h.noticed >= NOTICE) {
    const gift = h.men.shift()!;
    // He is taken on ahead, to the next post that has no one at it.
    const post = POSTS.find((x) => x > h.dist + 60 && !h.tied.some((man) => man.x === x));
    if (post !== undefined) h.tied.push({ gift, x: post });
    h.caught = { at: h.time, gift };
    h.phase = 'caught';
    h.way = 0;
    h.drawn = null;
    h.flying = null;
  }
  if (h.dist >= HOME_X) h.phase = 'home';
}
