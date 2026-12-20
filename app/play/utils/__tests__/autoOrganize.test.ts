import { describe, expect, it } from 'vitest';
import type { TerritoryLayout } from '@/app/play/lesson/lessonCanvasHandle';
import { arrangeTerritory } from '@/app/shared/layout/territoryArrange';
import { arrangeAround, makeAutoOrganizer, type LyingCard, type TerritoryCardPlace } from '../autoOrganize';

const DESK = { zone: { x: 0, y: 0, width: 1000, height: 400 }, w: 70, h: 98 };
/** A phone's Territory in landscape (844x390), in the table's virtual px:
 *  about one card tall, so the rows give way to one row squeezed sideways. */
const PHONE = { zone: { x: 0, y: 0, width: 2091, height: 236 }, w: 164, h: 230 };

const lying = (id: string, type: string, x: number | null, y: number | null, isFaceDown = false): LyingCard =>
  ({ id, name: id, type, isFaceDown, attachedBehind: 0, attachedInFront: 0, x, y });

/** The cards after a layout has landed: where it put them, painted in its order. */
function land(cards: LyingCard[], table: typeof DESK): LyingCard[] {
  const { orderedIds, positions } = arrangeAround(cards, table.zone, table.w, table.h);
  expect([...orderedIds].sort()).toEqual(cards.map((c) => c.id).sort());
  return orderedIds.map((id) => ({ ...cards.find((c) => c.id === id)!, ...positions[id] }));
}
const same = (a: LyingCard[], b: LyingCard[]) =>
  a.length === b.length &&
  a.every((c, i) => c.id === b[i].id && Math.abs(c.x! - b[i].x!) < 1e-6 && Math.abs(c.y! - b[i].y!) < 1e-6);
/** Lays out again and again until nothing moves. Returns the cards and how many layouts it took. */
function settle(cards: LyingCard[], table: typeof DESK) {
  for (let rounds = 0; rounds < 10; rounds++) {
    const next = land(cards, table);
    if (same(cards, next)) return { cards, rounds };
    cards = next;
  }
  throw new Error('never settled');
}
const at = (cards: LyingCard[], id: string) => cards.find((c) => c.id === id)!;

describe('an Enhancement or Dominant played on a card', () => {
  /** Two Heroes dropped anywhere, then laid out. */
  const heroes = () => settle([lying('samson', 'Hero', 300, 200), lying('gideon', 'Hero', 500, 220)], DESK).cards;

  it('stays on that card, and is painted after every card with a place', () => {
    const [samson, gideon] = heroes();
    const cards = [samson, gideon, lying('benedictus', 'GE', samson.x! + 12, samson.y! + 14)];
    const { orderedIds, positions } = arrangeAround(cards, DESK.zone, DESK.w, DESK.h);
    expect(orderedIds).toEqual(['samson', 'gideon', 'benedictus']);
    expect(positions.benedictus).toEqual({ x: samson.x! + 12, y: samson.y! + 14 });
    expect(settle(cards, DESK).rounds).toBe(0);
  });

  it('moves with the card when the layout moves it', () => {
    const [samson, gideon] = heroes();
    // Samson leaves; Gideon, with Benedictus on him, closes up.
    const cards = [gideon, lying('benedictus', 'GE', gideon.x! + 12, gideon.y! + 14)];
    const after = land(cards, DESK);
    expect(at(after, 'gideon').x).toBeCloseTo(samson.x!);
    expect(at(after, 'benedictus').x! - at(after, 'gideon').x!).toBeCloseTo(12);
    expect(at(after, 'benedictus').y! - at(after, 'gideon').y!).toBeCloseTo(14);
  });

  it('is laid out in a row once the card under it has gone', () => {
    const [samson, gideon] = heroes();
    const cards = [gideon, lying('benedictus', 'GE', samson.x! + 12, samson.y! + 14)];
    const button = arrangeTerritory(cards, DESK.zone, DESK.w, DESK.h);
    expect(arrangeAround(cards, DESK.zone, DESK.w, DESK.h)).toEqual(button);
  });

  it('may be any card with a place: a Dominant on a Fortress stays on it', () => {
    const temple = settle([lying('temple', 'Fortress', 400, 200)], DESK).cards[0];
    const cards = [temple, lying('glory', 'Dominant', temple.x! - 10, temple.y! + 10)];
    expect(settle(cards, DESK).rounds).toBe(0);
  });

  it('stays when it is also a character', () => {
    const [samson, gideon] = heroes();
    const cards = [samson, gideon, lying('spirit', 'EE/Evil Character', gideon.x! + 10, gideon.y! + 10)];
    expect(settle(cards, DESK).rounds).toBe(0);
  });
});

describe('an Enhancement or Dominant that is not on a card', () => {
  it('gets a place like any other card when it lies on open table', () => {
    const cards = [lying('samson', 'Hero', 300, 200), lying('speech', 'GE', 700, 250), lying('guardian', 'Dominant', 20, 30)];
    expect(arrangeAround(cards, DESK.zone, DESK.w, DESK.h)).toEqual(arrangeTerritory(cards, DESK.zone, DESK.w, DESK.h));
  });

  it('keeps a Dominant in one spot as cards come and go, Fortress and Artifacts beside it', () => {
    // Desktop online: Territory about 1.5 cards tall.
    const table = { zone: { x: 0, y: 0, width: 1185, height: 170 }, w: 78, h: 109 };
    let cards = settle([
      lying('temple', 'Fortress', 600, 40), lying('woes', 'Dominant', 300, 40), lying('ark', 'Artifact', 700, 60),
    ], table).cards;
    const spot = { x: at(cards, 'woes').x, y: at(cards, 'woes').y };
    const arrivals = [
      lying('samson', 'Hero', 100, 40), lying('goliath', 'Evil Character', 200, 60), lying('speech', 'GE', 400, 60),
      lying('gideon', 'Hero', 150, 30), lying('hidden', 'GE', 500, 50, true), lying('pharaoh', 'Evil Character', 250, 50),
    ];
    for (const card of arrivals) {
      cards = settle([...cards, card], table).cards;
      expect(at(cards, 'woes')).toMatchObject(spot);
    }
    cards = settle(cards.filter((c) => c.id !== 'samson' && c.id !== 'goliath'), table).cards;
    expect(at(cards, 'woes')).toMatchObject(spot);
  });

  it('gets a place when it only touches a card', () => {
    const cards = [lying('samson', 'Hero', 300, 200), lying('speech', 'GE', 300 + DESK.w - 10, 200)];
    expect(arrangeAround(cards, DESK.zone, DESK.w, DESK.h)).toEqual(arrangeTerritory(cards, DESK.zone, DESK.w, DESK.h));
  });

  it('gets a place when the other card was put down on top of it', () => {
    const cards = [lying('speech', 'GE', 300, 200), lying('samson', 'Hero', 310, 210)];
    expect(arrangeAround(cards, DESK.zone, DESK.w, DESK.h)).toEqual(arrangeTerritory(cards, DESK.zone, DESK.w, DESK.h));
  });

  it('goes in the pile when it is face down, whatever it lies on', () => {
    const cards = [lying('samson', 'Hero', 300, 200), lying('hidden', 'GE', 310, 210, true)];
    expect(arrangeAround(cards, DESK.zone, DESK.w, DESK.h)).toEqual(arrangeTerritory(cards, DESK.zone, DESK.w, DESK.h));
  });

  it('gets a place when it has none yet', () => {
    const cards = [lying('samson', 'Hero', 300, 200), lying('speech', 'GE', null, null)];
    expect(arrangeAround(cards, DESK.zone, DESK.w, DESK.h)).toEqual(arrangeTerritory(cards, DESK.zone, DESK.w, DESK.h));
  });
});

describe('a card that is neither', () => {
  it('never stays on another card', () => {
    const cards = [lying('samson', 'Hero', 300, 200), lying('gideon', 'Hero', 310, 210), lying('ark', 'Artifact', 305, 205)];
    expect(arrangeAround(cards, DESK.zone, DESK.w, DESK.h)).toEqual(arrangeTerritory(cards, DESK.zone, DESK.w, DESK.h));
  });
});

describe('laying out again and again', () => {
  const crowd = (table: typeof DESK) => [
    ...['h1', 'h2', 'h3', 'h4', 'h5', 'h6'].map((id, i) => lying(id, 'Hero', 10 + i * 5, 10)),
    ...['e1', 'e2', 'e3', 'e4', 'e5'].map((id, i) => lying(id, 'Evil Character', 40 + i * 5, 30)),
    lying('speech', 'GE', table.zone.width - table.w, 20),
    lying('guardian', 'Dominant', 5, 5),
  ];

  it.each([['a desktop', DESK], ['a phone', PHONE]])('settles on %s Territory, and stays settled', (_, table) => {
    // As the Organize button leaves it: on a phone the rows are squeezed, so
    // cards with places of their own lie over their neighbours.
    const button = arrangeTerritory(crowd(table), table.zone, table.w, table.h);
    const pressed = button.orderedIds.map((id) => ({ ...at(crowd(table), id), ...button.positions[id] }));
    const { cards, rounds } = settle(pressed, table);
    expect(rounds).toBeLessThanOrEqual(3);
    expect(settle(cards, table).rounds).toBe(0);
  });

  it.each([['a desktop', DESK], ['a phone', PHONE]])('settles on %s Territory from wherever the cards were dropped', (_, table) => {
    const { cards, rounds } = settle(crowd(table), table);
    expect(rounds).toBeLessThanOrEqual(3);
    expect(settle(cards, table).rounds).toBe(0);
  });

  it('settles on a phone when an Enhancement is played on the last Evil Character', () => {
    const settled = settle(crowd(PHONE), PHONE).cards;
    const e5 = at(settled, 'e5');
    const { cards, rounds } = settle([...settled, lying('envy', 'EE', e5.x! + 8, e5.y! + 8)], PHONE);
    expect(rounds).toBeLessThanOrEqual(3);
    expect(at(cards, 'envy').x! - at(cards, 'e5').x!).toBeCloseTo(8);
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

  /** Something else keeps laying the cards out another way. */
  const undone = (n: number) => [place('a', 0.1, 0.2, n), place('b', 0.4 + n / 100, 0.2, n + 1)];

  it('stops sending when its layouts are undone as fast as they land, whichever layouts they are', () => {
    let clock = 0;
    const organize = makeAutoOrganizer(() => clock);
    const other: TerritoryLayout = { ...LAYOUT, positions: { ...LAYOUT.positions, b: { posX: '0.35', posY: '0.2' } } };
    for (let n = 0; n < 6; n++) {
      const layout = n % 2 ? other : LAYOUT;
      expect(organize(layout, undone(n)), `send ${n + 1}`).toBe(layout);
      clock += 100;
    }
    expect(organize(LAYOUT, undone(6))).toBeNull();
    expect(organize(other, undone(7))).toBeNull();
  });

  it('sends again once the burst is over', () => {
    let clock = 0;
    const organize = makeAutoOrganizer(() => clock);
    for (let n = 0; n < 6; n++) organize(LAYOUT, undone(n));
    expect(organize(LAYOUT, undone(6))).toBeNull();
    clock += 5000;
    expect(organize(LAYOUT, undone(7))).toBe(LAYOUT);
  });
});
