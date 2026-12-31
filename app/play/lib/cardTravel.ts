/**
 * Which cards changed places on the online table, for CardTravel to carry them
 * from the old place to the new one instead of letting them jump.
 */

export interface TravelCard {
  zone: string;
  side: 'my' | 'opponent' | 'shared';
  /** This viewer sees its face where it lies. */
  faceUp: boolean;
  img: string;
  isSoul: boolean;
  /** The card it is attached to. */
  host?: string;
  /** The character it is tossed at (toss.ts). */
  tossedAt?: string;
  /** How hard it is tossed: its strength, null when that is not known. */
  tossStrength?: number | null;
}

export interface CardTravel {
  id: string;
  from: TravelCard;
  to: TravelCard;
  /** Cards with the same turn set off together: an attached card goes with its holder. */
  turn: number;
}

/** The table already deals these from a deck itself (useDealAnimation, useLostSoulDeals). */
const isDealt = (from: TravelCard, to: TravelCard) =>
  from.side === to.side && (
    (from.zone === 'deck' && ['hand', 'discard', 'reserve'].includes(to.zone))
    || (['deck', 'soul-deck'].includes(from.zone) && to.zone === 'land-of-bondage' && to.isSoul));

/** More at once than this is a table being reset, not a play to follow. */
const MOST_CARDS = 30;

export function cardTravels(was: ReadonlyMap<string, TravelCard>, now: ReadonlyMap<string, TravelCard>): CardTravel[] {
  const moved = new Map<string, { from: TravelCard; to: TravelCard }>();
  for (const [id, to] of now) {
    const from = was.get(id);
    if (from && (from.zone !== to.zone || from.side !== to.side) && !isDealt(from, to)) moved.set(id, { from, to });
  }
  if (moved.size > MOST_CARDS) return [];

  const holderOf = (id: string) => {
    const { from, to } = moved.get(id)!;
    return [to.host, from.host].find((h) => h !== undefined && moved.has(h));
  };
  const holders = [...moved.keys()].filter((id) => !holderOf(id));
  return [...moved]
    .map(([id, ends]) => ({ id, ...ends, turn: Math.max(0, holders.indexOf(holderOf(id) ?? id)) }))
    // Attached cards first, so that they are painted under their holder.
    .sort((a, b) => a.turn - b.turn || Number(!holderOf(a.id)) - Number(!holderOf(b.id)));
}

export const TRAVEL_MS = 650;
const STAGGER_MS = 130;
const MOST_SPREAD_MS = 780;

/**
 * A tossed Enhancement: it ducks, is lobbed up towards the viewer, slams down on
 * the character, bounces off and drops on the discard pile. Face up all the way.
 */
const TOSS = { windUp: 170, air: 430, settle: 170 };
export const TOSS_HIT_MS = TOSS.windUp + TOSS.air;
export const TOSS_MS = 1440;

interface Point { x: number; y: number }
const clamp = (t: number) => Math.min(1, Math.max(0, t));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const mixPoint = (a: Point, b: Point, t: number): Point => ({ x: mix(a.x, b.x, t), y: mix(a.y, b.y, t) });
const heading = (a: Point, b: Point) => {
  const far = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  return { x: (b.x - a.x) / far, y: (b.y - a.y) / far, far };
};

/** 0 to 1, how hard it hits: 1 strength .24, 5 .8, 7 and up 1. */
export const tossPower = (strength: number | null | undefined) => Math.min(1, 0.1 + 0.14 * Math.abs(strength ?? 3));
/** Both cards stand still for a moment when it hits: the harder, the longer. */
const freezeMs = (power: number) => 35 + 75 * power;

/** Where a tossed card is `ms` after it set off. `turn` is added to how it lies, `size` multiplies its width. */
export function tossPose(ms: number, from: Point, at: Point, to: Point, width: number, power: number): Point & {
  turn: number; size: number; /** 0 to 1: how high above the table. */ lift: number; /** 0 to 1: how far to the pile it is. */ fallen: number;
} {
  const way = at.x < from.x ? -1 : 1;
  const dir = heading(from, at);
  // On the side of the character nearest the pile: the rest of it can be seen, and it does not bounce back over it.
  const out = heading(at, to);
  const spot = { x: at.x + out.x * width * 0.5, y: at.y + out.y * width * 0.5 };
  const ducked = { x: from.x - dir.x * width * 0.12, y: from.y - dir.y * width * 0.12 + width * 0.08 };
  if (ms < TOSS.windUp) {
    const p = Math.sin((clamp(ms / TOSS.windUp) * Math.PI) / 2);
    return { ...mixPoint(from, ducked, p), turn: -way * 5 * p, size: 1 - 0.1 * p, lift: 0, fallen: 0 };
  }
  if (ms < TOSS_HIT_MS) {
    const t = (ms - TOSS.windUp) / TOSS.air;
    // Up fast, hangs, then comes down hard.
    const h = t < 0.45 ? 1 - (1 - t / 0.45) ** 2 : 1 - ((t - 0.45) / 0.55) ** 2.6;
    const g = mixPoint(ducked, spot, t ** 0.9);
    return { x: g.x, y: g.y - Math.min(dir.far * 0.2, width * 0.55) * h, turn: way * mix(-5, 10, t), size: 0.9 + 0.75 * h + 0.04 * t, lift: h, fallen: 0 };
  }
  const since = ms - TOSS_HIT_MS - freezeMs(power);
  if (since < 0) return { ...spot, turn: way * 10, size: 0.94 - 0.04 * power, lift: 0.05, fallen: 0 };
  const t = clamp(since / (TOSS_MS - TOSS.settle - TOSS_HIT_MS - freezeMs(power)));
  if (t < 1) {
    // Bounces off, higher when it hit harder.
    const h = 4 * t * (1 - t);
    const p = t * (0.55 + 0.45 * t);
    const g = mixPoint(spot, to, p);
    return { x: g.x, y: g.y - width * (0.2 + 0.5 * power) * h, turn: way * mix(10, -11, t), size: mix(0.92, 1, t) + (0.1 + 0.22 * power) * h, lift: 0.7 * h, fallen: p };
  }
  // And once more, small, on the pile.
  const s = clamp((ms - TOSS_MS + TOSS.settle) / TOSS.settle);
  const h = 4 * s * (1 - s);
  return { x: to.x, y: to.y - width * 0.07 * h, turn: way * -11 * (1 - s), size: 1 + 0.05 * h, lift: 0.18 * h, fallen: 1 };
}

/** What a hit does to a card, on top of how it lies; x and y in widths of a card. */
export interface Knock { x: number; y: number; turn: number; size: number }
export const KNOCK_MS = 1000;
/** The character that is hit, `ms` after: pressed flat into the table, then it springs up. `dir` is the way the card came. */
export function knockPose(ms: number, dir: Point, power: number): Knock {
  const after = ms - freezeMs(power);
  const s = after < 0 ? 1 : Math.cos((after / 250) * 2 * Math.PI) * Math.exp(-after / 170);
  return { x: dir.x * 0.05 * power * s, y: dir.y * 0.05 * power * s, turn: 7 * power * s * (dir.x < 0 ? -1 : 1), size: 1 - (0.03 + 0.15 * power) * s };
}
/** The other cards in the battle hop when something heavy lands, from 4 strength. */
export const hops = (power: number) => power >= 0.65;
export function hopPose(ms: number, power: number): Knock {
  const t = clamp((ms - 20) / 200);
  return { x: 0, y: -0.11 * power * Math.sin(Math.PI * t) * (1 - t * 0.4), turn: 0, size: 1 };
}

/** How long after the first card the card with this turn sets off. */
export const departsAfter = (turn: number, lastTurn: number) =>
  lastTurn > 0 ? turn * Math.min(STAGGER_MS, MOST_SPREAD_MS / lastTurn) : 0;
