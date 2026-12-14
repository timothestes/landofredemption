import { describe, it, expect } from 'vitest';
import { statCards, countBy, sumQuantity, openingHandOdds, openingHandPairOdds, GOING_SECOND_HAND_SIZE } from '../deckStats';

interface Row {
  name: string;
  type: string;
  brigade: string;
  quantity: number;
  zone: 'main' | 'reserve' | 'maybeboard';
}

function row(name: string, zone: Row['zone'], overrides: Partial<Row> = {}): Row {
  return { name, type: 'Hero', brigade: 'Blue', quantity: 1, zone, ...overrides };
}

describe('statCards', () => {
  it('keeps main and reserve, drops maybeboard', () => {
    const cards = [row('A', 'main'), row('B', 'reserve'), row('C', 'maybeboard')];
    expect(statCards(cards).map((c) => c.name)).toEqual(['A', 'B']);
  });

  it('returns an empty list for a maybeboard-only deck', () => {
    expect(statCards([row('A', 'maybeboard'), row('B', 'maybeboard')])).toEqual([]);
  });
});

describe('sumQuantity', () => {
  it('sums copies across main and reserve only', () => {
    const cards = [
      row('A', 'main', { quantity: 3 }),
      row('B', 'reserve', { quantity: 2 }),
      row('C', 'maybeboard', { quantity: 40 }),
    ];
    expect(sumQuantity(cards)).toBe(5);
  });
});

describe('countBy', () => {
  it('excludes maybeboard cards from single-key aggregation', () => {
    const cards = [
      row('A', 'main', { type: 'Hero', quantity: 2 }),
      row('B', 'reserve', { type: 'Hero', quantity: 1 }),
      row('C', 'maybeboard', { type: 'Hero', quantity: 9 }),
      row('D', 'maybeboard', { type: 'Evil Character', quantity: 5 }),
    ];
    expect(countBy(cards, (c) => c.type)).toEqual({ Hero: 3 });
  });

  it('counts a card once per key when the key function returns several', () => {
    const cards = [
      row('A', 'main', { brigade: 'Blue/Green', quantity: 2 }),
      row('B', 'maybeboard', { brigade: 'Red', quantity: 7 }),
    ];
    expect(countBy(cards, (c) => c.brigade.split('/'))).toEqual({ Blue: 2, Green: 2 });
  });

  it('skips cards whose key function returns null', () => {
    const cards = [row('A', 'main'), row('B', 'main', { brigade: '' })];
    expect(countBy(cards, (c) => c.brigade || null)).toEqual({ Blue: 1 });
  });

  it('returns an empty record when every card is on the maybeboard', () => {
    expect(countBy([row('A', 'maybeboard')], (c) => c.type)).toEqual({});
  });
});

describe('openingHandOdds', () => {
  const isHero = (c: Row) => c.type.toLowerCase().split('/').some((part) => part.trim() === 'hero');
  const odds = (cards: Row[], handSize?: number) => openingHandOdds(cards, (c) => c.type, isHero, handSize);

  it('matches the exact figure for 10 Heroes among 43 non-Lost-Soul cards', () => {
    const result = odds([
      row('Heroes', 'main', { quantity: 10 }),
      row('Other', 'main', { type: 'Evil Character', quantity: 33 }),
      row('Souls', 'main', { type: 'Lost Soul', quantity: 7 }),
    ]);
    expect(result.matching).toBe(10);
    expect(result.handCards).toBe(43);
    // 1 - C(33,8)/C(43,8)
    expect(result.chance).toBeCloseTo(1 - 13884156 / 145008513, 10);
  });

  it('uses 11 cards for the player going second', () => {
    const cards = [
      row('Heroes', 'main', { quantity: 10 }),
      row('Other', 'main', { type: 'Evil Character', quantity: 33 }),
      row('Souls', 'main', { type: 'Lost Soul', quantity: 7 }),
    ];
    const second = odds(cards, GOING_SECOND_HAND_SIZE);
    // 1 - C(33,11)/C(43,11)
    expect(second.chance).toBeCloseTo(1 - 193536720 / 5752004349, 10);
    expect(second.chance).toBeGreaterThan(odds(cards).chance);
  });

  it('is unchanged by how many Lost Souls the deck runs, Hopper included', () => {
    const base = [
      row('Heroes', 'main', { quantity: 8 }),
      row('Other', 'main', { type: 'GE', quantity: 30 }),
    ];
    const withSouls = [
      ...base,
      row('Lost Soul "Hopper" [Matthew 18:12] [2025 - Seasonal]', 'main', { type: 'Lost Soul' }),
      row('Souls', 'main', { type: 'Lost Soul', quantity: 7 }),
    ];
    expect(odds(withSouls)).toEqual(odds(base));
  });

  it('counts dual-type Heroes and ignores reserve and maybeboard', () => {
    const result = odds([
      row('Saul/Paul', 'main', { type: 'Hero/Evil Character' }),
      row('Dual GE', 'main', { type: 'GE/Hero' }),
      row('Evil', 'main', { type: 'Evil Character', quantity: 20 }),
      row('Reserve Hero', 'reserve', { quantity: 5 }),
      row('Maybe Hero', 'maybeboard', { quantity: 5 }),
    ]);
    expect(result.matching).toBe(2);
    expect(result.handCards).toBe(22);
  });

  it('is 0 with no Heroes and 1 when every hand must hold one', () => {
    expect(odds([row('Evil', 'main', { type: 'Evil Character', quantity: 40 })]).chance).toBe(0);
    // 7 non-Heroes cannot fill an 8-card hand.
    expect(odds([
      row('Heroes', 'main', { quantity: 3 }),
      row('Evil', 'main', { type: 'Evil Character', quantity: 7 }),
    ]).chance).toBe(1);
  });

  it('handles a deck smaller than a hand, and an empty deck', () => {
    expect(odds([row('Hero', 'main'), row('Evil', 'main', { type: 'Evil Character', quantity: 3 })]).chance).toBe(1);
    expect(odds([])).toEqual({ matching: 0, handCards: 0, chance: 0 });
  });
});

describe('openingHandPairOdds', () => {
  // `type` doubles as the list of kinds a row counts as: "Hero", "GE", or
  // "Weapon+GE" for a good weapon, which is both.
  const is = (kind: string) => (c: Row) => c.type.split('+').includes(kind);
  const pair = (cards: Row[], first: string, second: string, handSize?: number) =>
    openingHandPairOdds(cards, (c) => c.type, is(first), is(second), handSize);

  /**
   * The answer by counting: deal every possible hand and keep the ones holding
   * two different cards, one that counts as `first` and another as `second`.
   */
  function byCounting(cards: Row[], first: string, second: string, handSize: number): number {
    const pool = cards
      .filter((c) => c.zone === 'main' && c.type !== 'Lost Soul')
      .flatMap((c) => Array.from({ length: c.quantity }, () => c));
    const size = Math.min(handSize, pool.length);
    let hands = 0;
    let hits = 0;
    const deal = (from: number, hand: Row[]) => {
      if (hand.length === size) {
        hands++;
        const hit = hand.some((a, i) => is(first)(a) && hand.some((b, j) => i !== j && is(second)(b)));
        if (hit) hits++;
        return;
      }
      for (let i = from; i < pool.length; i++) deal(i + 1, [...hand, pool[i]]);
    };
    deal(0, []);
    return hits / hands;
  }

  it('is 3 hands in 6 for a Hero, a GE, a card that is both and a blank, drawing 2', () => {
    // Hero+GE, Hero+both and GE+both work. Hero+blank, GE+blank and both+blank do not.
    const cards = [
      row('Hero', 'main'),
      row('Enhancement', 'main', { type: 'GE' }),
      row('Both', 'main', { type: 'Hero+GE' }),
      row('Blank', 'main', { type: 'Dominant' }),
    ];
    expect(pair(cards, 'Hero', 'GE', 2).chance).toBeCloseTo(3 / 6, 10);
    expect(byCounting(cards, 'Hero', 'GE', 2)).toBeCloseTo(3 / 6, 10);
  });

  it('matches a count of every hand when no card is both', () => {
    const cards = [
      row('Heroes', 'main', { quantity: 4 }),
      row('Enhancements', 'main', { type: 'GE', quantity: 3 }),
      row('Other', 'main', { type: 'Evil Character', quantity: 5 }),
    ];
    const result = pair(cards, 'Hero', 'GE', 4);
    expect(result).toMatchObject({ first: 4, second: 3, both: 0, handCards: 12 });
    expect(result.chance).toBeCloseTo(byCounting(cards, 'Hero', 'GE', 4), 10);
    // 1 - P(no Hero) - P(no GE) + P(neither) = 1 - (C(8,4) + C(9,4) - C(5,4)) / C(12,4)
    expect(result.chance).toBeCloseTo(1 - (70 + 126 - 5) / 495, 10);
  });

  it('does not let one card be both halves: a lone good weapon is not a weapon and an Enhancement', () => {
    const cards = [
      row('Weapons', 'main', { type: 'Weapon+GE', quantity: 2 }),
      row('Enhancements', 'main', { type: 'GE', quantity: 3 }),
      row('Other', 'main', { type: 'Evil Character', quantity: 6 }),
    ];
    const result = pair(cards, 'Weapon', 'GE', 4);
    expect(result).toMatchObject({ first: 2, second: 5, both: 2, handCards: 11 });
    expect(result.chance).toBeCloseTo(byCounting(cards, 'Weapon', 'GE', 4), 10);
    // Lower than the chance of a weapon alone, which is what one card filling both would give.
    expect(result.chance).toBeLessThan(openingHandOdds(cards, (c) => c.type, is('Weapon'), 4).chance);
    // The order the two are picked in does not matter.
    expect(pair(cards, 'GE', 'Weapon', 4).chance).toBeCloseTo(result.chance, 10);
  });

  it('matches a count of every hand when some cards are both and each side has its own', () => {
    const cards = [
      row('Good weapons', 'main', { type: 'GoodWeapon', quantity: 2 }),
      row('Evil weapons', 'main', { type: 'EvilWeapon', quantity: 3 }),
      row('Dual weapons', 'main', { type: 'GoodWeapon+EvilWeapon', quantity: 2 }),
      row('Other', 'main', { type: 'Hero', quantity: 6 }),
      row('Souls', 'main', { type: 'Lost Soul', quantity: 4 }),
      row('Reserve weapon', 'reserve', { type: 'GoodWeapon', quantity: 3 }),
    ];
    for (const handSize of [2, 3, 5]) {
      expect(pair(cards, 'GoodWeapon', 'EvilWeapon', handSize).chance)
        .toBeCloseTo(byCounting(cards, 'GoodWeapon', 'EvilWeapon', handSize), 10);
    }
    expect(pair(cards, 'GoodWeapon', 'EvilWeapon')).toMatchObject({ first: 4, second: 5, both: 2, handCards: 13 });
  });

  it('means two of them when the same kind is picked twice', () => {
    const cards = [
      row('Heroes', 'main', { quantity: 3 }),
      row('Other', 'main', { type: 'Evil Character', quantity: 7 }),
    ];
    const result = pair(cards, 'Hero', 'Hero', 4);
    expect(result).toMatchObject({ first: 3, second: 3, both: 3, handCards: 10 });
    expect(result.chance).toBeCloseTo(byCounting(cards, 'Hero', 'Hero', 4), 10);
    // 1 - P(none) - P(exactly one) = 1 - (C(7,4) + 3 * C(7,3)) / C(10,4)
    expect(result.chance).toBeCloseTo(1 - (35 + 105) / 210, 10);
  });

  it('is 0 when one copy is all there is of a kind picked twice', () => {
    const cards = [row('Hero', 'main'), row('Other', 'main', { type: 'Evil Character', quantity: 12 })];
    expect(pair(cards, 'Hero', 'Hero').chance).toBeCloseTo(0, 10);
  });

  it('is 0 when the deck has none of one kind', () => {
    const cards = [row('Heroes', 'main', { quantity: 10 }), row('Other', 'main', { type: 'Evil Character', quantity: 10 })];
    expect(pair(cards, 'Hero', 'GE').chance).toBeCloseTo(0, 10);
  });

  it('leaves Lost Souls, reserve and maybeboard out, like the single odds', () => {
    const base = [
      row('Heroes', 'main', { quantity: 6 }),
      row('Enhancements', 'main', { type: 'GE', quantity: 5 }),
      row('Other', 'main', { type: 'Evil Character', quantity: 20 }),
    ];
    const padded = [
      ...base,
      row('Souls', 'main', { type: 'Lost Soul', quantity: 7 }),
      row('Reserve GE', 'reserve', { type: 'GE', quantity: 4 }),
      row('Maybe Hero', 'maybeboard', { quantity: 4 }),
    ];
    expect(pair(padded, 'Hero', 'GE')).toEqual(pair(base, 'Hero', 'GE'));
  });

  it('goes up with 11 cards for the player going second', () => {
    const cards = [
      row('Heroes', 'main', { quantity: 10 }),
      row('Enhancements', 'main', { type: 'GE', quantity: 8 }),
      row('Other', 'main', { type: 'Evil Character', quantity: 25 }),
    ];
    const first = pair(cards, 'Hero', 'GE').chance;
    const second = pair(cards, 'Hero', 'GE', GOING_SECOND_HAND_SIZE).chance;
    // 1 - (C(33,8) + C(35,8) - C(25,8)) / C(43,8)
    expect(first).toBeCloseTo(1 - (13884156 + 23535820 - 1081575) / 145008513, 10);
    expect(second).toBeGreaterThan(first);
  });

  it('handles a deck smaller than a hand, and an empty deck', () => {
    // Every card is drawn, so the hand holds both.
    expect(pair([row('Hero', 'main'), row('GE', 'main', { type: 'GE' })], 'Hero', 'GE').chance).toBe(1);
    // The whole deck is one card that is both: still only one card.
    expect(pair([row('Both', 'main', { type: 'Hero+GE' })], 'Hero', 'GE').chance).toBe(0);
    expect(pair([], 'Hero', 'GE')).toEqual({ first: 0, second: 0, both: 0, handCards: 0, chance: 0 });
  });
});
