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

describe('validateDeck — Paragon checks the server does not make', () => {
  it('a Paragon deck with no Paragon chosen is not legal', () => {
    const v = validateDeck(paragonDeck([{ card: card('Hero A'), quantity: 40, zone: 'main' }]));
    expect(v.isValid).toBe(false);
    expect(v.issues.find((i) => i.rule === 'paragon-choice')?.type).toBe('error');
  });

  it('tags Lost Souls in a Paragon deck so they can be added to the server answer', () => {
    const v = validateDeck(paragonDeck([
      { card: card('Hero A'), quantity: 35, zone: 'main' },
      { card: card('Lost Soul A', { type: 'Lost Soul', alignment: 'Neutral' }), quantity: 5, zone: 'main' },
    ]));
    expect(v.issues.some((i) => i.rule === 'paragon-no-lost-souls')).toBe(true);
  });
});
