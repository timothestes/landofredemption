/**
 * Shared helpers for every deck statistic the app displays.
 *
 * The maybeboard is a scratchpad of cards under consideration — it is not part
 * of the deck, so it must never reach a stat, price, or composition figure.
 * Routing all aggregation through these helpers keeps that guarantee in one
 * place instead of relying on each call site to remember the zone filter.
 */

interface ZonedCard {
  zone: string;
}

interface CountableCard extends ZonedCard {
  quantity: number;
}

/** The cards that count toward deck stats: main + reserve, never maybeboard. */
export function statCards<T extends ZonedCard>(cards: T[]): T[] {
  return cards.filter((c) => c.zone !== "maybeboard");
}

/** Total number of copies in the deck (main + reserve). */
export function sumQuantity<T extends CountableCard>(cards: T[]): number {
  return statCards(cards).reduce((sum, c) => sum + c.quantity, 0);
}

/**
 * Tally card copies by a caller-supplied key — card type, alignment, brigade.
 * `keyOf` may return several keys (a multi-brigade card counts under each) or
 * null to skip the card entirely.
 */
export function countBy<T extends CountableCard>(
  cards: T[],
  keyOf: (card: T) => string | string[] | null | undefined,
): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const card of statCards(cards)) {
    const key = keyOf(card);
    if (key == null) continue;
    const keys = Array.isArray(key) ? key : [key];
    for (const k of keys) {
      counts[k] = (counts[k] || 0) + card.quantity;
    }
  }
  return counts;
}

const OPENING_HAND_SIZE = 8;
/** Going second: the opening hand plus the first draw of 3. */
export const GOING_SECOND_HAND_SIZE = 11;

export interface OpeningHandOdds {
  /** Main-deck copies of the sought card (a Hero, a good weapon, …). */
  matching: number;
  /** Main-deck copies that can sit in an opening hand: everything but Lost Souls. */
  handCards: number;
  /** Chance, 0 to 1, that the opening hand holds at least one matching card. */
  chance: number;
}

/**
 * Exact chance of at least one matching card (a Hero, a good weapon, …) in the
 * opening hand.
 *
 * A Lost Soul drawn into the opening hand is put in play and replaced, so the
 * hand is always 8 cards drawn from the main deck's non-Lost-Soul cards. That
 * covers Hopper too: it goes to an opponent's territory and is replaced like
 * any other Lost Soul, even though it does not count toward the deck's Lost
 * Soul requirement. Lost Soul abilities that draw or search are not modelled.
 *
 * `handSize` is how many cards have been drawn: 8 for the opening hand, 11
 * once the player going second has taken their first draw of 3.
 */
export function openingHandOdds<T extends CountableCard>(
  cards: T[],
  typeOf: (card: T) => string | null | undefined,
  isTarget: (card: T) => boolean,
  handSize: number = OPENING_HAND_SIZE,
): OpeningHandOdds {
  let matching = 0;
  let handCards = 0;
  for (const card of handPool(cards, typeOf)) {
    handCards += card.quantity;
    if (isTarget(card)) matching += card.quantity;
  }

  const none = chanceOfNone(handCards, matching, Math.min(handSize, handCards));
  return { matching, handCards, chance: handCards === 0 ? 0 : 1 - none };
}

/** The main-deck cards an opening hand is drawn from: everything but Lost Souls. */
function handPool<T extends CountableCard>(
  cards: T[],
  typeOf: (card: T) => string | null | undefined,
): T[] {
  return cards.filter(
    (card) => card.zone === "main" && !(typeOf(card) || "").toLowerCase().includes("lost soul"),
  );
}

/**
 * Chance that `draws` cards out of `total` hold none of the `sought` ones:
 * C(total - sought, draws) / C(total, draws), as a running product.
 */
function chanceOfNone(total: number, sought: number, draws: number): number {
  let none = 1;
  for (let i = 0; i < draws; i++) {
    none *= Math.max(total - sought - i, 0) / (total - i);
  }
  return none;
}

export interface OpeningHandPairOdds {
  /** Main-deck copies that count as the first kind. A card that is both kinds is in each count. */
  first: number;
  /** Main-deck copies that count as the second kind. */
  second: number;
  /** Main-deck copies that count as both kinds. */
  both: number;
  /** Main-deck copies that can sit in an opening hand: everything but Lost Souls. */
  handCards: number;
  /** Chance, 0 to 1, that the opening hand holds one of each on two different cards. */
  chance: number;
}

/**
 * Exact chance that the opening hand holds two different cards, one of the
 * first kind and another of the second (a Hero and a Good Enhancement to play
 * on it). Drawn from the same cards as `openingHandOdds`.
 *
 * One card never fills both halves: a good weapon is also a Good Enhancement,
 * but "a Good Weapon and a Good Enhancement" needs a second card. Asking for
 * the same kind twice therefore means two of them.
 */
export function openingHandPairOdds<T extends CountableCard>(
  cards: T[],
  typeOf: (card: T) => string | null | undefined,
  isFirst: (card: T) => boolean,
  isSecond: (card: T) => boolean,
  handSize: number = OPENING_HAND_SIZE,
): OpeningHandPairOdds {
  let first = 0;
  let second = 0;
  let both = 0;
  let handCards = 0;
  for (const card of handPool(cards, typeOf)) {
    handCards += card.quantity;
    const a = isFirst(card);
    const b = isSecond(card);
    if (a) first += card.quantity;
    if (b) second += card.quantity;
    if (a && b) both += card.quantity;
  }
  if (handCards === 0) return { first, second, both, handCards, chance: 0 };

  const either = first + second - both;
  const draws = Math.min(handSize, handCards);
  // A hand misses when it has none of the first kind, or none of the second
  // (a hand with neither is in both of those, so it comes back out once)...
  const missingAKind =
    chanceOfNone(handCards, first, draws) +
    chanceOfNone(handCards, second, draws) -
    chanceOfNone(handCards, either, draws);
  // ...or when its only card of either kind is a single card that is both:
  // both * C(handCards - either, draws - 1) / C(handCards, draws).
  const loneBoth =
    both === 0 ? 0 : ((draws * both) / handCards) * chanceOfNone(handCards - 1, either - 1, draws - 1);
  // Clamped because the subtraction can land a hair outside 0 to 1.
  return { first, second, both, handCards, chance: Math.min(1, Math.max(0, 1 - missingAKind - loneBoth)) };
}
