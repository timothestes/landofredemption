import { describe, it, expect } from 'vitest';
import { validateDeck } from '../deckValidation';
import type { Deck, DeckCard } from '../../types/deck';
import type { Card } from '../../utils';

function card(name: string, overrides: Partial<Card> = {}): Card {
  return {
    dataLine: '',
    name,
    set: 'T',
    imgFile: `${name}.jpg`,
    officialSet: 'Test',
    type: 'Hero',
    brigade: 'Blue',
    strength: '1',
    toughness: '1',
    class: '',
    identifier: name,
    specialAbility: '',
    rarity: '',
    reference: '',
    alignment: 'Good',
    legality: '',
    testament: 'NT',
    isGospel: false,
    ...overrides,
  };
}

function paragonDeck(cards: DeckCard[], paragon?: string): Deck {
  return { name: 'Test', cards, createdAt: new Date(), updatedAt: new Date(), format: 'Paragon', paragon };
}

/** 50 cards that meet Moses: 10 White, 8 Clay/Gold, 9 Brown, 7 Gray/Pale Green, then 16 more. */
function mosesDeck(changes: { white?: number; filler?: number; reserve?: number } = {}): Deck {
  const { white = 10, filler = 6, reserve = 10 } = changes;
  return paragonDeck([
    { card: card('White Hero', { brigade: 'White' }), quantity: white, zone: 'main' },
    { card: card('Gold Hero', { brigade: 'Gold' }), quantity: 8, zone: 'main' },
    { card: card('Brown Evil', { brigade: 'Brown', alignment: 'Evil' }), quantity: 9, zone: 'main' },
    { card: card('Gray Evil', { brigade: 'Gray', alignment: 'Evil' }), quantity: 7, zone: 'main' },
    { card: card('Blue Hero', { brigade: 'Blue' }), quantity: filler, zone: 'main' },
    { card: card('Red Hero', { brigade: 'Red' }), quantity: reserve, zone: 'reserve' },
  ], 'Moses');
}

const paragonRules = (deck: Deck) => validateDeck(deck).issues.filter((i) => i.rule).map((i) => i.rule);

describe('validateDeck — Paragon', () => {
  it('passes a deck that meets every requirement', () => {
    const v = validateDeck(mosesDeck());
    expect(v.issues.filter((i) => i.type === 'error')).toEqual([]);
    expect(v.paragonStats).toEqual({ counts: [10, 8, 9, 7], dominants: 0 });
  });

  it('more than a requirement is fine: the numbers are minimums', () => {
    expect(paragonRules(mosesDeck({ white: 14, filler: 2 }))).toEqual([]);
  });

  it('one card short of a requirement is an error that names it', () => {
    const issue = validateDeck(mosesDeck({ white: 9, filler: 7 })).issues.find((i) => i.rule === 'paragon-brigades');
    expect(issue).toMatchObject({ type: 'error', message: 'Moses needs at least 10 White cards. You have 9.' });
  });

  it('a Reserve of 9 is an error: Paragon needs exactly 10', () => {
    const v = validateDeck(mosesDeck({ reserve: 9 }));
    expect(v.isValid).toBe(false);
    expect(v.issues.some((i) => i.category === 'reserve' && i.type === 'error')).toBe(true);
  });

  it('cards in the Maybe tab count toward nothing', () => {
    const deck = mosesDeck({ white: 9, filler: 7 });
    deck.cards.push({ card: card('Spare White', { brigade: 'White' }), quantity: 5, zone: 'maybeboard' });
    expect(paragonRules(deck)).toEqual(['paragon-brigades']);
  });

  it('a Paragon that is no longer in the game has to be replaced', () => {
    const v = validateDeck({ ...mosesDeck(), paragon: 'Abishai' });
    expect(v.issues.find((i) => i.rule === 'paragon-choice')).toMatchObject({
      type: 'error',
      message: "Abishai isn't a current Paragon. Choose another one in the deck builder.",
    });
    expect(v.paragonStats).toBeUndefined();
  });

  it('a Hopper Lost Soul is not allowed either', () => {
    const deck = mosesDeck({ filler: 5 });
    deck.cards.push({ card: card('Lost Soul "Hopper" (II Chronicles 28:13)', { type: 'Lost Soul', alignment: 'Neutral', brigade: '' }), quantity: 1, zone: 'main' });
    expect(paragonRules(deck)).toEqual(['paragon-no-lost-souls']);
  });

  it('a Paragon deck with no Paragon chosen is not legal', () => {
    const v = validateDeck(paragonDeck([{ card: card('Hero A'), quantity: 40, zone: 'main' }]));
    expect(v.isValid).toBe(false);
    expect(v.issues.find((i) => i.rule === 'paragon-choice')?.type).toBe('error');
  });

  it('Lost Souls in a Paragon deck are an error', () => {
    const v = validateDeck(paragonDeck([
      { card: card('Hero A'), quantity: 35, zone: 'main' },
      { card: card('Lost Soul A', { type: 'Lost Soul', alignment: 'Neutral' }), quantity: 5, zone: 'main' },
    ]));
    expect(v.issues.some((i) => i.rule === 'paragon-no-lost-souls')).toBe(true);
  });
});
