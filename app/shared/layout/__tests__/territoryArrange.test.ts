import { describe, it, expect } from 'vitest';
import { arrangeTerritory, territoryGroup, type ArrangeCardInput } from '../territoryArrange';

const W = 100;
const H = 140;

function card(id: string, type: string, extra: Partial<ArrangeCardInput> = {}): ArrangeCardInput {
  return { id, name: id, type, isFaceDown: false, weaponCount: 0, ...extra };
}

const zone = (width = 1000, height = 600) => ({ x: 0, y: 0, width, height });

describe('territoryGroup', () => {
  it('puts every type with a character part in Characters', () => {
    for (const t of ['Hero', 'Evil Character', 'Hero Token', 'GE/Hero', 'Evil Character/Fortress', 'Fortress / Evil Character']) {
      expect(territoryGroup(t, false)).toBe(0);
    }
  });
  it('sorts Fortresses, Sites and Cities together', () => {
    for (const t of ['Fortress', 'Site', 'City']) expect(territoryGroup(t, false)).toBe(1);
  });
  it('sorts Artifacts, Covenants and Curses together', () => {
    for (const t of ['Artifact', 'Covenant', 'Curse', 'Dominant/Artifact/Curse']) expect(territoryGroup(t, false)).toBe(2);
  });
  it('puts everything else in the last face-up group', () => {
    for (const t of ['GE', 'EE', 'GE/EE', 'Dominant', 'Lost Soul', '']) expect(territoryGroup(t, false)).toBe(3);
  });
  it('puts a face-down card in its own group whatever its type', () => {
    expect(territoryGroup('Hero', true)).toBe(4);
    expect(territoryGroup('Site', true)).toBe(4);
  });
});

describe('arrangeTerritory', () => {
  it('returns nothing for an empty Territory', () => {
    expect(arrangeTerritory([], zone(), W, H)).toEqual({ orderedIds: [], positions: {} });
  });

  it('orders groups: characters, sites, artifacts, everything else', () => {
    const r = arrangeTerritory(
      [card('a', 'GE'), card('b', 'Site'), card('c', 'Hero'), card('d', 'Artifact')],
      zone(), W, H,
    );
    expect(r.orderedIds).toEqual(['c', 'b', 'd', 'a']);
  });

  it('lays one group edge to edge below the label strip', () => {
    const r = arrangeTerritory([card('a', 'Hero'), card('b', 'Hero'), card('c', 'Hero')], zone(), W, H);
    expect(r.orderedIds.map(id => r.positions[id].x)).toEqual([8, 114, 220]);
    expect(r.orderedIds.map(id => r.positions[id].y)).toEqual([24, 24, 24]);
  });

  it('keeps a group on the current row when the whole group fits, after a gap', () => {
    const cards = [
      card('h1', 'Hero'), card('h2', 'Hero'), card('h3', 'Hero'), card('h4', 'Hero'),
      card('s1', 'Site'), card('s2', 'Site'),
    ];
    const r = arrangeTerritory(cards, zone(1000), W, H);
    expect(r.positions.s1).toEqual({ x: 8 + 4 * 106 - 6 + 40, y: 24 });
    expect(r.positions.s2.y).toBe(24);
  });

  it('starts a group on a new row when the whole group does not fit', () => {
    const cards = [
      card('h1', 'Hero'), card('h2', 'Hero'), card('h3', 'Hero'), card('h4', 'Hero'),
      card('s1', 'Site'), card('s2', 'Site'),
    ];
    const r = arrangeTerritory(cards, zone(600), W, H);
    expect(r.positions.s1).toEqual({ x: 8, y: 24 + H + 6 });
    expect(r.positions.s2).toEqual({ x: 114, y: 24 + H + 6 });
  });

  it('continues the current row with a group that would wrap anyway', () => {
    const cards = [
      card('h1', 'Hero'), card('h2', 'Hero'),
      ...['a', 'b', 'c', 'd', 'e', 'f'].map(id => card(`g${id}`, 'GE', { name: id })),
    ];
    const r = arrangeTerritory(cards, zone(450), W, H);
    expect(r.positions.ga).toEqual({ x: 8 + 106 + 100 + 40, y: 24 });
    expect(r.positions.gb).toEqual({ x: 8, y: 24 + H + 6 });
  });

  it('wraps a group longer than a row', () => {
    const cards = ['a', 'b', 'c', 'd', 'e', 'f'].map(id => card(id, 'Hero'));
    const r = arrangeTerritory(cards, zone(450), W, H);
    const ys = r.orderedIds.map(id => r.positions[id].y);
    expect(ys).toEqual([24, 24, 24, 24, 24 + H + 6, 24 + H + 6]);
    expect(r.positions.e.x).toBe(8);
  });

  it('leaves room up-left for an attached weapon', () => {
    const r = arrangeTerritory(
      [card('w', 'Hero', { name: 'Abel', weaponCount: 1 }), card('b', 'Hero', { name: 'Boaz' })],
      zone(), W, H,
    );
    expect(r.positions.w.x).toBeCloseTo(8 + 18);
    expect(r.positions.w.y).toBeCloseTo(24 + 0.18 * H);
    expect(r.positions.b.x).toBeCloseTo(8 + 18 + W + 6);
    // Every host in the row shares the weapon row's baseline.
    expect(r.positions.b.y).toBeCloseTo(r.positions.w.y);
  });

  it('overlaps rows to stay inside a short Territory, each row lower than the last', () => {
    const cards = Array.from({ length: 12 }, (_, i) => card(`c${i}`, 'Hero'));
    const r = arrangeTerritory(cards, zone(450, 300), W, H);
    const rowYs = [...new Set(r.orderedIds.map(id => r.positions[id].y))];
    expect(rowYs).toHaveLength(3);
    expect(rowYs[0]).toBe(24);
    expect(rowYs[1]).toBeGreaterThan(rowYs[0]);
    expect(rowYs[2]).toBeGreaterThan(rowYs[1]);
    for (const id of r.orderedIds) expect(r.positions[id].y + H).toBeLessThanOrEqual(300);
  });

  it('keeps a taller weapon row inside when rows are squeezed', () => {
    // Row 2 holds a warrior with a weapon (taller than row 3).
    const cards = [
      ...['a', 'b', 'c', 'd'].map(n => card(`h${n}`, 'Hero', { name: n })),
      card('hw', 'Hero', { name: 'e', weaponCount: 1 }),
      ...['a', 'b', 'c'].map(n => card(`g${n}`, 'GE', { name: n })),
    ];
    const r = arrangeTerritory(cards, zone(450, 330), W, H);
    const wy = r.positions.hw.y;
    expect(wy - 0.18 * H).toBeGreaterThanOrEqual(24 - 1e-9); // weapon top below the label strip
    for (const id of r.orderedIds) expect(r.positions[id].y + H).toBeLessThanOrEqual(330 - 8 + 1e-9);
  });

  it('falls back to one overlapping row when stacked rows would hide the cards', () => {
    // Territory barely taller than a card (the phone layout online).
    const cards = Array.from({ length: 14 }, (_, i) => card(`c${i}`, 'Hero', { name: `n${String(i).padStart(2, '0')}` }));
    const r = arrangeTerritory(cards, zone(800, 150), W, H);
    const ys = new Set(r.orderedIds.map(id => r.positions[id].y));
    expect(ys.size).toBe(1);
    const xs = r.orderedIds.map(id => r.positions[id].x);
    for (let i = 1; i < xs.length; i++) expect(xs[i]).toBeGreaterThan(xs[i - 1]);
    expect(xs[0]).toBe(8);
    expect(xs[xs.length - 1] + W).toBeCloseTo(800 - 8);
  });

  it('counts the next row\'s weapons when judging how much of a row shows', () => {
    // Every warrior carries a weapon: each row's weapons cover the row above
    // by 0.18 × card height more than the bare row step suggests.
    const cards = Array.from({ length: 12 }, (_, i) =>
      card(`c${i}`, 'Hero', { name: `n${String(i).padStart(2, '0')}`, weaponCount: 1 }));
    const r = arrangeTerritory(cards, zone(450, 326), W, H);
    expect(new Set(r.orderedIds.map(id => r.positions[id].y)).size).toBe(1);
  });

  it('puts face-down cards last, in the order they came, never by type', () => {
    const r = arrangeTerritory(
      [card('z', 'Hero', { isFaceDown: true }), card('y', 'GE', { isFaceDown: true }), card('g', 'GE')],
      zone(), W, H,
    );
    expect(r.orderedIds).toEqual(['g', 'z', 'y']);
  });

  it('sorts inside a group by the deck builder order, so copies sit together', () => {
    const r = arrangeTerritory(
      [card('x1', 'Hero', { name: 'Moses', brigade: 'Purple', alignment: 'Good' }),
       card('y1', 'Hero', { name: 'Aaron', brigade: 'Purple', alignment: 'Good' }),
       card('x2', 'Hero', { name: 'Moses', brigade: 'Purple', alignment: 'Good' })],
      zone(), W, H,
    );
    expect(r.orderedIds).toEqual(['y1', 'x1', 'x2']);
  });

  it('offsets every position by the zone origin', () => {
    const r = arrangeTerritory([card('a', 'Hero')], { x: 50, y: 70, width: 1000, height: 600 }, W, H);
    expect(r.positions.a).toEqual({ x: 58, y: 94 });
  });
});
