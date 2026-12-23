import { describe, expect, it } from 'vitest';
import { applyOwnedFoils } from '../ownedFoils';
import type { GameCardData } from '../../actions';

const card = (cardName: string, cardImgFile: string, isReserve = false): GameCardData => ({
  cardName, cardSet: 'EoT', cardImgFile, isReserve,
  cardType: '', brigade: '', strength: '', toughness: '', alignment: '',
  identifier: '', reference: '', specialAbility: '',
});
const imgs = (cards: GameCardData[]) => cards.map((c) => c.cardImgFile);

describe('applyOwnedFoils', () => {
  it('marks only as many copies as are owned', () => {
    const deck = [card("Beast's Mark", 'BM'), card("Beast's Mark", 'BM'), card('Other', 'O')];
    expect(imgs(applyOwnedFoils(deck, new Map([["Beast's Mark|EoT|BM", 1]])))).toEqual(['BM#foil', 'BM', 'O']);
  });

  it('gives the main deck a foil before the Reserve', () => {
    const deck = [card("Beast's Mark", 'BM', true), card("Beast's Mark", 'BM')];
    expect(imgs(applyOwnedFoils(deck, new Map([["Beast's Mark|EoT|BM", 1]])))).toEqual(['BM', 'BM#foil']);
  });

  it('matches a deck row that still has .jpg, but not another printing', () => {
    const foils = new Map([['Alpha and Omega|EoT|AO', 4]]);
    const deck = [card('Alpha and Omega', 'AO.jpg'), card('Alpha and Omega', 'AO-promo')];
    expect(imgs(applyOwnedFoils(deck, foils))).toEqual(['AO.jpg#foil', 'AO-promo']);
  });

  it('leaves the deck alone without foils', () => {
    const deck = [card('Other', 'O')];
    expect(applyOwnedFoils(deck, new Map())).toBe(deck);
  });
});
