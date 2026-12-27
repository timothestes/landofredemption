import { describe, expect, it } from 'vitest';
import { cardTravels, departsAfter, type TravelCard } from '../cardTravel';

const card = (zone: string, more: Partial<TravelCard> = {}): TravelCard =>
  ({ zone, side: 'my', faceUp: true, img: 'x', isSoul: false, ...more });
const table = (cards: Record<string, TravelCard>) => new Map(Object.entries(cards));
const ids = (was: Record<string, TravelCard>, now: Record<string, TravelCard>) => cardTravels(table(was), table(now)).map((t) => t.id);

describe('cards travelling across the online table', () => {
  it('carries a card that changed zone or side, and nothing else', () => {
    expect(ids(
      { a: card('hand'), b: card('territory'), c: card('territory') },
      { a: card('battle'), b: card('territory'), c: card('territory', { side: 'opponent' }), d: card('territory') },
    )).toEqual(['a', 'c']);
  });

  it('leaves to the table what it deals from a deck itself', () => {
    const deck = card('deck', { faceUp: false });
    expect(ids(
      { a: deck, b: deck, c: deck, d: { ...deck, isSoul: true }, e: card('soul-deck', { side: 'shared', isSoul: true }) },
      { a: card('hand'), b: card('discard'), c: card('reserve'), d: card('land-of-bondage', { isSoul: true }), e: card('land-of-bondage', { side: 'shared', isSoul: true }) },
    )).toEqual([]);
    expect(ids({ a: deck, b: deck }, { a: card('territory'), b: card('hand', { side: 'opponent' }) })).toEqual(['a', 'b']);
  });

  it('sends an attached card off with its holder, painted under it', () => {
    const travels = cardTravels(
      table({ hero: card('battle'), other: card('battle'), sword: card('battle', { host: 'hero' }) }),
      table({ hero: card('territory'), other: card('territory'), sword: card('territory', { host: 'hero' }) }),
    );
    expect(travels.map((t) => [t.id, t.turn])).toEqual([['sword', 0], ['hero', 0], ['other', 1]]);
  });

  it('keeps an attached card apart from a holder that stays', () => {
    expect(ids(
      { hero: card('territory'), sword: card('territory', { host: 'hero' }) },
      { hero: card('territory'), sword: card('discard') },
    )).toEqual(['sword']);
  });

  it('does not fly a whole table that is being reset', () => {
    const many = (zone: string) => Object.fromEntries(Array.from({ length: 50 }, (_, i) => [`c${i}`, card(zone)]));
    expect(ids(many('territory'), many('deck'))).toEqual([]);
  });

  it('has the last of many cards leave in under a second', () => {
    expect(departsAfter(0, 0)).toBe(0);
    expect(departsAfter(1, 1)).toBe(130);
    expect(departsAfter(20, 20)).toBeLessThan(1000);
  });
});
