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

/** A tossed Enhancement: it winds up, flies at the character, hits, and drops to the discard pile. */
export const TOSS = { windUp: 200, throw: 330, hit: 110, fall: 560 };
export const TOSS_HIT_MS = TOSS.windUp + TOSS.throw;
export const TOSS_MS = TOSS_HIT_MS + TOSS.hit + TOSS.fall;
/** Times it turns over in the air: whole turns, so that it can be read when it hits. */
const SPINS = 2;

interface Point { x: number; y: number }
/** Where a tossed card is `ms` after it set off. `turn` is added to how it lies, `size` multiplies its width. */
export function tossPose(ms: number, from: Point, at: Point, to: Point, width: number): Point & { turn: number; size: number; /** 0 to 1: how far down to the pile it is. */ fallen: number } {
  const way = at.x < from.x ? -1 : 1;
  const far = Math.hypot(at.x - from.x, at.y - from.y) || 1;
  const back = { x: from.x - ((at.x - from.x) / far) * width * 0.4, y: from.y - ((at.y - from.y) / far) * width * 0.4 - width * 0.12 };
  const mix = (a: Point, b: Point, t: number, arc = 0) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t - arc * 4 * t * (1 - t) });
  if (ms < TOSS.windUp) {
    const t = Math.max(0, ms) / TOSS.windUp;
    const p = 1 - (1 - t) ** 2;
    return { ...mix(from, back, p), turn: -way * 16 * p, size: 1 + 0.12 * p, fallen: 0 };
  }
  if (ms < TOSS_HIT_MS) {
    const t = (ms - TOSS.windUp) / TOSS.throw;
    const p = t ** 1.5;
    return { ...mix(back, at, p, Math.min(far * 0.18, width)), turn: way * (-16 + (360 * SPINS + 16) * p), size: 1.12 - 0.27 * p, fallen: 0 };
  }
  if (ms < TOSS_HIT_MS + TOSS.hit) return { ...at, turn: 0, size: 0.85, fallen: 0 };
  const t = Math.min(1, (ms - TOSS_HIT_MS - TOSS.hit) / TOSS.fall);
  const p = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
  return { ...mix(at, to, p, width * 0.5), turn: way * -360 * p, size: 0.85 + 0.15 * p, fallen: p };
}

/** How long after the first card the card with this turn sets off. */
export const departsAfter = (turn: number, lastTurn: number) =>
  lastTurn > 0 ? turn * Math.min(STAGGER_MS, MOST_SPREAD_MS / lastTurn) : 0;
