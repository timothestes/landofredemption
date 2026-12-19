import { describe, expect, it } from 'vitest';
import type { TerritoryLayout } from '@/app/play/lesson/lessonCanvasHandle';
import { makeAutoOrganizer, staysWherePut, type TerritoryCardPlace } from '../autoOrganize';

describe('the cards auto organize leaves where they were put', () => {
  const faceUp = (type: string) => staysWherePut({ type, isFaceDown: false });

  it('are loose Enhancements and Dominants', () => {
    expect(faceUp('GE')).toBe(true);
    expect(faceUp('EE')).toBe(true);
    expect(faceUp('GE/EE')).toBe(true);
    expect(faceUp('Dominant')).toBe(true);
  });

  it('are not the cards that live in Territory', () => {
    for (const type of ['Hero', 'Evil Character', 'Hero/GE', 'Artifact', 'Covenant', 'Curse', 'Fortress', 'Site', 'City', 'LS']) {
      expect(faceUp(type), type).toBe(false);
    }
  });

  it('are never face down: those all go in the pile, whatever they are', () => {
    expect(staysWherePut({ type: 'GE', isFaceDown: true })).toBe(false);
    expect(staysWherePut({ type: 'Dominant', isFaceDown: true })).toBe(false);
  });
});

/** Organize order for these two cards: A left of B, A painted first. */
const LAYOUT: TerritoryLayout = {
  orderedIds: ['a', 'b'],
  positions: { a: { posX: '0.1', posY: '0.2' }, b: { posX: '0.3', posY: '0.2' } },
};
const place = (id: string, posX: number | null, posY: number | null, zoneIndex: number): TerritoryCardPlace =>
  ({ id, posX, posY, zoneIndex });
const LAID_OUT = [place('a', 0.1, 0.2, 0), place('b', 0.3, 0.2, 1)];
/** B was just dropped somewhere else. */
const B_DROPPED = [place('a', 0.1, 0.2, 0), place('b', 0.7, 0.6, 1)];

describe('auto organize', () => {
  it('asks for nothing when there is no layout or the Territory is already laid out', () => {
    const organize = makeAutoOrganizer();
    expect(organize(null, B_DROPPED)).toBeNull();
    expect(organize(LAYOUT, LAID_OUT)).toBeNull();
  });

  it('asks for the layout when a card is out of place', () => {
    expect(makeAutoOrganizer()(LAYOUT, B_DROPPED)).toBe(LAYOUT);
  });

  it('asks for it when a card with no place yet has come in', () => {
    expect(makeAutoOrganizer()(LAYOUT, [place('a', 0.1, 0.2, 0), place('b', null, null, 1)])).toBe(LAYOUT);
  });

  it('asks for it when the cards are in place but painted in the wrong order', () => {
    expect(makeAutoOrganizer()(LAYOUT, [place('a', 0.1, 0.2, 5), place('b', 0.3, 0.2, 1)])).toBe(LAYOUT);
  });

  it('does not ask twice while the Territory lies as it did at the last send', () => {
    const organize = makeAutoOrganizer();
    expect(organize(LAYOUT, B_DROPPED)).toBe(LAYOUT);
    // Still on its way, or refused: either way the table has not changed.
    expect(organize(LAYOUT, B_DROPPED)).toBeNull();
    expect(organize(LAYOUT, B_DROPPED)).toBeNull();
  });

  it('asks again when a card is moved out of place after the layout landed', () => {
    const organize = makeAutoOrganizer();
    expect(organize(LAYOUT, B_DROPPED)).toBe(LAYOUT);
    expect(organize(LAYOUT, LAID_OUT)).toBeNull();
    expect(organize(LAYOUT, [place('a', 0.5, 0.5, 2), place('b', 0.3, 0.2, 1)])).toBe(LAYOUT);
  });

  it('leaves a layout alone that is undone as fast as it lands, until the layout changes', () => {
    let clock = 0;
    const organize = makeAutoOrganizer(() => clock);
    // Something else keeps laying the cards out another way.
    const undone = (n: number) => [place('a', 0.1, 0.2, n), place('b', 0.4 + n / 100, 0.2, n + 1)];
    for (let n = 0; n < 3; n++) {
      expect(organize(LAYOUT, undone(n)), `send ${n + 1}`).toBe(LAYOUT);
      clock += 100;
    }
    expect(organize(LAYOUT, undone(3))).toBeNull();

    // A card comes in: a new layout, sent as usual.
    const withC: TerritoryLayout = {
      orderedIds: ['a', 'b', 'c'],
      positions: { ...LAYOUT.positions, c: { posX: '0.5', posY: '0.2' } },
    };
    expect(organize(withC, [...undone(4), place('c', 0.9, 0.9, 9)])).toBe(withC);
  });

  it('sends the same layout again once the burst is over', () => {
    let clock = 0;
    const organize = makeAutoOrganizer(() => clock);
    const nudged = (n: number) => [place('a', 0.1, 0.2, n), place('b', 0.4 + n / 100, 0.2, n + 1)];
    for (let n = 0; n < 3; n++) organize(LAYOUT, nudged(n));
    expect(organize(LAYOUT, nudged(3))).toBeNull();
    clock += 5000;
    expect(organize(LAYOUT, nudged(4))).toBe(LAYOUT);
  });
});
