import { describe, expect, it } from 'vitest';
import { CARDS, findCard } from '@/lib/cards/lookup';
import { deckToGameData } from '../deckToGameData';

const row = (name: string) => {
  const c = findCard(name)!;
  return { card_name: c.name, card_set: c.set, card_img_file: c.imgFile, quantity: 1, zone: 'main' };
};

describe('foil-only cards in a game', () => {
  it('are always foil, and other cards are not', () => {
    const imgs = deckToGameData([row('Buckler [Fundraiser]'), row("Beast's Mark")]).map((c) => c.cardImgFile);
    expect(imgs).toEqual(['Buckler-WM#foil', findCard("Beast's Mark")!.imgFile]);
  });

  it('never also have a regular version', () => {
    const only = CARDS.filter((c) => c.foilOnly);
    expect(only).toHaveLength(38);
    expect(only.filter((c) => c.hasFoil)).toEqual([]);
  });
});
