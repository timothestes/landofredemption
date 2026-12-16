import { describe, it, expect } from 'vitest';
import { arrangeTerritory, territorySection, type ArrangeCardInput } from '../territoryArrange';

const W = 100;
const H = 140;

function card(id: string, type: string, extra: Partial<ArrangeCardInput> = {}): ArrangeCardInput {
  return { id, name: id, type, isFaceDown: false, attachedBehind: 0, attachedInFront: 0, ...extra };
}

const zone = (width = 1000, height = 600) => ({ x: 0, y: 0, width, height });

describe('territorySection', () => {
  it('puts any type with a Hero part with the Heroes', () => {
    for (const t of ['Hero', 'Hero Token', 'GE/Hero', 'Hero/Evil Character', 'Hero/Fortress']) {
      expect(territorySection(t, false)).toBe('hero');
    }
  });
  it('puts any other type with an Evil Character part with the Evil Characters', () => {
    for (const t of ['Evil Character', 'Evil Character Token', 'EE/Evil Character', 'Evil Character/Fortress', 'Fortress / Evil Character']) {
      expect(territorySection(t, false)).toBe('evil');
    }
  });
  it('sorts Fortresses, Sites and Cities together', () => {
    for (const t of ['Fortress', 'Site', 'City']) expect(territorySection(t, false)).toBe('fort');
  });
  it('sorts Artifacts, Covenants and Curses together', () => {
    for (const t of ['Artifact', 'Covenant', 'Curse', 'Dominant/Artifact/Curse']) expect(territorySection(t, false)).toBe('art');
  });
  it('puts everything else together', () => {
    for (const t of ['GE', 'EE', 'GE/EE', 'Dominant', 'Lost Soul', '']) expect(territorySection(t, false)).toBe('other');
  });
  it('puts a face-down card in the Artifact pile whatever its type', () => {
    expect(territorySection('Hero', true)).toBe('facedown');
    expect(territorySection('Site', true)).toBe('facedown');
  });
});

describe('arrangeTerritory', () => {
  it('returns nothing for an empty Territory', () => {
    expect(arrangeTerritory([], zone(), W, H)).toEqual({ orderedIds: [], positions: {} });
  });

  it('puts characters and everything else on the left, Fortresses then the Artifact pile on the right', () => {
    const r = arrangeTerritory(
      [card('a', 'GE'), card('b', 'Site'), card('c', 'Hero'), card('d', 'Artifact')],
      zone(), W, H,
    );
    expect(r.orderedIds).toEqual(['c', 'a', 'b', 'd']);
    expect(r.positions.c).toEqual({ x: 8, y: 24 });
    expect(r.positions.a).toEqual({ x: 148, y: 24 });
    expect(r.positions.b).toEqual({ x: 892, y: 24 });
    expect(r.positions.d).toEqual({ x: 892, y: 170 });
  });

  it('gives Heroes and Evil Characters their own rows', () => {
    const r = arrangeTerritory([card('e', 'Evil Character'), card('h', 'Hero')], zone(), W, H);
    expect(r.positions.h).toEqual({ x: 8, y: 24 });
    expect(r.positions.e).toEqual({ x: 8, y: 170 });
  });

  it('lets everything else share the Evil Character row when it fits', () => {
    const r = arrangeTerritory([card('h', 'Hero'), card('e', 'Evil Character'), card('g', 'GE')], zone(), W, H);
    expect(r.positions.g).toEqual({ x: 148, y: 170 });
  });

  it('wraps characters before the block on the right', () => {
    const heroes = Array.from({ length: 9 }, (_, i) => card(`h${i}`, 'Hero', { name: `n${i}` }));
    const r = arrangeTerritory([...heroes, card('f', 'Fortress')], zone(), W, H);
    // Row 0 ends 40px short of the Fortress at x 892 (x 852): 8 Heroes fit.
    expect(r.positions.h7).toEqual({ x: 8 + 7 * 106, y: 24 });
    expect(r.positions.h8).toEqual({ x: 8, y: 170 });
    expect(r.positions.f).toEqual({ x: 892, y: 24 });
  });

  it('squeezes a Fortress row wider than Territory between the edges, characters below', () => {
    const forts = Array.from({ length: 12 }, (_, i) => card(`f${i}`, 'Fortress', { name: `n${String(i).padStart(2, '0')}` }));
    const r = arrangeTerritory([...forts, card('h', 'Hero')], zone(), W, H);
    expect(r.positions.f0).toEqual({ x: 8, y: 24 });
    expect(r.positions.f11.x).toBeCloseTo(892);
    expect(r.positions.h).toEqual({ x: 8, y: 170 });
  });

  it('lines Fortresses, Cities and Sites up against the right edge', () => {
    const r = arrangeTerritory([card('s', 'Site'), card('f', 'Fortress'), card('h', 'Hero')], zone(), W, H);
    expect(r.positions.f).toEqual({ x: 786, y: 24 });
    expect(r.positions.s).toEqual({ x: 892, y: 24 });
  });

  it('fans face-down cards slightly under the face-up Artifact, painted first', () => {
    const r = arrangeTerritory(
      [card('a', 'Artifact'), card('d1', 'Hero', { isFaceDown: true }), card('d2', 'GE', { isFaceDown: true }), card('f', 'Fortress')],
      zone(), W, H,
    );
    expect(r.orderedIds).toEqual(['f', 'd1', 'd2', 'a']);
    expect(r.positions.d1).toEqual({ x: 862, y: 170 });
    expect(r.positions.d2).toEqual({ x: 877, y: 170 });
    expect(r.positions.a).toEqual({ x: 892, y: 170 });
  });

  it('gives each face-up Artifact its own spot, with the pile under the rightmost', () => {
    const r = arrangeTerritory(
      [card('a2', 'Artifact', { name: 'B' }), card('d', 'GE', { isFaceDown: true }), card('a1', 'Artifact', { name: 'A' })],
      zone(), W, H,
    );
    expect(r.orderedIds).toEqual(['a1', 'd', 'a2']);
    expect(r.positions.a1.x).toBe(771);
    expect(r.positions.d.x).toBe(877);
    expect(r.positions.a2.x).toBe(892);
  });

  it('keeps face-down cards in the order they came when there is no face-up Artifact', () => {
    const r = arrangeTerritory(
      [card('z', 'Hero', { isFaceDown: true }), card('y', 'GE', { isFaceDown: true })],
      zone(), W, H,
    );
    expect(r.orderedIds).toEqual(['z', 'y']);
    expect(r.positions.z).toEqual({ x: 877, y: 24 });
    expect(r.positions.y).toEqual({ x: 892, y: 24 });
  });

  it('lays one group edge to edge below the label strip', () => {
    const r = arrangeTerritory([card('a', 'Hero'), card('b', 'Hero'), card('c', 'Hero')], zone(), W, H);
    expect(r.orderedIds.map(id => r.positions[id].x)).toEqual([8, 114, 220]);
    expect(r.orderedIds.map(id => r.positions[id].y)).toEqual([24, 24, 24]);
  });

  it('keeps a group on the current row when the whole group fits, after a gap', () => {
    const cards = [
      card('h1', 'Hero'), card('h2', 'Hero'), card('h3', 'Hero'), card('h4', 'Hero'),
      card('s1', 'GE', { name: 'a' }), card('s2', 'GE', { name: 'b' }),
    ];
    const r = arrangeTerritory(cards, zone(1000), W, H);
    expect(r.positions.s1).toEqual({ x: 8 + 4 * 106 - 6 + 40, y: 24 });
    expect(r.positions.s2.y).toBe(24);
  });

  it('starts a group on a new row when the whole group does not fit', () => {
    const cards = [
      card('h1', 'Hero'), card('h2', 'Hero'), card('h3', 'Hero'), card('h4', 'Hero'),
      card('s1', 'GE', { name: 'a' }), card('s2', 'GE', { name: 'b' }),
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
      [card('w', 'Hero', { name: 'Abel', attachedBehind: 1 }), card('b', 'Hero', { name: 'Boaz' })],
      zone(), W, H,
    );
    expect(r.positions.w.x).toBeCloseTo(8 + 18);
    expect(r.positions.w.y).toBeCloseTo(24 + 0.18 * H);
    expect(r.positions.b.x).toBeCloseTo(8 + 18 + W + 6);
    // Every host in the row shares the weapon row's baseline.
    expect(r.positions.b.y).toBeCloseTo(r.positions.w.y);
  });

  it('leaves room down-right for an Artifact on a temple, inside the right edge', () => {
    const r = arrangeTerritory(
      [card('other', 'Fortress', { name: 'a' }), card('temple', 'Fortress', { name: 'b', attachedInFront: 1 })],
      zone(), W, H,
    );
    expect(r.positions.temple.x).toBeCloseTo(892 - 18);
    expect(r.positions.other.x).toBeCloseTo(892 - 18 - W - 6);
    expect(r.positions.temple.y).toBeCloseTo(24);
    expect(r.positions.other.y).toBeCloseTo(24);
  });

  it('starts the next row below an Artifact drawn in front', () => {
    const r = arrangeTerritory(
      [card('temple', 'Fortress', { attachedInFront: 1 }), card('art', 'Artifact')],
      zone(), W, H,
    );
    expect(r.positions.art.y).toBeCloseTo(24 + H * 1.18 + 6);
  });

  it('keeps an Artifact with Covenants on it clear of the face-down pile', () => {
    const r = arrangeTerritory([
      card('book', 'Artifact', { name: 'z', attachedInFront: 2 }),
      card('plain', 'Artifact', { name: 'a' }),
      card('d1', 'Artifact', { isFaceDown: true }),
      card('d2', 'Artifact', { isFaceDown: true }),
    ], zone(), W, H);
    expect(r.orderedIds).toEqual(['book', 'd1', 'd2', 'plain']);
    expect(r.positions.plain.x).toBeCloseTo(892);
    expect(r.positions.d1.x).toBeCloseTo(892 - 30);
    expect(r.positions.book.x + W + 2 * 18).toBeLessThanOrEqual(r.positions.d1.x - 6 + 0.001);
  });

  it('gives the face-down pile its own spot when every face-up Artifact has cards on it', () => {
    const r = arrangeTerritory([
      card('book', 'Artifact', { attachedInFront: 2 }),
      card('d1', 'Artifact', { isFaceDown: true }),
      card('d2', 'Artifact', { isFaceDown: true }),
    ], zone(), W, H);
    expect(r.orderedIds).toEqual(['book', 'd1', 'd2']);
    expect(r.positions.d2.x).toBeCloseTo(892);
    expect(r.positions.book.x + W + 2 * 18).toBeLessThanOrEqual(r.positions.d1.x - 6 + 0.001);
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
      card('hw', 'Hero', { name: 'e', attachedBehind: 1 }),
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
      card(`c${i}`, 'Hero', { name: `n${String(i).padStart(2, '0')}`, attachedInFront: 1 }));
    const r = arrangeTerritory(cards, zone(450, 326), W, H);
    expect(new Set(r.orderedIds.map(id => r.positions[id].y)).size).toBe(1);
  });

  it('ends the one-row fallback with Fortresses, then the Artifact pile', () => {
    const heroes = Array.from({ length: 10 }, (_, i) => card(`h${i}`, 'Hero', { name: `n${i}` }));
    const r = arrangeTerritory(
      [...heroes, card('a', 'Artifact'), card('d', 'GE', { isFaceDown: true }), card('f', 'Fortress')],
      zone(800, 150), W, H,
    );
    expect(new Set(r.orderedIds.map(id => r.positions[id].y)).size).toBe(1);
    expect(r.orderedIds.slice(-3)).toEqual(['f', 'd', 'a']);
    const xs = r.orderedIds.map(id => r.positions[id].x);
    for (let i = 1; i < xs.length; i++) expect(xs[i]).toBeGreaterThan(xs[i - 1]);
    expect(r.positions.a.x + W).toBeCloseTo(792);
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
