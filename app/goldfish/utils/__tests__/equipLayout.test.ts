import { describe, it, expect } from 'vitest';
import type { GameCard } from '../../types';
import {
  EQUIP_OFFSET_RATIO,
  GAME_CARD_LINK,
  attachedChain,
  computeEquipOffset,
  fanPaintOrder,
  getAttachedWeapons,
  groupAttached,
  hitTestWarrior,
  placeFan,
  restackFans,
} from '../equipLayout';

function card(partial: Partial<GameCard> & { instanceId: string }): GameCard {
  return {
    cardName: 'C', cardSet: 'T', cardImgFile: 'C',
    type: '', brigade: '', strength: '', toughness: '', specialAbility: '',
    identifier: '', reference: '', alignment: '',
    isMeek: false, counters: [], isFlipped: false, isToken: false,
    zone: 'territory', ownerId: 'player1', notes: '',
    ...partial,
  };
}

describe('computeEquipOffset', () => {
  it('returns OFFSET_RATIO * dimension for both axes', () => {
    const { dx, dy } = computeEquipOffset(100, 140);
    expect(dx).toBeCloseTo(-100 * EQUIP_OFFSET_RATIO);
    expect(dy).toBeCloseTo(-140 * EQUIP_OFFSET_RATIO);
  });

  it('scales offset by (weaponIndex + 1) so multiple weapons fan out', () => {
    const o0 = computeEquipOffset(100, 140, 0);
    const o1 = computeEquipOffset(100, 140, 1);
    const o2 = computeEquipOffset(100, 140, 2);
    expect(o0.dx).toBeCloseTo(-100 * EQUIP_OFFSET_RATIO);
    expect(o1.dx).toBeCloseTo(-100 * EQUIP_OFFSET_RATIO * 2);
    expect(o2.dx).toBeCloseTo(-100 * EQUIP_OFFSET_RATIO * 3);
    expect(o0.dy).toBeCloseTo(-140 * EQUIP_OFFSET_RATIO);
    expect(o1.dy).toBeCloseTo(-140 * EQUIP_OFFSET_RATIO * 2);
    expect(o2.dy).toBeCloseTo(-140 * EQUIP_OFFSET_RATIO * 3);
  });
});

describe('groupAttached', () => {
  const ids = (cards: GameCard[] | undefined) => cards?.map(c => c.instanceId);

  it('stacks an Artifact and what is on it in front of the bottom card', () => {
    const temple = card({ instanceId: 'temple', type: 'Fortress' });
    const book = card({ instanceId: 'book', type: 'Artifact', equippedTo: 'temple' });
    const cov1 = card({ instanceId: 'cov1', type: 'Covenant', equippedTo: 'book' });
    const cov2 = card({ instanceId: 'cov2', type: 'Covenant', equippedTo: 'book' });
    const free = card({ instanceId: 'free' });
    const { hosts, attached } = groupAttached([cov1, book, free, temple, cov2], GAME_CARD_LINK);
    expect(ids(hosts)).toEqual(['free', 'temple']);
    expect(ids(attached.get('temple')?.inFront)).toEqual(['book', 'cov1', 'cov2']);
    expect(ids(attached.get('temple')?.behind)).toEqual([]);
    expect(ids(fanPaintOrder(attached.get('temple')!))).toEqual(['temple', 'book', 'cov1', 'cov2']);
    expect(attached.has('free')).toBe(false);
  });

  it('keeps a sword behind David and puts his Harp in front', () => {
    const david = card({ instanceId: 'david', type: 'Hero' });
    const sword = card({ instanceId: 'sword', type: 'GE', equippedTo: 'david' });
    const harp = card({ instanceId: 'harp', type: 'Artifact', equippedTo: 'david' });
    const fan = groupAttached([harp, david, sword], GAME_CARD_LINK).attached.get('david')!;
    expect(ids(fanPaintOrder(fan))).toEqual(['sword', 'david', 'harp']);
  });

  it('keeps I Am Refuge behind a character and in front of a Book', () => {
    const refuge = (host: string) => card({ instanceId: 'r', cardName: 'I Am Refuge', type: 'Covenant', equippedTo: host });
    const hero = card({ instanceId: 'h', type: 'Hero' });
    const book = card({ instanceId: 'b', type: 'Artifact' });
    expect(ids(groupAttached([hero, refuge('h')], GAME_CARD_LINK).attached.get('h')?.behind)).toEqual(['r']);
    expect(ids(groupAttached([book, refuge('b')], GAME_CARD_LINK).attached.get('b')?.inFront)).toEqual(['r']);
  });

  it('shows a card on its own when its host is not in the zone', () => {
    const lost = card({ instanceId: 'lost', equippedTo: 'gone' });
    expect(ids(groupAttached([lost], GAME_CARD_LINK).hosts)).toEqual(['lost']);
  });

  it('attachedChain reads from any card, not only the bottom one', () => {
    const book = card({ instanceId: 'book', equippedTo: 'temple' });
    const cov = card({ instanceId: 'cov', equippedTo: 'book' });
    expect(ids(attachedChain('book', [book, cov], GAME_CARD_LINK))).toEqual(['cov']);
  });
});

describe('placeFan', () => {
  const [a, b] = [card({ instanceId: 'a' }), card({ instanceId: 'b' })];
  const spots = (fan: { behind?: GameCard[]; inFront?: GameCard[] }, right = 1000, bottom = 1000) =>
    placeFan({ behind: [], inFront: [], ...fan }, 100, 200, { right, bottom })
      .map((p) => [p.dx, p.dy, p.seamDx, p.seamDy].map(Math.round));

  it('fans weapons up and to the left, each seam at the card in front of it', () => {
    expect(spots({ behind: [a, b] })).toEqual([[-18, -36, 0, 0], [-36, -72, -18, -36]]);
  });

  it('keeps a weapon below the top edge, still peeking out to the left', () => {
    const at = (top: number) => placeFan({ behind: [a], inFront: [] }, 100, 200, { right: 1000, bottom: 1000, top })[0];
    expect(at(50)).toMatchObject({ dx: -18, dy: -36 });
    expect(at(10)).toMatchObject({ dx: -18, dy: -10 });
    expect(at(0).dy).toBeCloseTo(0);
  });

  it('fans Artifacts down and to the right, each seam at its own corner', () => {
    expect(spots({ inFront: [a, b] })).toEqual([[18, 36, 18, 36], [36, 72, 36, 72]]);
  });

  it('stops at the right edge, still showing the top of the host', () => {
    expect(spots({ inFront: [a, b] }, 8)).toEqual([[8, 36, 8, 36], [8, 72, 8, 72]]);
  });

  it('stops at the bottom edge, still showing the left of the host', () => {
    expect(spots({ inFront: [a, b] }, 1000, 10)).toEqual([[18, 10, 18, 10], [36, 10, 36, 10]]);
  });

  it('never covers the host completely, even in the corner', () => {
    expect(spots({ inFront: [a] }, 0, 0)).toEqual([[18, 0, 18, 0]]);
    expect(spots({ inFront: [a] }, -20, -20)).toEqual([[18, 0, 18, 0]]);
  });
});

describe('getAttachedWeapons', () => {
  it('returns weapons pointing at the given warrior, in order of appearance', () => {
    const warrior = card({ instanceId: 'h1' });
    const w1 = card({ instanceId: 'w1', equippedTo: 'h1' });
    const w2 = card({ instanceId: 'w2', equippedTo: 'h1' });
    const other = card({ instanceId: 'w3', equippedTo: 'h2' });
    const weapons = getAttachedWeapons(warrior, [warrior, w1, other, w2]);
    expect(weapons.map(w => w.instanceId)).toEqual(['w1', 'w2']);
  });

  it('returns an empty array when nothing is attached', () => {
    const warrior = card({ instanceId: 'h1' });
    expect(getAttachedWeapons(warrior, [warrior])).toEqual([]);
  });
});

describe('hitTestWarrior', () => {
  const candidates = [
    card({ instanceId: 'h1', posX: 100, posY: 100 }),
    card({ instanceId: 'h2', posX: 400, posY: 400 }),
  ];

  it('returns the warrior whose rect contains (dropX, dropY)', () => {
    const result = hitTestWarrior(150, 150, 100, 140, candidates, 'skipme');
    expect(result?.instanceId).toBe('h1');
  });

  it('returns null when the point hits no warrior', () => {
    expect(hitTestWarrior(0, 0, 100, 140, candidates, 'skipme')).toBeNull();
  });

  it('excludes the skipInstanceId (the card being dragged)', () => {
    const self = card({ instanceId: 'self', posX: 100, posY: 100 });
    const result = hitTestWarrior(150, 150, 100, 140, [self, ...candidates], 'self');
    expect(result?.instanceId).toBe('h1');
  });

  it('ignores candidates without posX/posY (not yet placed)', () => {
    const ghost = card({ instanceId: 'h3' });
    expect(hitTestWarrior(150, 150, 100, 140, [ghost], 'skipme')).toBeNull();
  });

  it('inclusive boundaries: a point at the exact top-left corner is a hit', () => {
    const c = card({ instanceId: 'h1', posX: 100, posY: 100 });
    expect(hitTestWarrior(100, 100, 100, 140, [c], 'skip')?.instanceId).toBe('h1');
  });

  it('one pixel outside the rect is a miss', () => {
    const c = card({ instanceId: 'h1', posX: 100, posY: 100 });
    expect(hitTestWarrior(99, 100, 100, 140, [c], 'skip')).toBeNull();
    expect(hitTestWarrior(100, 99, 100, 140, [c], 'skip')).toBeNull();
    expect(hitTestWarrior(201, 100, 100, 140, [c], 'skip')).toBeNull();
    expect(hitTestWarrior(100, 241, 100, 140, [c], 'skip')).toBeNull();
  });

  it('attaches when dropped card overlaps warrior by 25%+ even if center is outside', () => {
    // Warrior at (100, 100); drop centered at (200, 170) — center is 1px past
    // warrior's right edge, but rects overlap by 50% of a card area.
    const c = card({ instanceId: 'h1', posX: 100, posY: 100 });
    expect(hitTestWarrior(200, 170, 100, 140, [c], 'skip')?.instanceId).toBe('h1');
  });
});

describe('restackFans', () => {
  /** Paints `order` bottom to top, restacks, and returns the new order. */
  function tuck(order: string[], cards: GameCard[], elsewhere: string[] = []): string[] {
    const layers: Record<string, string[]> = { zone: [...order], drag: [...elsewhere] };
    const node = (id: string, parent: string) => ({
      getParent: () => parent,
      zIndex: (index?: number) => {
        const layer = layers[parent];
        if (index !== undefined) {
          layer.splice(layer.indexOf(id), 1);
          layer.splice(index, 0, id);
        }
        return layer.indexOf(id);
      },
    });
    const nodes = new Map([
      ...order.map((id) => [id, node(id, 'zone')] as const),
      ...elsewhere.map((id) => [id, node(id, 'drag')] as const),
    ]);
    restackFans(groupAttached(cards, GAME_CARD_LINK).attached, GAME_CARD_LINK, nodes);
    return layers.zone;
  }
  const david = card({ instanceId: 'david', type: 'Hero' });
  const sword = card({ instanceId: 'sword', type: 'GE', equippedTo: 'david' });
  const harp = card({ instanceId: 'harp', type: 'Artifact', equippedTo: 'david' });

  it('moves a weapon painted over its host to just behind it', () => {
    expect(tuck(['other', 'david', 'harp', 'sword'], [david, sword, harp])).toEqual(['other', 'sword', 'david', 'harp']);
  });

  it('moves an Artifact painted under its host to just in front of it', () => {
    expect(tuck(['harp', 'other', 'sword', 'david'], [david, sword, harp])).toEqual(['other', 'sword', 'david', 'harp']);
  });

  it('sorts a whole fan that is upside down', () => {
    const temple = card({ instanceId: 'temple', type: 'Fortress' });
    const book = card({ instanceId: 'book', type: 'Artifact', equippedTo: 'temple' });
    const noah = card({ instanceId: 'noah', type: 'Covenant', equippedTo: 'book' });
    expect(tuck(['noah', 'book', 'temple'], [temple, book, noah])).toEqual(['temple', 'book', 'noah']);
  });

  it('leaves the order alone when it is already right, and skips a card being dragged', () => {
    expect(tuck(['sword', 'david', 'harp'], [david, sword, harp])).toEqual(['sword', 'david', 'harp']);
    expect(tuck(['sword', 'david'], [david, sword, harp], ['harp'])).toEqual(['sword', 'david']);
  });
});
