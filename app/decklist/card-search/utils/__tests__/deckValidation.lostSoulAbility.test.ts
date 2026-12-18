import { describe, it, expect } from 'vitest';
import { validateDeck } from '../deckValidation';
import type { Deck, DeckCard } from '../../types/deck';
import type { Card } from '../../utils';

function lostSoul(name: string, specialAbility: string, quantity: number): DeckCard {
  const card: Card = {
    dataLine: '',
    name,
    set: 'EoT',
    imgFile: `${name}.jpg`,
    officialSet: 'End of Times',
    type: 'Lost Soul',
    brigade: '',
    strength: '',
    toughness: '',
    class: '',
    identifier: '',
    specialAbility,
    rarity: 'Common',
    reference: 'Revelation 3:17',
    alignment: 'Neutral',
    legality: 'Rotation',
    testament: 'NT',
    isGospel: false,
  };
  return { card, quantity, zone: 'main' };
}

function soulIssues(cards: DeckCard[], format: string) {
  const deck: Deck = { name: 'Test', cards, createdAt: new Date(), updatedAt: new Date(), format };
  return validateDeck(deck).issues.filter((i) => i.category === 'souls');
}

describe('validateDeck — Lost Souls whose text says they have no ability', () => {
  const meek = 'Lost Soul "Meek" [Revelation 3:17]';

  it.each(['Type 1', 'Type 2'])('allows 7 copies of Lost Soul "Meek" in %s', (format) => {
    const issues = soulIssues([lostSoul(meek, 'Meek (has no special ability)', 7)], format);
    expect(issues.filter((i) => i.message.includes(meek))).toHaveLength(0);
  });

  it.each(['Type 1', 'Type 2'])('still limits a Lost Soul with a real ability in %s', (format) => {
    const issues = soulIssues([lostSoul('Lost Soul "Blind"', 'If a rescue attempt is made...', 2)], format);
    expect(issues.filter((i) => i.message.includes('Lost Soul "Blind"'))).toHaveLength(1);
  });
});
