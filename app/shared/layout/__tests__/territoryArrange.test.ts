import { describe, it, expect } from 'vitest';
import { arrangeTerritory, territorySection, type ArrangeCardInput } from '../territoryArrange';

const W = 100;
const H = 140;

function card(id: string, type: string, extra: Partial<ArrangeCardInput> = {}): ArrangeCardInput {
  return { id, name: id, type, isFaceDown: false, attachedBehind: 0, attachedInFront: 0, ...extra };
}

const token = (id: string, name: string, extra: Partial<ArrangeCardInput> = {}) =>
  card(id, 'Hero Token', { name, isToken: true, ...extra });

const zone = (width = 1000, height = 600) => ({ x: 0, y: 0, width, height });

/** Lays the cards out, then again in the order the first layout painted them
 *  (the order the next Organize reads them in). */
function twice(cards: ArrangeCardInput[], z: ReturnType<typeof zone>) {
  const first = arrangeTerritory(cards, z, W, H);
  const byId = new Map(cards.map(c => [c.id, c]));
  const second = arrangeTerritory(first.orderedIds.map(id => byId.get(id)!), z, W, H);
  return { first, second };
}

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
  it('puts Dominants on their own', () => {
    expect(territorySection('Dominant', false)).toBe('dominant');
  });
  it('puts everything else together', () => {
    for (const t of ['GE', 'EE', 'GE/EE', 'Lost Soul', '']) expect(territorySection(t, false)).toBe('other');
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

  describe('fixed spots on the right', () => {
    it('keeps the Artifact pile under the Fortress row with no Fortress yet', () => {
      const r = arrangeTerritory([card('h', 'Hero'), card('d', 'Artifact')], zone(), W, H);
      expect(r.positions.d).toEqual({ x: 892, y: 170 });
    });

    it('gives the corner to the first Fortress, Site or City played; later ones go to its left', () => {
      const r = arrangeTerritory([card('s', 'Site'), card('f', 'Fortress'), card('h', 'Hero')], zone(), W, H);
      expect(r.positions.s).toEqual({ x: 892, y: 24 });
      expect(r.positions.f).toEqual({ x: 786, y: 24 });
    });

    it('never moves the Fortresses or the pile as characters come in, even when rows overlap', () => {
      const block = [card('f', 'Fortress'), card('a', 'Artifact'), card('d', 'GE', { isFaceDown: true })];
      const alone = arrangeTerritory(block, zone(), W, H);
      for (const n of [1, 9, 30, 50]) {
        const heroes = Array.from({ length: n }, (_, i) => card(`h${i}`, 'Hero'));
        const r = arrangeTerritory([...heroes, ...block], zone(), W, H);
        for (const id of ['f', 'a', 'd']) expect(r.positions[id]).toEqual(alone.positions[id]);
      }
    });

    it('puts Dominants left of the Fortresses on the top row, in the order played', () => {
      const r = arrangeTerritory(
        [card('d1', 'Dominant'), card('f', 'Fortress'), card('d2', 'Dominant'), card('h', 'Hero')],
        zone(), W, H,
      );
      expect(r.positions.f).toEqual({ x: 892, y: 24 });
      expect(r.positions.d1).toEqual({ x: 892 - 40 - W, y: 24 });
      expect(r.positions.d2).toEqual({ x: 892 - 40 - W - 6 - W, y: 24 });
      expect(r.positions.h).toEqual({ x: 8, y: 24 });
    });

    it('gives the corner to a Dominant with no Fortress, Artifacts in their spot below', () => {
      const r = arrangeTerritory([card('d', 'Dominant'), card('a', 'Artifact')], zone(), W, H);
      expect(r.positions.d).toEqual({ x: 892, y: 24 });
      expect(r.positions.a).toEqual({ x: 892, y: 170 });
    });

    it('never moves a Dominant as characters, Enhancements and Artifacts come in', () => {
      const block = [card('f', 'Fortress'), card('dom', 'Dominant')];
      const alone = arrangeTerritory(block, zone(), W, H);
      const more = [
        [card('h1', 'Hero')],
        [card('e1', 'Evil Character'), card('g1', 'GE')],
        [card('h1', 'Hero'), card('h2', 'Hero'), card('e1', 'Evil Character'), card('g1', 'GE'), card('g2', 'EE')],
        [card('a1', 'Artifact'), card('a2', 'Covenant'), card('fd', 'GE', { isFaceDown: true })],
        Array.from({ length: 30 }, (_, i) => card(`h${i}`, i % 2 ? 'Hero' : 'Evil Character')),
      ];
      for (const extra of more) {
        const r = arrangeTerritory([...extra.slice(0, 1), ...block, ...extra.slice(1)], zone(), W, H);
        expect(r.positions.dom).toEqual(alone.positions.dom);
      }
    });

    it('wraps characters before the block on the right', () => {
      const heroes = Array.from({ length: 9 }, (_, i) => card(`h${i}`, 'Hero'));
      const r = arrangeTerritory([...heroes, card('f', 'Fortress')], zone(), W, H);
      // Row 0 ends 40px short of the Fortress at x 892 (x 852): 8 Heroes fit.
      expect(r.positions.h7).toEqual({ x: 8 + 7 * 106, y: 24 });
      expect(r.positions.h8).toEqual({ x: 8, y: 170 });
      expect(r.positions.f).toEqual({ x: 892, y: 24 });
    });

    it('keeps characters left of the block on every row, below it too', () => {
      const heroes = Array.from({ length: 30 }, (_, i) => card(`h${i}`, 'Hero'));
      const r = arrangeTerritory([...heroes, card('f', 'Fortress')], zone(), W, H);
      for (const h of heroes) expect(r.positions[h.id].x + W).toBeLessThanOrEqual(852 + 1e-9);
    });

    it('overlaps more Fortresses than half of Territory holds toward the corner, characters beside them', () => {
      const forts = Array.from({ length: 12 }, (_, i) => card(`f${i}`, 'Fortress'));
      const r = arrangeTerritory([...forts, card('h', 'Hero')], zone(), W, H);
      expect(r.positions.f0).toEqual({ x: 892, y: 24 });
      expect(r.positions.f11.x).toBeCloseTo(992 - 492);
      for (let i = 1; i < 12; i++) expect(r.positions[`f${i}`].x).toBeLessThan(r.positions[`f${i - 1}`].x);
      expect(r.positions.h).toEqual({ x: 8, y: 24 });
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

    it('tops the pile with the newest face-up Artifact; the others sit to its left in the order played', () => {
      const r = arrangeTerritory(
        [card('a1', 'Artifact'), card('d', 'GE', { isFaceDown: true }), card('a2', 'Artifact'), card('a3', 'Covenant')],
        zone(), W, H,
      );
      expect(r.orderedIds).toEqual(['a1', 'a2', 'd', 'a3']);
      expect(r.positions.d.x).toBe(877);
      expect(r.positions.a3.x).toBe(892);
      expect(r.positions.a1.x).toBe(877 - 6 - W);
      expect(r.positions.a2.x).toBe(877 - 2 * (6 + W));
    });

    it('tops the pile with the newest face-down card when no Artifact is face up', () => {
      const r = arrangeTerritory(
        [card('z', 'Hero', { isFaceDown: true }), card('y', 'GE', { isFaceDown: true })],
        zone(), W, H,
      );
      expect(r.orderedIds).toEqual(['z', 'y']);
      expect(r.positions.y).toEqual({ x: 892, y: 170 });
      expect(r.positions.z).toEqual({ x: 877, y: 170 });
    });

    it('leaves room down-right for an Artifact on a temple, inside the right edge', () => {
      const r = arrangeTerritory(
        [card('temple', 'Fortress', { attachedInFront: 1 }), card('other', 'Fortress')],
        zone(), W, H,
      );
      expect(r.positions.temple.x).toBeCloseTo(892 - 18);
      expect(r.positions.other.x).toBeCloseTo(892 - 18 - 6 - W);
      expect(r.positions.temple.y).toBeCloseTo(24);
      expect(r.positions.other.y).toBeCloseTo(24);
    });

    it('starts the pile row below an Artifact drawn in front', () => {
      const r = arrangeTerritory(
        [card('temple', 'Fortress', { attachedInFront: 1 }), card('art', 'Artifact')],
        zone(), W, H,
      );
      expect(r.positions.art.y).toBeCloseTo(24 + H * 1.18 + 6);
    });

    it('keeps an Artifact with Covenants on it clear of the face-down pile', () => {
      const r = arrangeTerritory([
        card('book', 'Artifact', { attachedInFront: 2 }),
        card('plain', 'Artifact'),
        card('d1', 'Artifact', { isFaceDown: true }),
        card('d2', 'Artifact', { isFaceDown: true }),
      ], zone(), W, H);
      expect(r.orderedIds).toEqual(['book', 'd1', 'd2', 'plain']);
      expect(r.positions.plain.x).toBeCloseTo(892);
      expect(r.positions.d1.x).toBeCloseTo(892 - 30);
      expect(r.positions.book.x + W + 2 * 18).toBeLessThanOrEqual(r.positions.d1.x - 6 + 0.001);
    });

    it('gives a face-down card with something attached its own spot beside the pile, inside the edge', () => {
      const r = arrangeTerritory([
        card('art', 'Artifact'),
        card('d1', 'Hero', { isFaceDown: true, attachedBehind: 1 }),
        card('d2', 'GE', { isFaceDown: true }),
      ], zone(), W, H);
      expect(r.positions.art.x).toBeCloseTo(892);
      expect(r.positions.d2.x).toBeCloseTo(877);
      expect(r.positions.d1.x + W).toBeLessThanOrEqual(877 - 6 + 1e-9);
    });

    it('decides two block rows or one by Territory height alone, not by what Fortresses hold', () => {
      // 170 tall with 109-tall cards: two rows for a plain Fortress, and still
      // two with an Artifact on it.
      const z = zone(1185, 170);
      const plain = arrangeTerritory([card('f', 'Fortress'), card('a', 'Artifact')], z, 78, 109);
      const holding = arrangeTerritory([card('f', 'Fortress', { attachedInFront: 1 }), card('a', 'Artifact')], z, 78, 109);
      expect(plain.positions.a.y).toBeGreaterThan(plain.positions.f.y);
      expect(holding.positions.a.y).toBeGreaterThan(holding.positions.f.y);
      expect(holding.positions.a.x).toBeCloseTo(plain.positions.a.x);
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
  });

  describe('play order', () => {
    it('keeps cards in the order they came, not by brigade or name', () => {
      const r = arrangeTerritory(
        [card('x1', 'Hero', { name: 'Moses' }), card('y1', 'Hero', { name: 'Aaron' }), card('x2', 'Hero', { name: 'Moses' })],
        zone(), W, H,
      );
      expect(r.orderedIds).toEqual(['x1', 'y1', 'x2']);
    });

    it('puts a new card at the end of its row without moving the others', () => {
      const before = arrangeTerritory([card('h1', 'Hero'), card('h2', 'Hero')], zone(), W, H);
      const after = arrangeTerritory([card('h1', 'Hero'), card('h2', 'Hero'), card('h0', 'Hero')], zone(), W, H);
      expect(after.positions.h1).toEqual(before.positions.h1);
      expect(after.positions.h2).toEqual(before.positions.h2);
      expect(after.positions.h0).toEqual({ x: 8 + 2 * 106, y: 24 });
    });

    it('is a fixed point: laying out a laid-out Territory changes nothing', () => {
      const cards = [
        card('h1', 'Hero'), token('t1', 'Follower'), card('e1', 'Evil Character'),
        card('a1', 'Artifact'), card('fd1', 'GE', { isFaceDown: true }), card('f1', 'Fortress'),
        token('t2', 'Follower'), card('a2', 'Covenant'), card('book', 'Artifact', { attachedInFront: 1 }),
        card('fd2', 'Hero', { isFaceDown: true }), card('f2', 'Site'), card('g1', 'GE'), card('dom1', 'Dominant'),
        token('t3', 'Follower', { attachedBehind: 1 }), token('t4', 'Follower'), card('h2', 'Hero', { attachedBehind: 1 }),
        card('dom2', 'Dominant'),
      ];
      for (const z of [zone(), zone(800, 150), zone(450, 300)]) {
        const { first, second } = twice(cards, z);
        expect(second).toEqual(first);
      }
    });
  });

  describe('token piles', () => {
    it('stacks tokens with the same name in one pile at the first one\'s place', () => {
      const r = arrangeTerritory(
        [card('h', 'Hero'), token('t1', 'Follower'), card('h2', 'Hero'), token('t2', 'Follower'), token('t3', 'Follower')],
        zone(), W, H,
      );
      expect(r.orderedIds).toEqual(['h', 't1', 't2', 't3', 'h2']);
      expect(r.positions.t1).toEqual({ x: 114, y: 24 });
      expect(r.positions.t2).toEqual({ x: 129, y: 24 });
      expect(r.positions.t3).toEqual({ x: 144, y: 24 });
      expect(r.positions.h2).toEqual({ x: 114 + W + 30 + 6, y: 24 });
    });

    it('keeps tokens with different names in different piles', () => {
      const r = arrangeTerritory(
        [token('a1', 'Angel'), token('b1', 'Follower'), token('a2', 'Angel')],
        zone(), W, H,
      );
      expect(r.positions.a1.x).toBe(8);
      expect(r.positions.a2.x).toBe(23);
      expect(r.positions.b1.x).toBe(8 + W + 15 + 6);
    });

    it('never piles real cards, even copies', () => {
      const r = arrangeTerritory([card('m1', 'Hero', { name: 'Moses' }), card('m2', 'Hero', { name: 'Moses' })], zone(), W, H);
      expect(r.positions.m2.x).toBe(114);
    });

    it('gives a token holding a weapon its own spot; its siblings still pile', () => {
      const r = arrangeTerritory(
        [token('t1', 'Follower', { attachedBehind: 1 }), token('t2', 'Follower'), token('t3', 'Follower')],
        zone(), W, H,
      );
      expect(r.positions.t1.x).toBeCloseTo(8 + 18);
      expect(r.positions.t2.x).toBeCloseTo(8 + 18 + W + 6);
      expect(r.positions.t3.x).toBeCloseTo(8 + 18 + W + 6 + 15);
    });
  });

  describe('phone (Territory about one card tall)', () => {
    it('puts the pile at the right end of the one row, Fortresses to its left, characters before them', () => {
      const heroes = Array.from({ length: 10 }, (_, i) => card(`h${i}`, 'Hero'));
      const r = arrangeTerritory(
        [...heroes, card('a', 'Artifact'), card('d', 'GE', { isFaceDown: true }), card('f', 'Fortress')],
        zone(800, 150), W, H,
      );
      expect(new Set(r.orderedIds.map(id => r.positions[id].y)).size).toBe(1);
      expect(r.orderedIds.slice(-3)).toEqual(['f', 'd', 'a']);
      expect(r.positions.a.x + W).toBeCloseTo(792);
      expect(r.positions.d.x).toBeCloseTo(792 - W - 15);
      expect(r.positions.f.x).toBeCloseTo(792 - W - 15 - 40 - W);
      const xs = r.orderedIds.map(id => r.positions[id].x);
      for (let i = 1; i < xs.length; i++) expect(xs[i]).toBeGreaterThan(xs[i - 1]);
      expect(r.positions.h9.x + W).toBeCloseTo(r.positions.f.x - 40);
    });

    it('puts Dominants left of the Fortresses in the one row', () => {
      const r = arrangeTerritory(
        [card('h', 'Hero'), card('dom', 'Dominant'), card('a', 'Artifact'), card('f', 'Fortress')],
        zone(800, 150), W, H,
      );
      expect(r.orderedIds).toEqual(['h', 'f', 'dom', 'a']);
      expect(r.positions.f.x).toBeCloseTo(792 - W - 40 - W);
      expect(r.positions.dom.x).toBeCloseTo(792 - W - 40 - W - 40 - W);
      expect(r.positions.dom.y).toBe(r.positions.a.y);
    });

    it('keeps the pile in the corner when the first Fortress arrives', () => {
      const before = arrangeTerritory([card('a', 'Artifact'), card('h', 'Hero')], zone(800, 150), W, H);
      const after = arrangeTerritory([card('a', 'Artifact'), card('h', 'Hero'), card('f', 'Fortress')], zone(800, 150), W, H);
      expect(after.positions.a).toEqual(before.positions.a);
    });
  });

  describe('rows on the left', () => {
    it('puts Heroes along the top and Evil Characters along the bottom', () => {
      const r = arrangeTerritory([card('e', 'Evil Character'), card('h', 'Hero')], zone(), W, H);
      expect(r.positions.h).toEqual({ x: 8, y: 24 });
      expect(r.positions.e).toEqual({ x: 8, y: 600 - 8 - H });
    });

    it('keeps Evil Characters along the bottom with no Heroes', () => {
      const r = arrangeTerritory([card('e', 'Evil Character')], zone(), W, H);
      expect(r.positions.e).toEqual({ x: 8, y: 600 - 8 - H });
    });

    it('leaves everything else at the top with no characters', () => {
      const r = arrangeTerritory([card('g', 'GE')], zone(), W, H);
      expect(r.positions.g).toEqual({ x: 8, y: 24 });
    });

    it('lets everything else share the Evil Character row when it fits', () => {
      const r = arrangeTerritory([card('h', 'Hero'), card('e', 'Evil Character'), card('g', 'GE')], zone(), W, H);
      expect(r.positions.g).toEqual({ x: 148, y: 600 - 8 - H });
    });

    it('moves every row from the first Evil Character row down to the bottom together', () => {
      const evils = Array.from({ length: 6 }, (_, i) => card(`e${i}`, 'Evil Character'));
      const r = arrangeTerritory([card('h', 'Hero'), ...evils], zone(450), W, H);
      // A 450-wide row holds 4 cards: the last 2 wrap to a row of their own.
      expect(r.positions.h.y).toBe(24);
      expect(r.positions.e0.y).toBe(600 - 8 - H - (H + 6));
      expect(r.positions.e5.y).toBe(600 - 8 - H);
    });

    it('lays one group edge to edge below the label strip', () => {
      const r = arrangeTerritory([card('a', 'Hero'), card('b', 'Hero'), card('c', 'Hero')], zone(), W, H);
      expect(r.orderedIds.map(id => r.positions[id].x)).toEqual([8, 114, 220]);
      expect(r.orderedIds.map(id => r.positions[id].y)).toEqual([24, 24, 24]);
    });

    it('keeps a group on the current row when the whole group fits, after a gap', () => {
      const cards = [
        card('h1', 'Hero'), card('h2', 'Hero'), card('h3', 'Hero'), card('h4', 'Hero'),
        card('s1', 'GE'), card('s2', 'GE'),
      ];
      const r = arrangeTerritory(cards, zone(1000), W, H);
      expect(r.positions.s1).toEqual({ x: 8 + 4 * 106 - 6 + 40, y: 24 });
      expect(r.positions.s2.y).toBe(24);
    });

    it('starts a group on a new row when the whole group does not fit', () => {
      const cards = [
        card('h1', 'Hero'), card('h2', 'Hero'), card('h3', 'Hero'), card('h4', 'Hero'),
        card('s1', 'GE'), card('s2', 'GE'),
      ];
      const r = arrangeTerritory(cards, zone(600), W, H);
      expect(r.positions.s1).toEqual({ x: 8, y: 24 + H + 6 });
      expect(r.positions.s2).toEqual({ x: 114, y: 24 + H + 6 });
    });

    it('continues the current row with a group that would wrap anyway', () => {
      const cards = [
        card('h1', 'Hero'), card('h2', 'Hero'),
        ...['a', 'b', 'c', 'd', 'e', 'f'].map(id => card(`g${id}`, 'GE')),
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
        [card('w', 'Hero', { attachedBehind: 1 }), card('b', 'Hero')],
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
        ...['a', 'b', 'c', 'd'].map(n => card(`h${n}`, 'Hero')),
        card('hw', 'Hero', { attachedBehind: 1 }),
        ...['a', 'b', 'c'].map(n => card(`g${n}`, 'GE')),
      ];
      const r = arrangeTerritory(cards, zone(450, 330), W, H);
      const wy = r.positions.hw.y;
      expect(wy - 0.18 * H).toBeGreaterThanOrEqual(24 - 1e-9); // weapon top below the label strip
      for (const id of r.orderedIds) expect(r.positions[id].y + H).toBeLessThanOrEqual(330 - 8 + 1e-9);
    });

    it('falls back to one overlapping row when stacked rows would hide the cards', () => {
      // Territory barely taller than a card (the phone layout online).
      const cards = Array.from({ length: 14 }, (_, i) => card(`c${i}`, 'Hero'));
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
      const cards = Array.from({ length: 12 }, (_, i) => card(`c${i}`, 'Hero', { attachedInFront: 1 }));
      const r = arrangeTerritory(cards, zone(450, 326), W, H);
      expect(new Set(r.orderedIds.map(id => r.positions[id].y)).size).toBe(1);
    });
  });

  it('offsets every position by the zone origin', () => {
    const r = arrangeTerritory([card('a', 'Hero')], { x: 50, y: 70, width: 1000, height: 600 }, W, H);
    expect(r.positions.a).toEqual({ x: 58, y: 94 });
  });
});
