import { describe, it, expect } from 'vitest';
// Lives outside spacetimedb/src (the module's tsconfig `include`) so its vitest
// import is never pulled into `spacetime publish`; root vitest still runs it via
// the **/__tests__/** glob.
import { isLeavingPlayField, equipLinksToClear, moveDiscardsWhatIsOnIt, cardsDiscardedWith } from '../src/playField';

// A card "leaves the play field" only when it moves from an on-field zone
// (territory, land-of-bondage, battle) to an OFF-field zone (deck, hand,
// discard, reserve, banish, soul-deck, land-of-redemption). Relocations that
// keep the card in play — most importantly the battle-zone round trip — are
// NOT leaving play. This predicate gates clearing the lasting `isMeek`
// characteristic and manual `notes` in leavePlayFieldOverrides.
describe('isLeavingPlayField', () => {
  it('does not count the battle round trip as leaving play (the meek bug)', () => {
    // Entering battle from territory, and returning battle -> territory, keep
    // the card on the field, so a meek hero must stay meek across both.
    expect(isLeavingPlayField('territory', 'battle')).toBe(false);
    expect(isLeavingPlayField('battle', 'territory')).toBe(false);
  });

  it('does not count moves between any two on-field zones as leaving play', () => {
    expect(isLeavingPlayField('territory', 'land-of-bondage')).toBe(false);
    expect(isLeavingPlayField('land-of-bondage', 'battle')).toBe(false);
    expect(isLeavingPlayField('battle', 'land-of-bondage')).toBe(false);
  });

  it('counts a move to an off-field zone as leaving play', () => {
    for (const to of ['deck', 'hand', 'discard', 'reserve', 'banish', 'soul-deck', 'land-of-redemption']) {
      expect(isLeavingPlayField('territory', to)).toBe(true);
      expect(isLeavingPlayField('battle', to)).toBe(true);
      expect(isLeavingPlayField('land-of-bondage', to)).toBe(true);
    }
  });

  it('is false when the card starts off-field, regardless of destination', () => {
    expect(isLeavingPlayField('deck', 'territory')).toBe(false);
    expect(isLeavingPlayField('hand', 'battle')).toBe(false);
    expect(isLeavingPlayField('discard', 'discard')).toBe(false);
  });

  it('is false for a no-op move within the same on-field zone', () => {
    expect(isLeavingPlayField('territory', 'territory')).toBe(false);
    expect(isLeavingPlayField('battle', 'battle')).toBe(false);
  });
});

// A Hero that is discarded takes its weapon and the Enhancements placed on it
// to the discard pile. So does one that is captured, or that leaves the table
// any other way.
describe('moveDiscardsWhatIsOnIt', () => {
  it('is true when the card leaves the table', () => {
    for (const from of ['territory', 'battle', 'land-of-bondage']) {
      for (const to of ['discard', 'banish', 'hand', 'deck', 'reserve', 'soul-deck', 'land-of-redemption']) {
        expect(moveDiscardsWhatIsOnIt(from, to)).toBe(true);
      }
    }
  });

  it('is true when the card is captured, from Territory or from battle', () => {
    expect(moveDiscardsWhatIsOnIt('territory', 'land-of-bondage')).toBe(true);
    expect(moveDiscardsWhatIsOnIt('battle', 'land-of-bondage')).toBe(true);
  });

  it('is false while the card stays on the table', () => {
    expect(moveDiscardsWhatIsOnIt('territory', 'battle')).toBe(false);
    expect(moveDiscardsWhatIsOnIt('battle', 'territory')).toBe(false);
    expect(moveDiscardsWhatIsOnIt('territory', 'territory')).toBe(false);
    expect(moveDiscardsWhatIsOnIt('land-of-bondage', 'land-of-bondage')).toBe(false);
    expect(moveDiscardsWhatIsOnIt('land-of-bondage', 'territory')).toBe(false);
  });

  it('is false for a card that was not on the table', () => {
    expect(moveDiscardsWhatIsOnIt('hand', 'discard')).toBe(false);
    expect(moveDiscardsWhatIsOnIt('deck', 'land-of-bondage')).toBe(false);
  });
});

describe('cardsDiscardedWith', () => {
  type Row = { id: bigint; on: bigint; cardType: string };
  const card = (id: bigint, cardType: string, on = 0n): Row => ({ id, on, cardType });
  const read = (c: Row) => ({ id: c.id, hostId: c.on === 0n ? undefined : c.on, cardType: c.cardType });
  const discarded = (cards: Row[], ...hostIds: bigint[]) =>
    cardsDiscardedWith(cards, new Set(hostIds), read).map((c) => c.id);

  it('takes the weapon and every placed Enhancement on a Hero', () => {
    const cards = [card(1n, 'Hero'), card(2n, 'GE', 1n), card(3n, 'GE', 1n), card(4n, 'EE', 1n)];
    expect(discarded(cards, 1n)).toEqual([2n, 3n, 4n]);
  });

  it('takes what is on those cards too: the Covenant on a Book on a temple', () => {
    const cards = [card(3n, 'Covenant', 2n), card(2n, 'Artifact', 1n), card(1n, 'Fortress')];
    expect(discarded(cards, 1n).sort()).toEqual([2n, 3n]);
  });

  it('leaves the Site a rescued Lost Soul was in', () => {
    const cards = [card(1n, 'Lost Soul'), card(2n, 'Site', 1n), card(3n, 'GE', 1n)];
    expect(discarded(cards, 1n)).toEqual([3n]);
  });

  it('leaves a card that is moving in its own right', () => {
    const cards = [card(1n, 'Hero'), card(2n, 'GE', 1n), card(3n, 'GE', 1n)];
    expect(discarded(cards, 1n, 2n)).toEqual([3n]);
  });

  it('leaves what is on other cards, and unattached cards', () => {
    const cards = [card(1n, 'Hero'), card(2n, 'GE', 1n), card(3n, 'Hero'), card(4n, 'GE', 3n), card(5n, 'GE')];
    expect(discarded(cards, 1n)).toEqual([2n]);
  });
});

// A card sent to the deck (top, bottom, shuffle, exchange) has left play, so
// its equip links must go. The bug: a hero shuffled into the deck left its
// weapon in Territory still pointing at it — invisible, because the client only
// draws a weapon beside its host — and the weapon reappeared when the hero was
// searched back out.
describe('equipLinksToClear', () => {
  const card = (id: bigint, equippedToInstanceId = 0n) => ({ id, equippedToInstanceId });
  const ids = (cards: { id: bigint }[]) => cards.map((c) => c.id);

  it('unlinks a weapon whose hero leaves play', () => {
    const hero = card(1n);
    const weapon = card(2n, 1n);
    expect(ids(equipLinksToClear([hero, weapon], new Set([1n])))).toEqual([2n]);
  });

  it("clears a leaving weapon's own link", () => {
    const hero = card(1n);
    const weapon = card(2n, 1n);
    expect(ids(equipLinksToClear([hero, weapon], new Set([2n])))).toEqual([2n]);
  });

  it('clears the link when hero and weapon leave together', () => {
    const hero = card(1n);
    const weapon = card(2n, 1n);
    expect(ids(equipLinksToClear([hero, weapon], new Set([1n, 2n])))).toEqual([2n]);
  });

  it('leaves other attached pairs and unattached cards alone', () => {
    const hero = card(1n);
    const weapon = card(2n, 1n);
    const otherHero = card(3n);
    const otherWeapon = card(4n, 3n);
    expect(ids(equipLinksToClear([hero, weapon, otherHero, otherWeapon], new Set([1n])))).toEqual([2n]);
    expect(equipLinksToClear([otherHero, otherWeapon], new Set([1n]))).toEqual([]);
  });
});
