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

/** How long after the first card the card with this turn sets off. */
export const departsAfter = (turn: number, lastTurn: number) =>
  lastTurn > 0 ? turn * Math.min(STAGGER_MS, MOST_SPREAD_MS / lastTurn) : 0;
