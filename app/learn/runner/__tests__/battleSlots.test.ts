import { describe, expect, it } from 'vitest';
import { battleSideOf } from '@/app/play/lib/battleMath';
import {
  characterUnder,
  enhancementPlace,
  freeBattleSlot,
  isOnACharacter,
  isSamePlace,
  isStackedInBattle,
  liesOn,
  type BattleRowCard,
} from '../battleSlots';
import { onOwnHalf } from '../opponentDriver';

/** A character standing in the row, at the row's own height. */
const character = (id: string, x: number): BattleRowCard => ({ id, x, y: freeBattleSlot([], 0).y, character: true });

// A phone held sideways: the battle zone is about 755px wide and a card 59px.
const PHONE = 59 / 755;
// A desktop at 1280x800: about 815px and 54px.
const DESKTOP = 54 / 815;

/** Fills a side one card at a time and returns where each went. */
function fill(count: number, cardRelW: number, start: number[] = []): number[] {
  const taken = [...start];
  for (let i = 0; i < count; i++) taken.push(freeBattleSlot(taken, cardRelW).x);
  return taken.slice(start.length);
}

describe('free places in battle', () => {
  it('starts clear of the totals at the foot of the zone, and counts outwards', () => {
    expect(freeBattleSlot([], PHONE)).toEqual({ x: 0.6, y: 0.2 });
    const xs = fill(3, PHONE);
    expect(xs[0]).toBe(0.6);
    expect(xs).toEqual([...xs].sort((a, b) => a - b));
  });

  it.each([['a phone', PHONE], ['a desktop', DESKTOP]])('fits four cards side by side on %s with no overlap', (_, width) => {
    const xs = fill(4, width);
    for (let i = 1; i < xs.length; i++) expect(xs[i] - xs[i - 1]).toBeGreaterThanOrEqual(width);
    // Every card is wholly inside the zone, on its owner's half.
    for (const x of xs) {
      expect(x + width).toBeLessThanOrEqual(1);
      expect(onOwnHalf({ x, y: 0.05 }).x).toBe(x);
      expect(battleSideOf({
        ownerSeat: '1', dbX: x, cardRelW: width,
        strength: '', toughness: '', brigade: '', cardType: '', specialAbility: '', isFlipped: false, cardName: '',
      })).toBe('1');
    }
  });

  it('takes the first place again once its card has left', () => {
    const [first, second, third] = fill(3, PHONE);
    expect(freeBattleSlot([second, third], PHONE).x).toBe(first);
    expect(freeBattleSlot([first, third], PHONE).x).toBe(second);
  });

  it('puts the next card right beside one the learner set down by hand, wherever that is', () => {
    // Samson dropped a little off the first place: nothing fits before him.
    const samson = 0.65;
    const [strength, honey] = fill(2, PHONE, [samson]);
    expect(strength - samson).toBeGreaterThanOrEqual(PHONE);
    expect(strength - samson).toBeLessThan(PHONE * 1.3);
    expect(honey - strength).toBeGreaterThanOrEqual(PHONE);
    expect(honey - strength).toBeLessThan(PHONE * 1.3);
    // Samson dropped far out: the first place is free, and the one after it.
    expect(fill(2, PHONE, [0.85])).toEqual(fill(2, PHONE));
  });

  it('goes half over a neighbour when the row is full, and to the outermost place after that', () => {
    const whole = fill(4, PHONE);
    const squeezed = fill(4, PHONE, whole);
    // The fifth to eighth cards cover half a neighbour, and no card exactly.
    for (const x of squeezed) {
      expect(whole).not.toContain(x);
      expect(isStackedInBattle(x, whole, PHONE)).toBe(false);
    }
    expect(new Set(squeezed).size).toBe(4);
    // After that there is nowhere left: the answer is still inside the zone.
    const overflow = freeBattleSlot([...whole, ...squeezed], PHONE);
    expect(overflow.x).toBeGreaterThanOrEqual(0.6);
    expect(overflow.x + PHONE).toBeLessThanOrEqual(1 + 1e-4);
  });

  it('assumes an ordinary card when the table has not said how wide one is', () => {
    const xs = fill(3, 0);
    expect(xs[0]).toBe(0.6);
    expect(xs[1] - xs[0]).toBeGreaterThanOrEqual(0.08);
    expect(xs[2]).toBeLessThanOrEqual(0.93);
  });
});

describe('characters in a row', () => {
  it.each([['a phone', PHONE], ['a desktop', DESKTOP]])('stand close together on %s: a tenth of a card between them, all at one height', (_, width) => {
    const taken: number[] = [];
    const ys: number[] = [];
    for (let i = 0; i < 3; i++) {
      const place = freeBattleSlot(taken, width);
      taken.push(place.x);
      ys.push(place.y);
    }
    expect(new Set(ys).size).toBe(1);
    for (let i = 1; i < taken.length; i++) expect(taken[i] - taken[i - 1]).toBeCloseTo(width * 1.1, 3);
  });

  it('puts the next character beyond the cards lying on the one before', () => {
    const hero = character('hero', 0.6);
    const first = enhancementPlace(hero, [hero], DESKTOP);
    const second = enhancementPlace(hero, [hero, { id: 'first', ...first, character: false }], DESKTOP);
    const next = freeBattleSlot([hero.x, first.x, second.x], DESKTOP);
    expect(next.x - second.x).toBeGreaterThanOrEqual(DESKTOP);
    expect(next.x - second.x).toBeLessThan(DESKTOP * 1.2);
    expect(next.y).toBe(hero.y);
  });
});

describe('an enhancement', () => {
  it.each([['a phone', PHONE], ['a desktop', DESKTOP]])('goes on its character on %s: level with it, a third of a card further out', (_, width) => {
    const hero = character('hero', 0.6);
    const place = enhancementPlace(hero, [hero], width);
    expect(place.y).toBe(hero.y);
    expect(place.x - hero.x).toBeCloseTo(width / 3, 3);
    // Most of it is over the character, and it is on the same side of the battle.
    expect(place.x - hero.x).toBeLessThan(width / 2);
    expect(onOwnHalf(place)).toEqual(place);
  });

  it('goes a third beyond the last card already on that character', () => {
    const hero = character('hero', 0.6);
    const on: BattleRowCard[] = [hero];
    for (let n = 1; n <= 3; n++) {
      const place = enhancementPlace(hero, on, DESKTOP);
      expect(place.x - hero.x, `card ${n}`).toBeCloseTo((n * DESKTOP) / 3, 3);
      expect(place.y).toBe(hero.y);
      on.push({ id: `e${n}`, ...place, character: false });
    }
  });

  it('follows its character wherever in the row, and whatever height, that character is at', () => {
    const outer: BattleRowCard = { id: 'outer', x: 0.71, y: 0.3, character: true };
    const place = enhancementPlace(outer, [character('inner', 0.6), outer], DESKTOP);
    expect(place.y).toBe(0.3);
    expect(place.x - outer.x).toBeCloseTo(DESKTOP / 3, 3);
  });

  it('stops at the edge of the zone', () => {
    const hero = character('hero', 0.92);
    const place = enhancementPlace(hero, [hero], DESKTOP);
    expect(place.x + DESKTOP).toBeLessThanOrEqual(1);
    expect(onOwnHalf(place)).toEqual(place);
    expect(isOnACharacter(place, [hero], DESKTOP)).toBe(true);
  });

  it('is played on the character it was set down nearest to, or the first one when it is not in battle yet', () => {
    const row = [character('inner', 0.6), character('outer', 0.6724), { id: 'e', x: 0.622, y: 0.2, character: false }];
    expect(characterUnder(0.61, row)!.id).toBe('inner');
    expect(characterUnder(0.55, row)!.id).toBe('inner');
    expect(characterUnder(0.66, row)!.id).toBe('outer');
    expect(characterUnder(0.9, row)!.id).toBe('outer');
    expect(characterUnder(null, row)!.id).toBe('inner');
    // Nothing to play it on: only an enhancement is there.
    expect(characterUnder(0.6, [row[2]])).toBeNull();
  });

  it('counts as lying on its character where the rule puts it, and nowhere else', () => {
    const hero = character('hero', 0.6);
    const first = enhancementPlace(hero, [hero], PHONE);
    const second = enhancementPlace(hero, [hero, { id: 'first', ...first, character: false }], PHONE);
    for (const place of [first, second]) {
      expect(liesOn(place, hero, PHONE)).toBe(true);
      expect(isOnACharacter(place, [hero], PHONE)).toBe(true);
    }
    // Straight on top of it, a little off, at another height, or beside it.
    expect(isOnACharacter({ x: hero.x, y: hero.y }, [hero], PHONE)).toBe(false);
    expect(isOnACharacter({ x: first.x + 0.004, y: hero.y }, [hero], PHONE)).toBe(false);
    expect(isOnACharacter({ x: first.x, y: 0.3 }, [hero], PHONE)).toBe(false);
    expect(isOnACharacter({ x: hero.x - PHONE / 3, y: hero.y }, [hero], PHONE)).toBe(false);
    // Another enhancement is nothing to lie on.
    expect(isOnACharacter(second, [{ id: 'first', ...first, character: false }], PHONE)).toBe(false);
  });
});

describe('the same place', () => {
  it('allows for a position sent to four places, and no more', () => {
    expect(isSamePlace({ x: 0.6724, y: 0.05 }, { x: 0.67241, y: 0.05 })).toBe(true);
    expect(isSamePlace({ x: 0.6724, y: 0.05 }, { x: 0.675, y: 0.05 })).toBe(false);
    expect(isSamePlace({ x: 0.6724, y: 0.05 }, { x: 0.6724, y: 0.06 })).toBe(false);
  });
});

describe('a stacked card', () => {
  it('is one that hides more than half of another', () => {
    expect(isStackedInBattle(0.7, [0.7], PHONE)).toBe(true);
    expect(isStackedInBattle(0.7, [0.7 + PHONE * 0.4], PHONE)).toBe(true);
    expect(isStackedInBattle(0.7, [0.7 - PHONE * 0.4], PHONE)).toBe(true);
    expect(isStackedInBattle(0.7, [0.7 + PHONE * 0.6], PHONE)).toBe(false);
    expect(isStackedInBattle(0.7, [], PHONE)).toBe(false);
  });

  it('is never what a free place gives while there is room', () => {
    const taken: number[] = [];
    for (let i = 0; i < 8; i++) {
      const { x } = freeBattleSlot(taken, PHONE);
      expect(isStackedInBattle(x, taken, PHONE), `card ${i + 1}`).toBe(false);
      taken.push(x);
    }
  });
});
