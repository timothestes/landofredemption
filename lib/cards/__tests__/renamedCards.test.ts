import { describe, it, expect } from 'vitest';
import { CARDS, findCard } from '../lookup';
import { RENAMED_CARDS } from '../renamedCards';
import { parseDeckText } from '@/app/decklist/card-search/utils/deckImportExport';
import type { Card } from '@/app/decklist/card-search/utils';
import { buildNormalizedCardMap } from '@/lib/decksheets/resolve';
import { CARD_BY_FULL_KEY } from '@/app/decklist/card-search/data/cardIndex';
import { parseCollectionFile } from '@/app/collection/utils/collectionCsv';
import { deckToGameData } from '@/app/play/lib/deckToGameData';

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

  it('the deck builder index loads a saved row with the old spelling as the corrected card', () => {
    const card = findCard(NOW)!;
    expect(CARD_BY_FULL_KEY.get(`${OLD}|${card.set}|${card.imgFile}`)?.name).toBe(NOW);
  });

  it('a collection CSV exported before the fix imports again', () => {
    const card = CARD_BY_FULL_KEY.get(`${NOW}|${findCard(NOW)!.set}|${findCard(NOW)!.imgFile}`)!;
    const { rows, errors } = parseCollectionFile(`Quantity,Name\n2,"${OLD}"`, [card]);
    expect(errors).toEqual([]);
    expect(rows.map(r => [r.card.name, r.quantity])).toEqual([[NOW, 2]]);
  });

  it('Play and Goldfish get the corrected name, which abilities are keyed by', () => {
    const card = findCard(NOW)!;
    const [game] = deckToGameData([{ card_name: OLD, card_set: card.set, card_img_file: card.imgFile, quantity: 1, zone: 'main' }]);
    expect(game.cardName).toBe(NOW);
  });
});
