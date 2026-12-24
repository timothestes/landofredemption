/**
 * The rules of the three magi game, with no drawing in them. Lengths are in
 * game units (a wise man stands about 44 tall) and times in seconds. The
 * course is the same on every screen and every try.
 */

export type Gift = 'gold' | 'frankincense' | 'myrrh';
export const GIFTS: Gift[] = ['gold', 'frankincense', 'myrrh'];

export type HazardKind = 'rock' | 'thorns' | 'jars' | 'guard' | 'lowSpear' | 'highSpear';

/** `bottom` is how far off the ground it is, `speed` how fast it comes at them once it is within WAKE. */
export const HAZARDS: Record<HazardKind, { w: number; h: number; bottom: number; speed: number }> = {
  rock: { w: 28, h: 20, bottom: 0, speed: 0 },
  thorns: { w: 40, h: 24, bottom: 0, speed: 0 },
  jars: { w: 30, h: 30, bottom: 0, speed: 0 },
  guard: { w: 26, h: 44, bottom: 0, speed: 55 },
  lowSpear: { w: 46, h: 6, bottom: 14, speed: 80 },
  highSpear: { w: 46, h: 6, bottom: 88, speed: 80 },
};
const WAKE = 430;

/** Each stretch of the road: where it starts, and how fast they walk it. */
export const LEGS = [
  { at: 0, name: 'Out of the east', speed: 245 },
  { at: 3300, name: 'Past Herod’s guards', speed: 250 },
  { at: 7100, name: 'Herod himself', speed: 255 },
] as const;
/** Where the last danger is behind them, and where the house stands. */
export const ROAD_END = 10700;
export const HOUSE_X = ROAD_END + 420;
const STOP_X = HOUSE_X - 62;

/**
 * Roofs and awnings over the road: they pass under them, land on them from
 * above, and walk off the end. Each step up can be made with a single jump, so
 * a wise man left alone can still climb.
 */
export const ROOFS: { from: number; to: number; top: number }[] = [
  { from: 3560, to: 3860, top: 62 },
  { from: 3900, to: 4330, top: 120 },
  { from: 4430, to: 4700, top: 62 },
  { from: 4780, to: 5120, top: 118 },
  { from: 5190, to: 5420, top: 176 },
  { from: 5470, to: 5790, top: 96 },
  { from: 5830, to: 6220, top: 62 },
  { from: 6260, to: 6560, top: 124 },
  { from: 6615, to: 6960, top: 70 },
];
/** Where a wise man who fell behind can be waiting, on a roof further on. */
const MEETINGS = [4200, 5330, 6440];
/** He is there before the place comes into sight. */
const OUT_OF_SIGHT = 900;

/** What stands on the road, or on a roof, in order. */
const COURSE: [x: number, kind: HazardKind, base?: number][] = [
  [430, 'rock'], [760, 'thorns'], [1070, 'rock'], [1400, 'jars'], [1690, 'rock'], [1960, 'thorns'], [2290, 'jars'], [2560, 'rock'], [2830, 'rock'], [3130, 'thorns'],
  [3800, 'guard'], [4270, 'guard'], [4620, 'jars'], [4960, 'jars', 118], [5010, 'guard'], [5420, 'guard'], [5660, 'guard', 96], [5680, 'thorns'],
  [6050, 'guard'], [6082, 'guard'], [6480, 'rock'], [6810, 'guard'], [6915, 'guard', 70],
];
/** Where they are when Herod draws back his arm. A high spear flies over anyone who keeps his feet on the ground. */
const THROWS: [at: number, high: boolean][] = [
  [7560, false], [7980, false], [8350, true], [8680, false], [8980, false], [9280, true], [9540, false], [9820, true], [10060, false], [10290, false],
];
const HEROD_COMES = 7200;
const HEROD_GOES = 10480;
/** How far ahead of them he rides, and how long he takes to throw. */
const HEROD_AHEAD = 300;
const WINDUP = 0.55;

const GRAVITY = 1500;
const JUMP = 520;
/** Letting go early cuts the rise to this. */
const CUT = 290;
/** A press this long before landing still counts. */
const BUFFER = 0.13;
/** A jump still counts as one off the roof this long after its edge. */
const EDGE = 0.08;
/** The push up off a companion's shoulders, in mid-air. */
const BOOST = 430;
const SAFE_FOR = 1.6;
/** The room between one wise man and the next. */
export const SPACING = 36;

export interface Hazard {
  id: number;
  kind: HazardKind;
  x: number;
  /** The height of the roof it stands on, 0 on the road. Up there it keeps still. */
  base: number;
}
export interface Man {
  gift: Gift;
  /** His place in the line, 0 in front. Slides forward when the man before him falls behind. */
  slot: number;
}
export interface Game {
  phase: 'walking' | 'arrived' | 'lost';
  time: number;
  /** How far the front man has come. */
  dist: number;
  speed: number;
  y: number;
  vy: number;
  grounded: boolean;
  /** Seconds since they last stood on something. */
  aloft: number;
  /** Pushes left before they land: one for each man but the front one. */
  boosts: number;
  /** The last push: who gave it (his place in the line), where and when. */
  push: { slot: number; x: number; y: number; at: number } | null;
  held: boolean;
  /** Seconds left in which a press still makes them jump. */
  wanted: number;
  men: Man[];
  /** Who fell behind, where and when, and the place further on where he waits to be met. */
  fallen: { gift: Gift; x: number; y: number; at: number; meeting: number | null }[];
  /** When a man last joined them again. */
  met: number | null;
  /** Seconds left in which nothing can touch them. */
  safe: number;
  hazards: Hazard[];
  next: number;
  /** How high the front man was at each point of the road, newest first, for the others to follow. */
  trail: { dist: number; y: number }[];
  herod: { ahead: number; windup: number | null; high: boolean; next: number } | null;
}

/** A new walk from the start of a leg, with all three men. */
export function newGame(leg = 0): Game {
  const dist = LEGS[leg].at;
  return {
    phase: 'walking',
    time: 0,
    dist,
    speed: LEGS[leg].speed,
    y: 0,
    vy: 0,
    grounded: true,
    aloft: 0,
    boosts: 2,
    push: null,
    held: false,
    wanted: 0,
    men: GIFTS.map((gift, slot) => ({ gift, slot })),
    fallen: [],
    met: null,
    safe: 0,
    hazards: [],
    next: COURSE.findIndex(([x]) => x > dist) === -1 ? COURSE.length : COURSE.findIndex(([x]) => x > dist),
    trail: [],
    herod: null,
  };
}

export function legAt(dist: number): number {
  return LEGS.findLastIndex((leg) => dist >= leg.at);
}

export function press(g: Game) {
  g.held = true;
  const landing = g.vy < 0 && g.y - floorUnder(g.dist, g.y) < 24;
  if (g.boosts > 0 && !g.grounded && g.aloft > EDGE && !landing) {
    g.push = { slot: g.boosts, x: g.dist, y: g.y, at: g.time };
    g.boosts -= 1;
    g.vy = BOOST;
  } else g.wanted = BUFFER;
}
export function release(g: Game) {
  g.held = false;
}

/** The roof they would land on at `x` coming down from `y`, or the road. */
export function floorUnder(x: number, y: number): number {
  return ROOFS.reduce((floor, { from, to, top }) => (x >= from - 6 && x <= to + 6 && top <= y + 0.01 ? Math.max(floor, top) : floor), 0);
}

export function meetingPlace(meeting: number) {
  const x = MEETINGS[meeting];
  return { x, y: floorUnder(x, Infinity) };
}

/** How high the man in place `slot` is: as high as the front man was at that point of the road. */
export function heightAt(g: Game, slot: number): number {
  const there = g.dist - slot * SPACING;
  return (g.trail.find((p) => p.dist <= there) ?? { y: 0 }).y;
}

function touches(g: Game, { kind, x, base }: Hazard): boolean {
  const { w, h } = HAZARDS[kind];
  const bottom = base + HAZARDS[kind].bottom;
  // What stands on a roof is out of reach of a jump under it.
  if (base > 0 && g.y < base - 4) return false;
  // A little is forgiven at every edge.
  return Math.abs(x - g.dist) < w / 2 + 5 && g.y < bottom + h - 4 && g.y + 40 > bottom + 2;
}

function herodRides(g: Game, dt: number) {
  if (!g.herod) {
    if (g.dist < HEROD_COMES || g.dist >= HEROD_GOES) return;
    g.herod = { ahead: 900, windup: null, high: false, next: 0 };
  }
  const herod = g.herod;
  if (g.dist >= HEROD_GOES) {
    herod.windup = null;
    herod.ahead += 420 * dt;
    if (herod.ahead > 1500) g.herod = null;
    return;
  }
  herod.ahead = Math.max(HEROD_AHEAD, herod.ahead - 480 * dt);
  if (herod.windup !== null) {
    herod.windup -= dt;
    if (herod.windup <= 0) {
      herod.windup = null;
      g.hazards.push({ id: 1000 + herod.next, kind: herod.high ? 'highSpear' : 'lowSpear', x: g.dist + herod.ahead - 20, base: 0 });
    }
  } else if (herod.next < THROWS.length && g.dist >= THROWS[herod.next][0]) {
    herod.windup = WINDUP;
    herod.high = THROWS[herod.next][1];
    herod.next += 1;
  }
}

/** Moves everything on by `dt`, which should be small (see STEP). */
export function step(g: Game, dt: number) {
  g.time += dt;
  if (g.phase === 'lost') return;
  g.safe = Math.max(0, g.safe - dt);

  if (g.dist < ROAD_END) {
    const target = LEGS[legAt(g.dist)].speed;
    g.speed += Math.max(-60 * dt, Math.min(60 * dt, target - g.speed));
  } else {
    // They slow to a stop before the house.
    g.speed = Math.min(g.speed, Math.max(0, (STOP_X - g.dist) * 1.6));
    if (STOP_X - g.dist < 2) {
      g.phase = 'arrived';
      g.speed = 0;
    }
  }
  g.dist += g.speed * dt;

  g.aloft += dt;
  if (g.grounded && floorUnder(g.dist, g.y) < g.y) g.grounded = false; // Off the end of a roof.
  if (g.grounded) g.aloft = 0;
  if (g.wanted > 0) {
    if ((g.grounded || (g.vy <= 0 && g.aloft < EDGE)) && g.phase === 'walking') {
      g.vy = JUMP;
      g.grounded = false;
      g.aloft = EDGE;
      g.wanted = 0;
    } else g.wanted = Math.max(0, g.wanted - dt);
  }
  if (!g.grounded) {
    if (!g.held && g.vy > CUT) g.vy = CUT;
    g.vy -= GRAVITY * dt;
    const floor = floorUnder(g.dist, g.y);
    g.y += g.vy * dt;
    if (g.vy <= 0 && g.y <= floor) {
      g.y = floor;
      g.vy = 0;
      g.grounded = true;
    }
  }
  if (g.grounded) g.boosts = Math.max(0, g.men.length - 1);

  g.trail.unshift({ dist: g.dist, y: g.y });
  if (g.trail.length > 80) g.trail.length = 80;
  g.men.forEach((man, i) => {
    man.slot += Math.max(-3 * dt, Math.min(3 * dt, i - man.slot));
  });

  while (g.next < COURSE.length && COURSE[g.next][0] < g.dist + 1500) {
    const [x, kind, base = 0] = COURSE[g.next];
    g.hazards.push({ id: g.next, kind, x, base });
    g.next += 1;
  }
  herodRides(g, dt);
  for (const h of g.hazards) if (h.base === 0 && h.x - g.dist < WAKE) h.x -= HAZARDS[h.kind].speed * dt;
  g.hazards = g.hazards.filter((h) => h.x > g.dist - 700);

  for (const man of g.fallen) {
    if (man.meeting === null) {
      const free = MEETINGS.findIndex((x, i) => x > g.dist + OUT_OF_SIGHT && !g.fallen.some((other) => other.meeting === i));
      if (free !== -1) man.meeting = free;
    } else {
      const { x, y } = meetingPlace(man.meeting);
      if (Math.abs(x - g.dist) < 24 && Math.abs(y - g.y) < 34) {
        // He joins the end of the line.
        g.men.push({ gift: man.gift, slot: 0 });
        g.fallen = g.fallen.filter((other) => other !== man);
        g.met = g.time;
      }
    }
  }

  if (g.safe === 0 && g.phase === 'walking' && g.hazards.some((h) => touches(g, h))) {
    const [man] = g.men.splice(0, 1);
    g.fallen.push({ gift: man.gift, x: g.dist, y: floorUnder(g.dist, g.y), at: g.time, meeting: null });
    g.boosts = Math.min(g.boosts, Math.max(0, g.men.length - 1));
    g.safe = SAFE_FOR;
    if (g.men.length === 0) g.phase = 'lost';
  }
}

export const STEP = 1 / 120;
