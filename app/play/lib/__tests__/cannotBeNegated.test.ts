import { describe, it, expect } from 'vitest';
import { CARDS } from '@/lib/cards/lookup';
import { cannotBeNegated } from '../cannotBeNegated';

const card = (name: string) => cannotBeNegated(CARDS.find((c) => c.name === name)!.specialAbility);

describe('cards that cannot be negated', () => {
  it('knows a plain "Cannot be negated", however it is worded', () => {
    for (const name of ['Goliath (LoC)', 'Hur', 'Deception Exposed (Ap)', "Balaam's Disobedience"]) {
      expect(card(name), name).toBe(true);
    }
  });

  it('is false when it depends on something', () => {
    for (const name of ['Abednego (Azariah)', 'By My Spirit (LoC)', 'Gomer (PoC)', 'Jeshua, the Restorer (LoC)']) {
      expect(card(name), name).toBe(false);
    }
  });

  it('is false when it is about other cards, or there is none', () => {
    for (const name of ['Book of the Covenant (PoC)', 'Deborah', 'Cubus']) expect(card(name), name).toBe(false);
    expect(cannotBeNegated('')).toBe(false);
  });

  it('is false when it covers only part of the card', () => {
    expect(cannotBeNegated('You may draw 2. Cannot be negated. May band to a Hero.')).toBe(false);
    expect(cannotBeNegated('HERO: You may draw 2. EC: Discard a Hero. Cannot be negated.')).toBe(false);
    expect(cannotBeNegated('STAR: Draw 1. GE: Discard a card. Cannot be negated.')).toBe(true);
  });
});
