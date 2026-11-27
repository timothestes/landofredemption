import { describe, expect, it } from 'vitest';
import { battleSideOf } from '@/app/play/lib/battleMath';
import { freeBattleSlot, isStackedInBattle } from '../battleSlots';
import { onOwnHalf } from '../opponentDriver';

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
    expect(freeBattleSlot([], PHONE)).toEqual({ x: 0.6, y: 0.05 });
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
