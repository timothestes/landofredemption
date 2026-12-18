import { describe, it, expect } from 'vitest';
import { CARDS, findCard } from '../lookup';
import { RENAMED_CARDS } from '../renamedCards';
import { parseDeckText } from '@/app/decklist/card-search/utils/deckImportExport';
import type { Card } from '@/app/decklist/card-search/utils';
import { buildNormalizedCardMap } from '@/lib/decksheets/resolve';

const OLD = 'Nehemiah, the Viligant (Promo)';
const NOW = 'Nehemiah, the Vigilant (Promo)';

describe('renamed cards', () => {
  it('maps each old spelling to a real card, and no old spelling is still a card', () => {
    const names = new Set(CARDS.map(c => c.name));
    for (const [old, now] of Object.entries(RENAMED_CARDS)) {
      expect(names.has(now)).toBe(true);
      expect(names.has(old)).toBe(false);
    }
  });

  it('findCard resolves the old spelling a saved deck row still carries', () => {
    const card = findCard(NOW)!;
    expect(findCard(OLD)).toBe(card);
    expect(findCard(OLD, card.set, card.imgFile)).toBe(card);
  });

  it('imports a decklist copied out of Lackey, which keeps the old spelling', () => {
    const card = findCard(NOW)!;
    const pool = [{ ...card, dataLine: `${card.name}|${card.set}|${card.imgFile}` } as Card];
    const { errors, deck } = parseDeckText(`1\t${OLD}`, pool);
    expect(errors).toEqual([]);
    expect(deck!.cards.map(c => c.card.name)).toEqual([NOW]);
  });

  it('the decklist sheet generator finds the old spelling too', () => {
    expect(buildNormalizedCardMap().get(OLD)?.name).toBe(NOW);
  });
});
