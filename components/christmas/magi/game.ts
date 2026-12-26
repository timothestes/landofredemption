/**
 * The rules of the three magi game, with no drawing in them. Lengths are in
 * game units (a wise man stands about 44 tall) and times in seconds. The road
 * below is the first one, the same for everyone. Those who have come to the
 * house on it get a new one each time (road.ts).
 */

export type Gift = 'gold' | 'frankincense' | 'myrrh';
export const GIFTS: Gift[] = ['gold', 'frankincense', 'myrrh'];

/** The real cards that can be caught and played. What they are and say is in cards.ts. */
export type CardKey = 'stones' | 'angel' | 'shield' | 'magi';

export type HazardKind = 'rock' | 'thorns' | 'jars' | 'tumbleweed' | 'guard' | 'hopGuard' | 'highGuard' | 'locusts' | 'arch' | 'lion' | 'rider' | 'robber' | 'fire' | 'boulder' | 'highBoulder' | 'chasm' | 'trash' | 'devil' | 'lowSpear' | 'spears' | 'arrows' | 'backSpears';

/**
 * `bottom` is how far off the ground it is, `speed` how fast it comes at them
 * all the way. What hangs at 30 is too tall for a jump: they duck under it.
 */
export const HAZARDS: Record<HazardKind, { w: number; h: number; bottom: number; speed: number }> = {
  rock: { w: 28, h: 20, bottom: 0, speed: 0 },
  thorns: { w: 40, h: 24, bottom: 0, speed: 0 },
  jars: { w: 30, h: 30, bottom: 0, speed: 0 },
  tumbleweed: { w: 28, h: 26, bottom: 0, speed: 120 },
  guard: { w: 26, h: 44, bottom: 0, speed: 55 },
  // Guards who jump. One is back on his feet when he gets to them, and the other is up in the air, and they walk under him.
  hopGuard: { w: 26, h: 44, bottom: 0, speed: 55 },
  highGuard: { w: 26, h: 44, bottom: 48, speed: 55 },
  locusts: { w: 64, h: 90, bottom: 30, speed: 70 },
  arch: { w: 70, h: 110, bottom: 30, speed: 0 },
  // It is in the middle of its leap when it gets to them.
  lion: { w: 52, h: 34, bottom: 30, speed: 130 },
  rider: { w: 52, h: 50, bottom: 0, speed: 150 },
  // He backs away before them, or he would throw from out of sight.
  robber: { w: 26, h: 44, bottom: 0, speed: -150 },
  // The pot a robber lobs in a high arc, which burns where it lands.
  fire: { w: 28, h: 26, bottom: 0, speed: 0 },
  // A boulder comes bouncing. It is low when it gets to them, or at the top of its bounce, and then they walk under it.
  boulder: { w: 30, h: 28, bottom: 0, speed: 90 },
  highBoulder: { w: 30, h: 28, bottom: 48, speed: 90 },
  // A hole in the road, which one man can clear in a single jump.
  chasm: { w: 116, h: 6, bottom: 0, speed: 0 },
  // Tipped out of a window as they come near.
  trash: { w: 38, h: 24, bottom: 0, speed: 0 },
  // A dust devil, which does no harm: it throws them up in the air.
  devil: { w: 34, h: 96, bottom: 0, speed: 45 },
  lowSpear: { w: 46, h: 6, bottom: 14, speed: 105 },
  spears: { w: 46, h: 62, bottom: 30, speed: 105 },
  // From the horsemen behind them: arrows shot over their heads to stand burning in the road, and spears that overtake them.
  arrows: { w: 30, h: 26, bottom: 0, speed: 0 },
  backSpears: { w: 46, h: 62, bottom: 30, speed: -680 },
};
export const isGuard = (kind: string) => kind === 'guard' || kind === 'hopGuard' || kind === 'highGuard';
export const isOverhead = (kind: HazardKind) => HAZARDS[kind].bottom >= 30;
/** What a stone knocks away. It stops at a rock, and flies past the rest. */
const KNOCKED: HazardKind[] = ['jars', 'tumbleweed', 'guard', 'hopGuard', 'highGuard', 'lion', 'rider', 'robber', 'lowSpear', 'spears'];

/** Each stretch of the road: where it starts, and how fast they walk it. */
export const LEGS = [
  { at: 0, name: 'Follow the star', speed: 245 },
  { at: 7100, name: 'Sneak past Herod’s guards', speed: 270 },
  { at: 10900, name: 'Watch out for King Herod!', speed: 288 },
] as const;
/** Where the house stands, a little way past the last danger. */
export const houseAt = (road: Road) => road.end + 420;

/**
 * Tents and rock shelves over the road: they pass under them, land on them from
 * above, and walk off the end. Each step up can be made with a single jump, so
 * a wise man left alone can still climb.
 */
export const ROOFS: { from: number; to: number; top: number }[] = [
  { from: 7360, to: 7660, top: 62 },
  { from: 7700, to: 8130, top: 120 },
  { from: 8230, to: 8500, top: 62 },
  { from: 8580, to: 8920, top: 118 },
  { from: 8990, to: 9220, top: 176 },
  { from: 9270, to: 9590, top: 96 },
  { from: 9630, to: 10020, top: 62 },
  { from: 10060, to: 10360, top: 124 },
  { from: 10415, to: 10760, top: 70 },
];
/** Where a wise man who fell behind can be waiting, on a roof further on. */
const MEETINGS = [8000, 9130, 10240];
/** He is there before the place comes into sight. */
const OUT_OF_SIGHT = 900;
/** The same for what comes at them: it is walking before it is seen, on the widest screen. */
const COMES_FROM = 1800;

/** Where they meet each thing on the road, or on a roof, in order. What moves sets out from further on. */
export const COURSE: [x: number, kind: HazardKind, base?: number][] = [
  [1000, 'rock'], [1400, 'thorns'], [1760, 'rock'], [2380, 'arch'], [2760, 'arch'], [3100, 'rock'], [3424, 'locusts'], [4350, 'jars'], [4584, 'locusts'], [6320, 'tumbleweed'], [6580, 'jars'], [6850, 'locusts'],
  [7280, 'rock'], [7520, 'guard'], [7800, 'locusts'], [7860, 'locusts', 120], [8060, 'guard'], [8300, 'jars'], [8520, 'guard'], [8760, 'jars', 118], [8780, 'locusts'], [9020, 'rock'], [9200, 'locusts'], [9440, 'guard'], [9535, 'guard', 96], [9680, 'tumbleweed'], [9930, 'guard'], [10200, 'locusts'], [10300, 'jars', 124], [10410, 'rock'], [10640, 'guard'], [10660, 'guard', 70], [10885, 'locusts'],
  [11100, 'rock'], [11360, 'thorns'], [11600, 'arch'],
];
/** Each thing they can do is met on its own first, with an empty road before it to read how. */
export type Skill = 'jump' | 'duck' | 'throw' | 'boost' | 'boostTwice';
export const LESSONS: { skill: Skill; x: number }[] = [
  { skill: 'jump', x: 1000 },
  { skill: 'duck', x: 2380 },
  { skill: 'throw', x: 4350 },
  { skill: 'boost', x: 5250 },
  { skill: 'boostTwice', x: 5960 },
];

/** Where they are when Herod draws back his arm. One low spear is jumped; a volley of three, one over the other, is ducked under. */
const THROWS: [at: number, volley: boolean][] = [
  [11390, false], [11650, false], [11900, true], [12145, false], [12400, true], [12650, true], [12890, false], [13150, true], [13395, false], [13630, true], [13880, false],
];
/** Cards hanging in the starlight, to be caught in a jump: how far along, and how high the bottom of the card is. */
const CARDS_ON_THE_WAY: [x: number, card: CardKey, bottom: number][] = [
  // The first is at the height of a walking man, so that no one goes without it.
  [3740, 'stones', 10],
  // One push up reaches this, and two the next.
  [5250, 'angel', 172],
  [5960, 'stones', 218],
  [7290, 'stones', 100],
  [9100, 'stones', 180],
  [11115, 'stones', 100],
  [12025, 'shield', 100],
  [13270, 'magi', 100],
];
/** Everything on the way that can be different from one road to another. The legs, Herod and the house stay where they are. */
export interface Road {
  /** How fast they walk it, against the speed of each leg. */
  pace: number;
  course: typeof COURSE;
  roofs: { from: number; to: number; top: number; cloud?: boolean }[];
  meetings: typeof MEETINGS;
  throws: typeof THROWS;
  cards: typeof CARDS_ON_THE_WAY;
  /** Who waits beside the road to help them. */
  friends: [x: number, who: Friend['who']][];
  /** Single stones in the air, on the way a dust devil throws them. */
  loose: [x: number, y: number][];
  /** Which level it is the road of, from 1. */
  level: number;
  /** Where the last danger is behind them: the longer the road, the longer Herod chases them. */
  end: number;
  /** How many horsemen come up behind them while Herod is before them, and where. */
  horsemen: { from: number; count: number };
}
const FIRST_ROAD: Road = { pace: 1, course: COURSE, roofs: ROOFS, meetings: MEETINGS, throws: THROWS, cards: CARDS_ON_THE_WAY, friends: [], loose: [], level: 1, end: 14500, horsemen: { from: Infinity, count: 0 } };
export const isNew = (road: Road) => road !== FIRST_ROAD;
export const CARD_HEIGHT = 46;
/** How long Shield of Faith holds. */
export const SHIELD_FOR = 3;
/** The stones in Five Smooth Stones. */
export const STONES = 5;
const STONE_SPEED = 620;
/** Seconds between one stone and the next. */
const THROW_AGAIN = 0.3;
/** The throws Herod misses when Angel of the Lord sends him off. */
const THROWS_MISSED = 4;
const HEROD_COMES = 11000;
const herodGoes = (road: Road) => road.end - 220;
/** How far ahead of them he rides, and how long he takes to throw. */
export const HEROD_AHEAD = 300;
export const WINDUP = 0.55;
/** How far behind the front man the first of the horsemen rides. */
export const RIDES = 126;

export const GRAVITY = 1500;
const JUMP = 520;
/** Letting go early cuts the rise to this. */
const CUT = 290;
/** How much harder they come down when told to duck in the air. */
const DIVE = 3200;
/** How tall the front man is, on his feet and ducking. */
const TALL = 40;
const LOW = 24;
/** Seconds to bend down, or to straighten up again. */
const BEND = 0.11;
/** A press this long before landing still counts. */
const BUFFER = 0.13;
/** A jump still counts as one off the roof this long after its edge. */
const EDGE = 0.08;
/** The push up off a companion's shoulders, in mid-air. */
const BOOST = 430;
/** How hard a dust devil throws them up. */
export const TOSS = 640;
/** Seconds a robber's pot is in the air, and the seconds from where it lands to them. */
export const LOB = 1;
const LANDS = 0.62;
/** The same for what is tipped out of a window. */
export const TIP = 0.45;
const TIPPED = 0.6;
/** How high a boulder bounces, and how much of the road it covers from one bounce to the next, as they see it. */
const BOUNCE = 72;
const BOUNCE_LONG = 190;
/** How high a guard jumps, how many seconds from his highest to his feet, and how long he crouches before it. */
const HOP = 54;
const HOP_HALF = 0.36;
const HOP_CROUCH = 0.26;
const SAFE_FOR = 1.6;
/** The same on the roads for those who have won. */
const SAFE_FOR_LESS = 1.1;
/** The stones the shepherd slings for them, at guards and horsemen alone, how far he slings one, and the seconds between two. */
const SLINGS = 3;
const SLINGS_FAR = 250;
const SLING_AGAIN = 0.8;
/** Seconds the camel runs just ahead of them. */
const CAMEL_RUNS = 6;
/** Seconds between one gift and the next at the house. */
const GIVE_EVERY = 0.6;
/** At the house each man does as the one before him this long after. */
const AFTER = 0.09;
/** Seconds to get down on one knee there, or up again, and how long they stay down for a gift. */
const KNEEL = 0.22;
const KNEEL_FOR = 0.6;
/** The room between one wise man and the next. */
export const SPACING = 36;

/** How a man is at some moment. `crouch` is how far down he is, ducking on the road or kneeling at the house. */
interface Pose {
  y: number;
  crouch: number;
  air: number;
}
export interface Hazard {
  id: number;
  kind: HazardKind;
  x: number;
  /** How far it comes for each step of theirs. */
  pace: number;
  /** The robber who throws it, for a fire, and where he stood when he did. */
  by?: number;
  from?: number;
  /** The height of the roof it stands on, 0 on the road. Up there it keeps still. */
  base: number;
}
/** The shepherd walks behind them and slings stones at guards. The camel runs ahead and kicks things off the road. */
export interface Friend {
  who: 'shepherd' | 'camel';
  x: number;
  /** When they met. */
  met: number | null;
  stones: number;
  slungAt: number;
}
export interface Man {
  gift: Gift;
  /** His place in the line, 0 in front. Slides forward when the man before him falls behind. */
  slot: number;
}
export interface Game {
  road: Road;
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
  /** The pushes of the last second: who gave each (his place in the line), where and when. */
  pushes: { slot: number; x: number; y: number; at: number }[];
  held: boolean;
  /** Whether a dust devil is throwing them up, however short the press was. */
  tossed: boolean;
  /** Whether they are told to duck, which they do as soon as they are on their feet. */
  duck: boolean;
  /** How far down they have bent, or knelt at the house, from 0 to 1. Only for the look of it: they are safe at once. */
  crouch: number;
  /** The same for being off the ground. */
  air: number;
  /** Seconds left in which a press still makes them jump. */
  wanted: number;
  men: Man[];
  /** Who fell behind, where and when, and the place further on where he waits to be met. */
  fallen: { gift: Gift; x: number; y: number; at: number; meeting: number | null; pit?: boolean }[];
  /** When a man last joined them again. */
  met: number | null;
  /** Seconds left in which nothing can touch them. */
  safe: number;
  hazards: Hazard[];
  next: number;
  /** How high the front man was at each point of the road, newest first, for the others to follow. */
  trail: ({ dist: number; at: number } & Pose)[];
  /** `away`: he has been sent off, until his next throw is near. */
  herod: { ahead: number; windup: number | null; volley: boolean; next: number; away: boolean; crown: boolean } | null;
  /** Stones left to throw, those in the air, and what they knocked away. */
  stones: number;
  thrownAt: number;
  flying: { x: number; y: number; vy: number }[];
  knocked: { what: HazardKind | 'crown'; x: number; y: number; at: number }[];
  friends: Friend[];
  /** Single stones still in the air ahead, and how many were caught. */
  loose: { x: number; y: number }[];
  picked: number;
  /** What the player has done at least once. */
  learned: Record<Skill, boolean>;
  /** Cards still hanging on the road ahead. */
  cards: { x: number; bottom: number; card: CardKey }[];
  /** Cards in hand, oldest first. */
  hand: { id: number; card: CardKey }[];
  drawn: number;
  /** The last card played, for showing it. */
  played: { card: CardKey; at: number } | null;
  /** Seconds of Shield of Faith left. */
  shield: number;
  /** Where Angel of the Lord last struck. */
  struck: { x: number; y: number; at: number } | null;
  /** The gifts laid down at the house, and when the last one was. */
  given: Gift[];
  gaveAt: number;
  /** How the front man was at the house at each moment, newest first, for the others to follow. */
  yard: ({ at: number } & Pose)[];
}

/** They set out with this much open road before them. */
const CLEAR = 300;

const learnedAll = (yes: boolean): Game['learned'] => ({ jump: yes, duck: yes, throw: yes, boost: yes, boostTwice: yes });

/** A new walk from the start of a leg, with all three men. On any road but the first there is nothing left to teach them. */
export function newGame(leg = 0, learned?: Game['learned'], road = FIRST_ROAD): Game {
  const dist = LEGS[leg].at;
  return {
    road,
    phase: 'walking',
    time: 0,
    dist,
    speed: speedAt(road, dist),
    y: 0,
    vy: 0,
    grounded: true,
    aloft: 0,
    boosts: 2,
    pushes: [],
    held: false,
    tossed: false,
    duck: false,
    crouch: 0,
    air: 0,
    wanted: 0,
    men: GIFTS.map((gift, slot) => ({ gift, slot })),
    fallen: [],
    met: null,
    safe: 0,
    hazards: [],
    next: road.course.filter(([x]) => x < dist + CLEAR).length,
    trail: [],
    herod: null,
    stones: 0,
    thrownAt: -1,
    flying: [],
    knocked: [],
    learned: { ...(isNew(road) ? learnedAll(true) : (learned ?? learnedAll(leg > 0))) },
    cards: road.cards.filter(([x]) => x > dist).map(([x, card, bottom]) => ({ x, card, bottom })),
    friends: road.friends.filter(([x]) => x > dist).map(([x, who]) => ({ who, x, met: null, stones: SLINGS, slungAt: -1 })),
    loose: road.loose.filter(([x]) => x > dist).map(([x, y]) => ({ x, y })),
    picked: 0,
    hand: [],
    drawn: 0,
    played: null,
    shield: 0,
    struck: null,
    given: [],
    gaveAt: 0,
    yard: [],
  };
}

export function legAt(dist: number): number {
  return LEGS.findLastIndex((leg) => dist >= leg.at);
}

/** How fast they walk a road at some point of it. */
const speedAt = (road: Road, x: number) => LEGS[legAt(x)].speed * road.pace;

/** Jumps, or boosts in mid-air, on the road and at the house. */
export function press(g: Game) {
  if (g.phase === 'lost') return;
  g.learned.jump = true;
  g.held = true;
  g.duck = false;
  const landing = g.vy < 0 && g.y - floorUnder(g, g.dist, g.y) < 24;
  if (g.boosts > 0 && !g.grounded && g.aloft > EDGE && !landing) {
    g.pushes.push({ slot: g.boosts, x: g.dist, y: g.y, at: g.time });
    g.boosts -= 1;
    if (g.learned.boost && g.men.length - 1 - g.boosts > 1) g.learned.boostTwice = true;
    g.learned.boost = true;
    g.vy = BOOST;
  } else g.wanted = BUFFER;
}
export function release(g: Game) {
  g.held = false;
}
/** Ducks for as long as it is held, or kneels at the house. In the air it brings them down fast. */
export function duck(g: Game, down: boolean) {
  g.duck = down && g.phase !== 'lost';
  if (!g.duck) return;
  g.wanted = 0;
  if (g.dist > LESSONS[1].x - 600) g.learned.duck = true;
}

/** Throws a stone up ahead. */
export function throwStone(g: Game) {
  if (g.phase !== 'walking' || g.stones === 0 || g.time - g.thrownAt < THROW_AGAIN) return;
  g.stones -= 1;
  g.learned.throw = true;
  g.thrownAt = g.time;
  g.flying.push({ x: g.dist + 14, y: g.y + (g.duck ? 16 : 24), vy: 20 });
}

/** The roof they would land on at `x` coming down from `y`, or the road. */
export function floorUnder({ road }: Game, x: number, y: number): number {
  return road.roofs.reduce((floor, { from, to, top }) => (x >= from - 6 && x <= to + 6 && top <= y + 0.01 ? Math.max(floor, top) : floor), 0);
}

export function meetingPlace(g: Game, meeting: number) {
  const x = g.road.meetings[meeting];
  return { x, y: floorUnder(g, x, Infinity) };
}

/** How the man in place `slot` is: as the front man was at that point of the road, or a moment ago at the house. */
export function manAt(g: Game, slot: number): Pose {
  // On the last stretch they slow down, and then it is as long after him as it was at full speed: at the same place they would hang in the air.
  const road =
    g.dist < g.road.end ? poseAt(g.trail, (p) => p.dist, g.dist - slot * SPACING) : poseAt(g.trail, (p) => p.at, g.time - (slot * SPACING) / speedAt(g.road, g.road.end));
  const yard = poseAt(g.yard, (p) => p.at, g.time - slot * AFTER);
  const y = Math.max(road.y, yard.y);
  return { y: y - pushedDown(g, slot, y), crouch: Math.max(road.crouch, yard.crouch), air: Math.max(road.air, yard.air) };
}
/** The pose at `there`, between the two nearest of `points`, which are newest first. */
function poseAt<P extends Pose>(points: P[], place: (p: P) => number, there: number): Pose {
  const i = points.findIndex((p) => place(p) <= there);
  if (i === -1) return { y: 0, crouch: 0, air: 0 };
  const from = points[i];
  const to = points[Math.max(0, i - 1)];
  const t = place(to) > place(from) ? (there - place(from)) / (place(to) - place(from)) : 0;
  const mix = (key: keyof Pose) => from[key] + (to[key] - from[key]) * t;
  return { y: mix('y'), crouch: mix('crouch'), air: mix('air') };
}
/** How far down on his knee man number `i` is to lay down his gift, from 0 to 1. He is down as it is laid, then gets up. */
export function givingAt(g: Game, i: number): number {
  if (g.phase !== 'arrived') return 0;
  const since = g.time - g.gaveAt + (g.given.length - 1 - i) * GIVE_EVERY;
  return Math.max(0, Math.min(1, 1 + since / KNEEL, 1 - (since - KNEEL_FOR) / KNEEL));
}
/** Whoever gives a push up sinks under it as he comes by the place, and rises again. */
function pushedDown(g: Game, slot: number, y: number): number {
  const push = g.pushes.findLast((p) => p.slot === Math.round(slot));
  const t = push ? (g.time - push.at) / (0.2 + 0.16 * slot) : 1;
  return t < 1 ? Math.min(30, y) * Math.sin(Math.PI * t) ** 2 : 0;
}

/** How far behind the front man each of the horsemen rides who come after them. */
export function horsemen({ road, dist }: Game): number[] {
  const { from, count } = road.horsemen;
  const off = 500 * Math.max(0, 1 - (dist - from) / 600, (dist - herodGoes(road)) / 400);
  return off > 500 ? [] : [RIDES, RIDES + 84].slice(0, count).map((back) => back + off);
}
export const isLobbed = (kind: HazardKind) => kind === 'fire' || kind === 'arrows';
/** How far a robber's pot has flown, or the arrows: 0 or less while he still has it, and 1 once it has landed. */
export const flown = (g: Game, fire: Hazard) => 1 - ((fire.x - g.dist) / g.speed - LANDS) / LOB;
/** The same for what is tipped out of a window. */
export const tipped = (g: Game, trash: Hazard) => 1 - ((trash.x - g.dist) / g.speed - TIPPED) / TIP;
/** How high a boulder is in its bounce. */
export function bounce(g: Game, { kind, x }: Hazard): number {
  const turn = (Math.PI * (x - g.dist)) / BOUNCE_LONG;
  return BOUNCE * Math.abs(kind === 'boulder' ? Math.sin(turn) : Math.cos(turn));
}

/** How high a guard is in his jump, and how far down he has crouched before it, from 0 to 1. */
export function hopping(g: Game, { id, kind, x, pace }: Hazard): { up: number; crouch: number } {
  if (kind !== 'hopGuard' && kind !== 'highGuard') return { up: 0, crouch: 0 };
  // Seconds until he gets to them. Until then he jumps again and again, each in his own time.
  const until = (x - g.dist) / (g.speed * (1 + pace) || 1);
  const some = Math.abs(Math.sin(id * 7.3));
  const last = kind === 'highGuard' ? 0 : 0.8 + 0.4 * some;
  // Not where a low roof is over him.
  const under = (top: number) => {
    const there = g.dist + until * g.speed + top * pace * g.speed;
    return g.road.roofs.some((r) => r.top < HOP + HAZARDS[kind].h && r.from < there + 35 && r.to > there - 35);
  };
  const tops = [0, 1, 2, 3].map((n) => last + n * (1.05 + 0.25 * some)).filter((top) => !under(top));
  let up = 0;
  let crouch = 0;
  for (const top of tops) {
    const before = until - top;
    up = Math.max(up, HOP * (1 - (before / HOP_HALF) ** 2));
    const down = (HOP_HALF + HOP_CROUCH - before) / HOP_CROUCH;
    if (down > 0 && down < 1) crouch = Math.sin((Math.PI / 2) * Math.min(1, down * 1.6));
  }
  return { up, crouch };
}
/** How far off the ground something is just now. */
function heightOf(g: Game, h: Hazard): number {
  if (h.kind === 'boulder' || h.kind === 'highBoulder') return bounce(g, h);
  return isGuard(h.kind) ? hopping(g, h).up : HAZARDS[h.kind].bottom;
}

/** They leap further on the faster roads, so the chasms are wider there. */
export const chasmWidth = ({ pace, level }: Pick<Road, 'pace' | 'level'>) => HAZARDS.chasm.w * pace * (0.9 + 0.05 * Math.max(0, level - 2));

/** Robbers throw their pots, and the last of the horsemen shoots his arrows. A robber who has been knocked away first throws no more. */
function lobs(g: Game) {
  g.hazards = g.hazards.filter((h) => {
    if (!isLobbed(h.kind) || h.from !== undefined || flown(g, h) <= 0) return true;
    h.from = h.kind === 'arrows' ? g.dist - Math.max(RIDES, ...horsemen(g)) : g.hazards.find((other) => other.id === h.by)?.x;
    return h.from !== undefined;
  });
}

function touches(g: Game, hazard: Hazard): boolean {
  const { kind, x, base } = hazard;
  if (kind === 'devil' || (isLobbed(kind) && flown(g, hazard) < 1) || (kind === 'trash' && tipped(g, hazard) < 1)) return false;
  // Over a chasm it is having no ground under them that counts, and nothing is forgiven but the last step.
  if (kind === 'chasm') return g.grounded && g.y === 0 && Math.abs(x - g.dist) < chasmWidth(g.road) / 2 - 6;
  if (g.shield > 0) return false;
  const { w, h } = HAZARDS[kind];
  const bottom = base + heightOf(g, hazard);
  // What stands on a roof is out of reach of a jump under it.
  if (base > 0 && g.y < base - 4) return false;
  // Nor can what is on the road reach through a roof.
  if (base === 0 && floorUnder(g, x, g.y) > 0) return false;
  const tall = g.duck && g.grounded ? LOW : TALL;
  // A little is forgiven at every edge.
  return Math.abs(x - g.dist) < w / 2 + 5 && g.y < bottom + h - 4 && g.y + tall > bottom + 2;
}

/** A card is caught. The five stones are ready to throw at once; the others wait in the hand. */
function toHand(g: Game, card: CardKey) {
  if (card === 'stones') {
    g.stones += STONES;
    g.played = { card, at: g.time };
    return;
  }
  g.hand.push({ id: g.drawn, card });
  g.drawn += 1;
}

/** One of the fallen comes back to the end of the line. */
function rejoin(g: Game, man: Game['fallen'][number]) {
  g.men.push({ gift: man.gift, slot: 0 });
  g.fallen = g.fallen.filter((other) => other !== man);
  g.met = g.time;
}

const isEnemy = (kind: HazardKind) => isGuard(kind) || kind === 'rider' || kind === 'robber';
/** The nearest guard in sight ahead. */
function guardAhead(g: Game) {
  return g.hazards.filter((h) => isEnemy(h.kind) && h.x > g.dist - 10 && h.x < g.dist + 480).sort((a, b) => a.x - b.x)[0];
}
/** Whether Herod is riding before them. He is not once he has fled, or has thrown his last. */
export const herodInSight = (g: Game) => g.herod !== null && !g.herod.away && g.herod.ahead < 480;

/** Whether a card would do anything just now. */
export function canPlay(g: Game, card: CardKey): boolean {
  if (g.phase !== 'walking') return false;
  if (card === 'angel') return guardAhead(g) !== undefined || herodInSight(g);
  if (card === 'magi') return g.fallen.length > 0;
  return true;
}

/** Plays a card from the hand, if it would do anything. */
export function playCard(g: Game, id: number) {
  const held = g.hand.find((c) => c.id === id);
  if (!held || !canPlay(g, held.card)) return;
  g.hand = g.hand.filter((c) => c !== held);
  g.played = { card: held.card, at: g.time };
  if (held.card === 'angel') {
    const guard = guardAhead(g);
    if (guard) {
      g.hazards = g.hazards.filter((h) => h !== guard);
      g.struck = { x: guard.x, y: guard.base, at: g.time };
    } else if (g.herod) {
      g.struck = { x: g.dist + g.herod.ahead, y: 0, at: g.time };
      Object.assign(g.herod, { away: true, windup: null, next: g.herod.next + THROWS_MISSED });
    }
  } else if (held.card === 'shield') g.shield = SHIELD_FOR;
  else if (held.card === 'magi') rejoin(g, g.fallen[0]);
}

function herodRides(g: Game, dt: number) {
  if (!g.herod) {
    if (g.dist < HEROD_COMES || g.dist >= herodGoes(g.road)) return;
    g.herod = { ahead: 900, windup: null, volley: false, next: 0, away: false, crown: true };
  }
  const herod = g.herod;
  const { throws } = g.road;
  if (g.dist >= herodGoes(g.road)) {
    herod.windup = null;
    herod.ahead += 420 * dt;
    if (herod.ahead > 1500) g.herod = null;
    return;
  }
  if (herod.away) {
    herod.ahead += 420 * dt;
    if (herod.next < throws.length && throws[herod.next][0] - g.dist < 420) {
      herod.away = false;
      herod.ahead = Math.min(herod.ahead, 900);
    }
    return;
  }
  herod.ahead = Math.max(HEROD_AHEAD, herod.ahead - 480 * dt);
  if (herod.windup !== null) {
    herod.windup -= dt;
    if (herod.windup <= 0) {
      herod.windup = null;
      g.hazards.push({ id: 1000 + herod.next, kind: herod.volley ? 'spears' : 'lowSpear', x: g.dist + herod.ahead - 20, pace: HAZARDS.spears.speed / speedAt(g.road, g.dist), base: 0 });
    }
  } else if (herod.next < throws.length && g.dist >= throws[herod.next][0]) {
    herod.windup = WINDUP;
    herod.volley = throws[herod.next][1];
    herod.next += 1;
  }
}

/** What the stones in the air hit. One that hits Herod spoils his throw, and the first takes his crown off. */
function stonesFly(g: Game, dt: number) {
  g.flying = g.flying.filter((stone) => {
    stone.x += (g.speed + STONE_SPEED) * dt;
    stone.vy -= 120 * dt;
    stone.y += stone.vy * dt;
    if (stone.y < 0 || stone.x > g.dist + 560) return false;
    const hit = g.hazards.find((h) => {
      if (h.kind !== 'rock' && !KNOCKED.includes(h.kind)) return false;
      const { w, h: tall } = HAZARDS[h.kind];
      const bottom = heightOf(g, h);
      return Math.abs(stone.x - h.x) < w / 2 + 6 && stone.y > h.base + bottom - 12 && stone.y < h.base + bottom + tall + 10;
    });
    if (hit) {
      if (hit.kind !== 'rock') {
        g.hazards = g.hazards.filter((h) => h !== hit);
        g.knocked.push({ what: hit.kind, x: hit.x, y: hit.base + heightOf(g, hit), at: g.time });
      }
      return false;
    }
    if (g.herod && !g.herod.away && Math.abs(stone.x - g.dist - g.herod.ahead) < 20 && stone.y < 90) {
      if (g.herod.crown) g.knocked.push({ what: 'crown', x: stone.x, y: 78, at: g.time });
      Object.assign(g.herod, { crown: false, windup: null, ahead: g.herod.ahead + 70 });
      return false;
    }
    return true;
  });
  g.knocked = g.knocked.filter((k) => g.time - k.at < 1);
}

/** A dust devil throws them up as they walk into it, or come down on it. */
function dustDevils(g: Game) {
  if (g.vy > 0 || g.y > 50 || !g.hazards.some((h) => h.kind === 'devil' && Math.abs(h.x - g.dist) < 20 && floorUnder(g, h.x, g.y) === 0)) return;
  Object.assign(g, { vy: TOSS, tossed: true, grounded: false, aloft: EDGE, wanted: 0, boosts: Math.max(0, g.men.length - 1) });
}

/** Whoever waits beside the road joins them as they come by, and helps for a while. */
function friendsHelp(g: Game, dt: number) {
  for (const friend of g.friends) {
    if (friend.met === null) {
      if (Math.abs(friend.x - g.dist) < 24 && g.y < 40) friend.met = g.time;
    } else if (friend.who === 'shepherd') {
      if (friend.stones === 0) continue; // He stays behind.
      const place = g.dist - g.men.length * SPACING;
      friend.x = Math.min(place, friend.x + (g.speed + 90) * dt);
      const ahead = g.hazards.filter((h) => h.x > g.dist + 60 && h.x < g.dist + SLINGS_FAR && Math.abs(h.base - g.y) < 20).sort((a, b) => a.x - b.x)[0];
      if (!ahead || !isEnemy(ahead.kind) || g.time - friend.slungAt < SLING_AGAIN) continue;
      friend.stones -= 1;
      friend.slungAt = g.time;
      g.flying.push({ x: g.dist + 14, y: ahead.base + 28, vy: 20 });
    } else {
      const since = g.time - friend.met;
      // It keeps out of Herod's way.
      const off = since > CAMEL_RUNS || g.dist > LEGS[2].at - 200;
      friend.x += (g.speed + (friend.x < g.dist + 190 || off ? 230 : 0)) * dt;
      const kicked = g.hazards.filter((h) => h.base === 0 && h.x < LEGS[2].at && Math.abs(h.x - friend.x) < 34 && !['locusts', 'arch', 'devil', 'fire', 'chasm', 'trash'].includes(h.kind));
      g.hazards = g.hazards.filter((h) => !kicked.includes(h));
      g.knocked.push(...kicked.map((h) => ({ what: h.kind, x: h.x, y: 0, at: g.time })));
    }
  }
  g.friends = g.friends.filter((friend) => friend.x > g.dist - 700 && !(friend.who === 'camel' && friend.met !== null && friend.x > g.dist + COMES_FROM));
}

/** The front man's jumps, pushes up and landings, and his bending down. */
function upAndDown(g: Game, dt: number) {
  g.pushes = g.pushes.filter((p) => g.time - p.at < 1);
  g.aloft += dt;
  if (g.grounded && floorUnder(g, g.dist, g.y) < g.y) g.grounded = false; // Off the end of a roof.
  if (g.grounded) g.aloft = 0;
  if (g.wanted > 0) {
    if (g.grounded || (g.vy <= 0 && g.aloft < EDGE)) {
      g.vy = JUMP;
      g.grounded = false;
      g.aloft = EDGE;
      g.wanted = 0;
    } else g.wanted = Math.max(0, g.wanted - dt);
  }
  if (!g.grounded) {
    if (g.vy <= 0) g.tossed = false;
    if (!g.held && !g.tossed && g.vy > CUT) g.vy = CUT;
    g.vy -= (GRAVITY + (g.duck ? DIVE : 0)) * dt;
    const floor = floorUnder(g, g.dist, g.y);
    g.y += g.vy * dt;
    if (g.vy <= 0 && g.y <= floor) {
      g.y = floor;
      g.vy = 0;
      g.grounded = true;
    }
  }
  if (g.grounded) g.boosts = Math.max(0, g.men.length - 1);

  g.crouch = Math.max(0, Math.min(1, g.crouch + (g.duck && g.grounded ? dt : -dt) / (g.phase === 'arrived' ? KNEEL : BEND)));
  g.air = Math.max(0, Math.min(1, g.air + (g.grounded ? -dt : dt) / BEND));
}

/** Moves everything on by `dt`, which should be small (see STEP). */
export function step(g: Game, dt: number) {
  g.time += dt;
  if (g.phase === 'lost') return;
  if (g.phase === 'arrived') {
    // They lay their gifts down one after the other.
    const next = g.men[g.given.length];
    if (next && g.time - g.gaveAt > GIVE_EVERY) {
      g.given.push(next.gift);
      g.gaveAt = g.time;
    }
    // They jump again for as long as it is held, once they are well on their feet.
    if (g.held && !g.duck && g.grounded && g.air === 0) g.wanted = BUFFER;
    upAndDown(g, dt);
    g.yard.unshift({ at: g.time, y: g.y, crouch: g.crouch, air: g.air });
    while (g.yard.length > 2 && g.yard[g.yard.length - 2].at < g.time - 3 * AFTER) g.yard.pop();
    return;
  }
  g.safe = Math.max(0, g.safe - dt);
  g.shield = Math.max(0, g.shield - dt);

  const stop = houseAt(g.road) - 62;
  if (g.dist < g.road.end) {
    const target = speedAt(g.road, g.dist);
    g.speed += Math.max(-60 * dt, Math.min(60 * dt, target - g.speed));
  } else {
    // They slow to a stop before the house.
    g.speed = Math.min(g.speed, Math.max(0, (stop - g.dist) * 1.6));
    if (stop - g.dist < 2 && g.grounded) {
      g.phase = 'arrived';
      g.duck = false;
      g.speed = 0;
      g.gaveAt = g.time;
      // The others come to rest after him.
      g.trail.unshift({ dist: g.dist, at: g.time + BEND, y: 0, crouch: 0, air: 0 });
      return;
    }
  }
  g.dist += g.speed * dt;
  upAndDown(g, dt);
  g.trail.unshift({ dist: g.dist, at: g.time, y: g.y, crouch: g.crouch, air: g.air });
  // One more than the last man needs, for the shepherd.
  while (g.trail.length > 2 && g.trail[g.trail.length - 2].dist < g.dist - 4 * SPACING) g.trail.pop();
  g.men.forEach((man, i) => {
    man.slot += Math.max(-3 * dt, Math.min(3 * dt, i - man.slot));
  });

  const { course } = g.road;
  while (g.next < course.length && course[g.next][0] < g.dist + COMES_FROM) {
    const [x, kind, base = 0] = course[g.next];
    const pace = base > 0 ? 0 : HAZARDS[kind].speed / speedAt(g.road, x);
    const by = kind === 'fire' ? course.findIndex(([, other], i) => i > g.next && other === 'robber') : undefined;
    g.hazards.push({ id: g.next, kind, x: x + (x - g.dist) * pace, pace, base, by });
    g.next += 1;
  }
  herodRides(g, dt);
  for (const h of g.hazards) h.x -= h.pace * g.speed * dt;
  // What overtakes them comes from far behind, and is gone once it is well past them.
  g.hazards = g.hazards.filter((h) => (h.pace < -1 ? h.x < g.dist + 300 : h.x > g.dist - 700));
  dustDevils(g);
  lobs(g);
  friendsHelp(g, dt);
  stonesFly(g, dt);

  for (const man of g.fallen) {
    if (man.meeting === null) {
      const free = g.road.meetings.findIndex((x, i) => x > g.dist + OUT_OF_SIGHT && !g.fallen.some((other) => other.meeting === i));
      if (free !== -1) man.meeting = free;
    } else {
      const { x, y } = meetingPlace(g, man.meeting);
      if (Math.abs(x - g.dist) < 24 && Math.abs(y - g.y) < 34) {
        rejoin(g, man);
      }
    }
  }

  for (const hung of g.cards) {
    if (Math.abs(hung.x - g.dist) < 26 && g.y + 46 > hung.bottom && g.y < hung.bottom + CARD_HEIGHT) {
      toHand(g, hung.card);
      g.cards = g.cards.filter((other) => other !== hung);
    }
  }

  const caught = g.loose.filter((stone) => Math.abs(stone.x - g.dist) < 20 && Math.abs(stone.y - g.y - 20) < 34);
  if (caught.length > 0) {
    g.loose = g.loose.filter((stone) => !caught.includes(stone));
    g.stones += caught.length;
    g.picked += caught.length;
  }

  const hit = g.safe === 0 && g.phase === 'walking' ? g.hazards.find((h) => touches(g, h)) : undefined;
  if (hit) {
    const [man] = g.men.splice(0, 1);
    const pit = hit.kind === 'chasm';
    g.fallen.push({ gift: man.gift, x: g.dist, y: floorUnder(g, g.dist, g.y), at: g.time, meeting: null, pit });
    // The others leap clear of the hole he fell down.
    if (pit) Object.assign(g, { vy: JUMP, tossed: true, grounded: false, aloft: EDGE });
    g.boosts = Math.min(g.boosts, Math.max(0, g.men.length - 1));
    g.safe = isNew(g.road) ? SAFE_FOR_LESS : SAFE_FOR;
    if (g.men.length === 0) g.phase = 'lost';
  }
}

/** The level that each new thing comes in at, to stay from then on. */
export type New = 'clouds' | 'devil' | Friend['who'] | 'lion' | 'robber' | 'boulder' | 'chasm' | 'trash' | 'rider' | 'highGuard';
export const NEW_AT: Record<New, number> = { chasm: 2, clouds: 2, shepherd: 2, highGuard: 2, lion: 3, devil: 3, robber: 4, boulder: 5, camel: 5, trash: 6, rider: 6 };
export const STEP = 1 / 120;
