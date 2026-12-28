import { expect, it } from 'vitest';
import { cardDef } from '@/lib/battleRules/cards';
import { STARTER_FACES, type StarterDeck } from '../starterFaces';

it('shows the pictures the catalog has for these cards', () => {
  for (const deck of ['K', 'L'] as StarterDeck[]) {
    const { hero, villain } = STARTER_FACES[deck];
    for (const card of [hero, villain]) expect(card.img).toBe(cardDef(deck, card.name).imgFile);
  }
});
