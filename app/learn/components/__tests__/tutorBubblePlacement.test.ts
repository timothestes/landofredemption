import { describe, expect, it } from 'vitest';
import { dragLane, dragWays, isCompactViewport, placeTutorBubble, timGlide, type Rect } from '../tutorBubblePlacement';

// A 1280 x 800 desktop table under a 48 px turn bar.
const bounds: Rect = { left: 0, top: 48, width: 1280, height: 752 };
const bubble = { width: 500, height: 150 };
const TIM = 132;
const hand: Rect = { left: 256, top: 676, width: 768, height: 112 };

const boxOf = (p: { left: number; top: number }, size = bubble): Rect => ({ left: p.left, top: p.top, ...size });
const apart = (a: Rect, b: Rect) =>
  a.left >= b.left + b.width || a.left + a.width <= b.left || a.top >= b.top + b.height || a.top + a.height <= b.top;
/** The gap between Tim's end of the box and a rect, straight across and straight down. */
const timGap = (p: { left: number; top: number; side: 'left' | 'right' | null }, rect: Rect) => {
  const tim: Rect = { left: p.side === 'right' ? p.left + bubble.width - TIM : p.left, top: p.top, width: TIM, height: bubble.height };
  return {
    dx: Math.max(0, rect.left - (tim.left + tim.width), tim.left - (rect.left + rect.width)),
    dy: Math.max(0, rect.top - (tim.top + tim.height), tim.top - (rect.top + rect.height)),
  };
};

describe('placeTutorBubble', () => {
  it('sits in the upper left, under the turn bar, when nothing is in the way', () => {
    const p = placeTutorBubble({ bounds, bubble, target: null, avoid: [hand] });
    expect(p).toEqual({ spot: 'home', left: 12, top: 60, side: null, cramped: false, under: 0 });
  });

  it('moves off the cards in the upper left before his first line (the opponent\'s Lost Souls)', () => {
    const souls: Rect[] = [
      { left: 30, top: 150, width: 70, height: 98 },
      { left: 110, top: 150, width: 70, height: 98 },
    ];
    const p = placeTutorBubble({ bounds, bubble, target: null, avoid: [hand, ...souls] });
    expect(p.cramped).toBe(false);
    for (const soul of souls) expect(apart(boxOf(p), soul)).toBe(true);
    // Still near home: no further than it has to go.
    expect(Math.hypot(p.left - 12, p.top - 60)).toBeLessThan(220);
  });

  it('sits right beside a target on the right of the table, with Tim at the end nearest it', () => {
    // The Land of Redemption, in the column of piles at the right.
    const target: Rect = { left: 1150, top: 500, width: 100, height: 120 };
    const p = placeTutorBubble({ bounds, bubble, target, avoid: [hand], timWidth: TIM });
    expect(p.spot).toBe('beside-target');
    expect(p.side).toBe('right');
    expect(apart(boxOf(p), target)).toBe(true);
    expect(apart(boxOf(p), hand)).toBe(true);
    const gap = timGap(p, target);
    expect(gap.dx).toBeLessThanOrEqual(8);
    expect(gap.dy).toBe(0);
  });

  it('sits right beside a target on the left of the table, with Tim at the left end', () => {
    // The learner's Land of Bondage, low on the left.
    const target: Rect = { left: 20, top: 520, width: 160, height: 100 };
    const p = placeTutorBubble({ bounds, bubble, target, avoid: [hand], timWidth: TIM });
    expect(p.side).toBe('left');
    expect(apart(boxOf(p), target)).toBe(true);
    const gap = timGap(p, target);
    expect(gap.dx).toBeLessThanOrEqual(8);
    expect(gap.dy).toBe(0);
  });

  it('keeps the gap around its target and the things it must not cover', () => {
    const target: Rect = { left: 600, top: 300, width: 70, height: 98 };
    const card: Rect = { left: 700, top: 300, width: 70, height: 98 };
    const p = placeTutorBubble({ bounds, bubble, target, avoid: [hand, card], timWidth: TIM });
    const grown = (r: Rect): Rect => ({ left: r.left - 8, top: r.top - 8, width: r.width + 16, height: r.height + 16 });
    expect(apart(boxOf(p), grown(target))).toBe(true);
    expect(apart(boxOf(p), grown(card))).toBe(true);
    expect(p.cramped).toBe(false);
  });

  it('goes above a card in the hand rather than over the hand', () => {
    const target: Rect = { left: 300, top: 680, width: 70, height: 98 };
    const p = placeTutorBubble({ bounds, bubble, target, avoid: [hand], timWidth: TIM });
    expect(apart(boxOf(p), hand)).toBe(true);
    expect(p.top + bubble.height).toBeLessThanOrEqual(hand.top - 8);
    // His end of the box is over the card, not off to one side.
    expect(timGap(p, target).dx).toBe(0);
  });

  it('stays where it is for a line that points at nothing', () => {
    const previous = { left: 640, top: 340 };
    const p = placeTutorBubble({ bounds, bubble, target: null, avoid: [hand], previous });
    expect(p).toMatchObject({ spot: 'stay', left: 640, top: 340, side: null, cramped: false });
  });

  it('steps aside, and no further than it must, when a card lands under it', () => {
    const previous = { left: 640, top: 340 };
    const card: Rect = { left: 700, top: 380, width: 70, height: 98 };
    const p = placeTutorBubble({ bounds, bubble, target: null, avoid: [hand, card], previous });
    expect(p.spot).toBe('home');
    expect(apart(boxOf(p), card)).toBe(true);
    expect(Math.hypot(p.left - 640, p.top - 340)).toBeLessThan(260);
  });

  it('does not hop to a spot that is only a little better', () => {
    const target: Rect = { left: 1150, top: 500, width: 100, height: 120 };
    const first = placeTutorBubble({ bounds, bubble, target, avoid: [hand], timWidth: TIM });
    // The target shifts a few pixels (a card settling): he stays put.
    const nudged: Rect = { ...target, top: target.top + 6 };
    const second = placeTutorBubble({ bounds, bubble, target: nudged, avoid: [hand], timWidth: TIM, previous: first });
    expect(second).toMatchObject({ spot: 'stay', left: first.left, top: first.top });
  });

  it('follows a new target across the table', () => {
    const previous = { left: 12, top: 60 };
    const target: Rect = { left: 1150, top: 500, width: 100, height: 120 };
    const p = placeTutorBubble({ bounds, bubble, target, avoid: [hand], timWidth: TIM, previous });
    expect(p.spot).toBe('beside-target');
    expect(p.left).toBeGreaterThan(500);
  });

  it('covers an avoided box before it covers its target when nothing is clear', () => {
    const everywhere: Rect = { left: 0, top: 48, width: 1280, height: 620 };
    const wideHand: Rect = { left: 0, top: 676, width: 1280, height: 112 };
    const p = placeTutorBubble({ bounds, bubble, target: everywhere, avoid: [wideHand], timWidth: TIM });
    expect(p.cramped).toBe(true);
    // As low as it can go: over the hand, and as little of the target as possible.
    expect(p.top).toBe(48 + 752 - 12 - bubble.height);
  });

  it('keeps a bubble that is too big for the table pinned to the top left', () => {
    const p = placeTutorBubble({
      bounds: { left: 0, top: 48, width: 300, height: 100 },
      bubble,
      target: null,
      avoid: [],
    });
    expect(p).toMatchObject({ left: 12, top: 60 });
  });

  it('works inside bounds that do not start at the page corner', () => {
    const inset: Rect = { left: 100, top: 48, width: 900, height: 700 };
    const p = placeTutorBubble({ bounds: inset, bubble, target: null, avoid: [] });
    expect(p).toMatchObject({ spot: 'home', left: 112, top: 60 });
    const target: Rect = { left: 880, top: 400, width: 70, height: 98 };
    const q = placeTutorBubble({ bounds: inset, bubble, target, avoid: [], timWidth: TIM });
    expect(q.left + bubble.width).toBeLessThanOrEqual(100 + 900 - 12);
    expect(apart(boxOf(q), target)).toBe(true);
  });

  it('on a phone, keeps the head at the left end whichever side the target is on', () => {
    const phone: Rect = { left: 0, top: 48, width: 844, height: 342 };
    const small = { width: 400, height: 60 };
    const phoneHand: Rect = { left: 169, top: 316, width: 506, height: 66 };
    const target: Rect = { left: 760, top: 200, width: 50, height: 70 };
    const p = placeTutorBubble({ bounds: phone, bubble: small, target, avoid: [phoneHand], timWidth: 68, timSide: 'left' });
    expect(p.side).toBe('left');
    expect(apart(boxOf(p, small), target)).toBe(true);
    expect(apart(boxOf(p, small), phoneHand)).toBe(true);
  });

  it('on a phone with a battle open, finds a strip clear of the battle zone, the hand and its target', () => {
    const phone: Rect = { left: 0, top: 48, width: 844, height: 342 };
    const small = { width: 400, height: 58 };
    const phoneHand: Rect = { left: 169, top: 316, width: 506, height: 66 };
    const battle: Rect = { left: 169, top: 156, width: 506, height: 78 };
    const target: Rect = { left: 387, top: 48, width: 70, height: 98 };
    const p = placeTutorBubble({ bounds: phone, bubble: small, target, avoid: [phoneHand, battle], timWidth: 68, timSide: 'left' });
    expect(p.cramped).toBe(false);
    for (const rect of [target, phoneHand, battle]) expect(apart(boxOf(p, small), rect)).toBe(true);
  });
});

describe('placeTutorBubble holding his place for a line', () => {
  // He sits beside Samson in the learner's territory, as close as he is allowed.
  const samson: Rect = { left: 33, top: 447, width: 62, height: 86 };
  const grownBy = (rect: Rect, by: number): Rect => ({ left: rect.left - by, top: rect.top - by, width: rect.width + by * 2, height: rect.height + by * 2 });
  const input = { bounds, bubble, avoid: [hand, samson], timWidth: TIM };
  const first = placeTutorBubble({ ...input, target: samson });

  it('starts right beside the card, with nothing under him', () => {
    expect(first).toMatchObject({ spot: 'beside-target', cramped: false, under: 0 });
    expect(timGap(first, samson).dx).toBe(8);
  });

  it('without the hold, a card that grows a pixel under the mouse moves him', () => {
    const hovered = grownBy(samson, 1);
    const p = placeTutorBubble({ ...input, avoid: [hand, hovered], target: hovered, previous: first });
    expect(p.spot).toBe('beside-target');
    expect([p.left, p.top]).not.toEqual([first.left, first.top]);
  });

  it('holding, the same card does not: nor one that grows or slides a few pixels', () => {
    for (const hovered of [grownBy(samson, 1), grownBy(samson, 3), { ...samson, left: samson.left + 10 }]) {
      const p = placeTutorBubble({ ...input, avoid: [hand, hovered], target: hovered, previous: first, held: first.under });
      expect(p).toMatchObject({ spot: 'stay', left: first.left, top: first.top, under: 0 });
    }
  });

  it('holding, he stays when the thing he points at moves away from him', () => {
    const away: Rect = { ...samson, top: samson.top + 200 };
    const p = placeTutorBubble({ ...input, avoid: [hand, away], target: away, previous: first, held: first.under });
    expect(p).toMatchObject({ spot: 'stay', left: first.left, top: first.top });
  });

  it('holding, he still gives way to a card that really comes under him', () => {
    const landed: Rect = { left: first.left + 200, top: first.top + 30, width: 62, height: 86 };
    const p = placeTutorBubble({ ...input, avoid: [hand, samson, landed], target: samson, previous: first, held: first.under });
    expect([p.left, p.top]).not.toEqual([first.left, first.top]);
    expect(apart(boxOf(p), landed)).toBe(true);
    expect(p.under).toBe(0);
  });

  it('holding a place that was cramped from the start, a growing card under him does not move him either', () => {
    const everywhere: Rect = { left: 0, top: 48, width: 1280, height: 620 };
    const wideHand: Rect = { left: 0, top: 676, width: 1280, height: 112 };
    const cramped = placeTutorBubble({ bounds, bubble, target: everywhere, avoid: [wideHand], timWidth: TIM });
    expect(cramped.under).toBeGreaterThan(0);
    const p = placeTutorBubble({
      bounds, bubble, target: grownBy(everywhere, 1), avoid: [grownBy(wideHand, 1)], timWidth: TIM, previous: cramped, held: cramped.under,
    });
    expect(p).toMatchObject({ spot: 'stay', left: cramped.left, top: cramped.top, under: cramped.under });
  });
});

describe('dragLane', () => {
  const card: Rect = { left: 300, top: 680, width: 70, height: 98 };
  const place: Rect = { left: 470, top: 330, width: 470, height: 110 };
  const touches = (a: Rect, b: Rect) => !apart(a, b) || a.left === b.left + b.width || b.left === a.left + a.width || a.top === b.top + b.height || b.top === a.top + a.height;

  it('starts at the card, ends at the place it may be dropped, and leaves no gap between', () => {
    const lane = dragLane(card, place);
    expect(lane[0]).toEqual(card);
    expect(lane[lane.length - 1]).toEqual(place);
    for (let i = 1; i < lane.length; i++) expect(touches(lane[i - 1], lane[i])).toBe(true);
  });

  it('keeps to the straight lines between the two: nothing beside the card at the far end, or beside the place at the near end', () => {
    const lane = dragLane(card, place);
    const beside = (probe: Rect) => lane.every((rect) => apart(rect, probe));
    // Level with the card, under the right-hand end of the place.
    expect(beside({ left: 800, top: 700, width: 60, height: 60 })).toBe(true);
    // Left of the card, all the way up.
    expect(beside({ left: 100, top: 340, width: 150, height: 430 })).toBe(true);
    // Half way up, between them: in the way.
    expect(beside({ left: 450, top: 520, width: 60, height: 60 })).toBe(false);
  });

  it('has no more boxes than it needs, however far the card goes', () => {
    expect(dragLane(card, { ...card, left: 310 }).length).toBe(2);
    const soul: Rect = { left: 12, top: 114, width: 54, height: 72 };
    const far: Rect = { left: 4000, top: 3000, width: 200, height: 100 };
    expect(dragLane(soul, far).length).toBeLessThanOrEqual(25);
  });

  it('is nothing when the card or the place cannot be measured', () => {
    expect(dragLane(null, place)).toEqual([]);
    expect(dragLane(card, null)).toEqual([]);
  });
});

describe('dragWays', () => {
  const card: Rect = { left: 300, top: 680, width: 70, height: 98 };
  const place: Rect = { left: 470, top: 330, width: 470, height: 110 };

  it('gives a lane from the card to each of a few spots across the place, the nearest first', () => {
    const ways = dragWays(card, place);
    expect(ways.length).toBeGreaterThan(2);
    for (const way of ways) expect(way[0]).toEqual(card);
    const ends = ways.map((way) => way[way.length - 1]);
    // Each ends on a spot the size of the card, inside the place.
    for (const end of ends) {
      expect(end.width).toBe(card.width);
      expect(end.left).toBeGreaterThanOrEqual(place.left);
      expect(end.left + end.width).toBeLessThanOrEqual(place.left + place.width);
      expect(end.top).toBeGreaterThanOrEqual(place.top);
      expect(end.top + end.height).toBeLessThanOrEqual(place.top + place.height);
    }
    // The card is left of the place: the nearest spot is the place's left end, the last its right end.
    expect(ends[0].left).toBe(place.left);
    expect(Math.max(...ends.map((end) => end.left + end.width))).toBe(place.left + place.width);
  });

  it('goes straight up from a card that is under the place', () => {
    const under: Rect = { ...card, left: 600 };
    expect(dragWays(under, place)[0].every((rect) => rect.left === 600)).toBe(true);
  });

  it('is one way into a place no wider than the card (a pile)', () => {
    expect(dragWays(card, { left: 950, top: 600, width: 70, height: 98 }).length).toBe(1);
  });

  it('is nothing when the card or the place cannot be measured', () => {
    expect(dragWays(null, place)).toEqual([]);
    expect(dragWays(card, null)).toEqual([]);
  });
});

describe('placeTutorBubble while the learner may move a card', () => {
  // The same desktop table, with a battle zone across the middle of the
  // playing field and the column of piles to its right. A card goes into the
  // learner's half of the battle zone, the right half.
  const battle: Rect = { left: 0, top: 330, width: 940, height: 110 };
  const myHalf: Rect = { left: 470, top: 330, width: 470, height: 110 };
  const samsonInHand: Rect = { left: 300, top: 680, width: 70, height: 98 };
  const samsonInTerritory: Rect = { left: 300, top: 460, width: 70, height: 98 };
  const clearOf = (p: { left: number; top: number }, rects: Rect[], size = bubble) => rects.every((rect) => apart(boxOf(p, size), rect));
  /** Every card has a straight way to each place it may go that does not pass through him. */
  const leavesAWay = (p: { left: number; top: number }, ways: Rect[][][], size = bubble) =>
    ways.every((group) => group.some((way) => clearOf(p, way, size)));

  it('sits between the hand and the battle zone, on the card\'s way, when it knows of no move', () => {
    const p = placeTutorBubble({ bounds, bubble, target: samsonInHand, avoid: [hand, battle], timWidth: TIM });
    expect(p.top).toBeGreaterThan(battle.top + battle.height);
    expect(leavesAWay(p, [dragWays(samsonInHand, myHalf)])).toBe(false);
  });

  it('stays near a card in the hand that goes into battle, to one side of a way in', () => {
    const ways = [dragWays(samsonInHand, myHalf)];
    const p = placeTutorBubble({ bounds, bubble, target: samsonInHand, avoid: [hand, battle], ways, timWidth: TIM });
    expect(p.cramped).toBe(false);
    expect(p.spot).toBe('beside-target');
    // In the learner's own territory: under the battle zone, over the hand.
    expect(p.top).toBeGreaterThanOrEqual(battle.top + battle.height + 8);
    expect(clearOf(p, [battle, hand, samsonInHand])).toBe(true);
    expect(leavesAWay(p, ways)).toBe(true);
  });

  it('leaves a way for a card that goes from the territory into battle', () => {
    const ways = [dragWays(samsonInTerritory, myHalf)];
    const p = placeTutorBubble({ bounds, bubble, target: samsonInTerritory, avoid: [hand, battle], ways, timWidth: TIM });
    expect(p.cramped).toBe(false);
    expect(clearOf(p, [battle, hand])).toBe(true);
    expect(leavesAWay(p, ways)).toBe(true);
  });

  it('gets out of the way when the move opens under him', () => {
    const before = placeTutorBubble({ bounds, bubble, target: samsonInHand, avoid: [hand, battle], timWidth: TIM });
    const ways = [dragWays(samsonInHand, myHalf)];
    const p = placeTutorBubble({
      bounds, bubble, target: samsonInHand, avoid: [hand, battle], ways, timWidth: TIM, previous: before,
    });
    expect(p.spot).toBe('beside-target');
    expect(leavesAWay(p, ways)).toBe(true);
  });

  it('leaves a way to every place the card may go', () => {
    const inBattle: Rect = { left: 520, top: 340, width: 70, height: 98 };
    const discard: Rect = { left: 950, top: 600, width: 96, height: 100 };
    const territory: Rect = { left: 0, top: 448, width: 940, height: 220 };
    const ways = [dragWays(inBattle, discard), dragWays(inBattle, territory)];
    const p = placeTutorBubble({ bounds, bubble, target: inBattle, avoid: [hand, battle, discard], ways, timWidth: TIM });
    expect(p.cramped).toBe(false);
    expect(clearOf(p, [battle, discard, hand])).toBe(true);
    expect(leavesAWay(p, ways)).toBe(true);
  });

  it('on a full table, stays in the learner\'s territory for a card in the middle of the hand', () => {
    // Lesson 1's "play Strength" at 1440 x 900, as measured. No spot in the
    // territory is clear of every way from the card into battle: the box is
    // 500 wide, the territory 935, and the card is in the middle. He used to
    // go to the top of the table for this. Now one clear way is enough.
    const table: Rect = { left: 0, top: 48, width: 1152, height: 852 };
    const midBattle: Rect = { left: 5, top: 363, width: 935, height: 142 };
    const midHalf: Rect = { left: 472, top: 363, width: 468, height: 142 };
    const myHand: Rect = { left: 0, top: 773, width: 1152, height: 127 };
    const theirHand: Rect = { left: 0, top: 48, width: 1152, height: 60 };
    const cards: Rect[] = [
      { left: 11, top: 114, width: 109, height: 73 }, // their Lost Souls
      { left: 411, top: 225, width: 137, height: 86 }, // their Heroes
      { left: 948, top: 111, width: 201, height: 316 }, // their piles
      { left: 948, top: 439, width: 201, height: 316 }, // my piles
      { left: 33, top: 587, width: 62, height: 86 }, // my blocker, back in my territory
      { left: 11, top: 694, width: 166, height: 73 }, // my Lost Souls
    ];
    const strength: Rect = { left: 511, top: 772, width: 65, height: 89 };
    const ways = [dragWays(strength, midHalf)];
    const avoid = [myHand, midBattle, theirHand, ...cards];
    const p = placeTutorBubble({ bounds: table, bubble, target: strength, avoid, ways, timWidth: TIM });
    expect(p.cramped).toBe(false);
    expect(p.top).toBeGreaterThanOrEqual(midBattle.top + midBattle.height + 8);
    expect(clearOf(p, avoid)).toBe(true);
    expect(leavesAWay(p, ways)).toBe(true);
  });

  it('sits by the hand, in the way, before he goes to the far end of the table', () => {
    // The same table with the blocker one place along its row (x 118, where
    // it stands now). Nowhere in the territory leaves a way from Strength any
    // more. He used to go to the top of the table, over the opponent's hand;
    // the site owner (2026-11-28) would sooner have him "closer to the hand".
    // He covers no card for it, and he fades while a card is dragged.
    const table: Rect = { left: 0, top: 48, width: 1152, height: 852 };
    const midBattle: Rect = { left: 5, top: 363, width: 935, height: 142 };
    const midHalf: Rect = { left: 472, top: 363, width: 468, height: 142 };
    const myHand: Rect = { left: 0, top: 773, width: 1152, height: 127 };
    const theirHand: Rect = { left: 0, top: 48, width: 1152, height: 60 };
    const cards: Rect[] = [
      { left: 11, top: 114, width: 109, height: 73 }, // their Lost Souls
      { left: 411, top: 225, width: 137, height: 86 }, // their Heroes
      { left: 948, top: 111, width: 201, height: 316 }, // their piles
      { left: 948, top: 439, width: 201, height: 316 }, // my piles
      { left: 117, top: 587, width: 62, height: 86 }, // my blocker, back in my territory
      { left: 11, top: 694, width: 166, height: 73 }, // my Lost Souls
    ];
    const strength: Rect = { left: 511, top: 772, width: 65, height: 89 };
    const ways = [dragWays(strength, midHalf)];
    const avoid = [myHand, midBattle, theirHand, ...cards];
    const p = placeTutorBubble({ bounds: table, bubble, target: strength, avoid, ways, timWidth: TIM });
    expect(p.top).toBeGreaterThanOrEqual(midBattle.top + midBattle.height + 8);
    expect(clearOf(p, avoid)).toBe(true);
    expect(p.cramped).toBe(true);
  });

  it('with no way past him anywhere, stands in the way before he covers a card', () => {
    // A table hardly wider than the box, with the opponent's cards filling
    // it above the battle zone.
    const narrow: Rect = { left: 0, top: 48, width: 540, height: 752 };
    const theirCards: Rect = { left: 0, top: 48, width: 540, height: 274 };
    const narrowBattle: Rect = { left: 0, top: 330, width: 540, height: 110 };
    const narrowHand: Rect = { left: 0, top: 676, width: 540, height: 112 };
    const card: Rect = { left: 235, top: 680, width: 70, height: 98 };
    const ways = [dragWays(card, { ...narrowBattle, left: 270, width: 270 })];
    const p = placeTutorBubble({
      bounds: narrow, bubble, target: card, avoid: [narrowHand, narrowBattle, theirCards], ways, timWidth: TIM,
    });
    expect(p.cramped).toBe(true);
    expect(leavesAWay(p, ways)).toBe(false);
    expect(clearOf(p, [theirCards, narrowBattle, narrowHand, card])).toBe(true);
  });

  it('on a phone, leaves a way and covers nothing', () => {
    const phone: Rect = { left: 0, top: 48, width: 844, height: 342 };
    const small = { width: 400, height: 58 };
    const phoneHand: Rect = { left: 169, top: 316, width: 506, height: 66 };
    const phoneBattle: Rect = { left: 169, top: 156, width: 506, height: 78 };
    const card: Rect = { left: 300, top: 318, width: 46, height: 64 };
    const ways = [dragWays(card, { ...phoneBattle, left: 422, width: 253 })];
    const p = placeTutorBubble({
      bounds: phone, bubble: small, target: card, avoid: [phoneHand, phoneBattle], ways, timWidth: 68, timSide: 'left',
    });
    expect(p.cramped).toBe(false);
    expect(clearOf(p, [phoneBattle, phoneHand], small)).toBe(true);
    expect(leavesAWay(p, ways, small)).toBe(true);
  });

  it('on a phone with a long line, never covers the buttons, the battle zone or the hand', () => {
    // Measured on an 844 x 390 phone at lesson 1's first move: a long line,
    // and the camera buttons along the top of the table.
    const phone: Rect = { left: 0, top: 48, width: 758, height: 342 };
    const wide = { width: 500, height: 68 };
    const buttons: Rect = { left: 462, top: 48, width: 289, height: 54 };
    const phoneBattle: Rect = { left: 2, top: 148, width: 755, height: 92 };
    const phoneHand: Rect = { left: 0, top: 332, width: 844, height: 59 };
    const card: Rect = { left: 270, top: 327, width: 51, height: 65 };
    const ways = [dragWays(card, { ...phoneBattle, left: 380, width: 377 })];
    const p = placeTutorBubble({
      bounds: phone, bubble: wide, target: card, avoid: [buttons, phoneBattle, phoneHand], ways, timWidth: 68, timSide: 'left',
    });
    expect(clearOf(p, [buttons, phoneBattle, phoneHand], wide)).toBe(true);
  });
});

describe('isCompactViewport', () => {
  it('is true for a phone held either way, false for a laptop or tablet', () => {
    expect(isCompactViewport(844, 390)).toBe(true);
    expect(isCompactViewport(932, 430)).toBe(true);
    expect(isCompactViewport(390, 844)).toBe(true);
    expect(isCompactViewport(1280, 800)).toBe(false);
    expect(isCompactViewport(1024, 768)).toBe(false);
  });
});

// Lesson 5, turn 2, measured at 1440 x 900 (engine design, feature 3): the
// soul chooser is up, and Tim talks about the souls in it. Before, the window
// was not avoided and covered his balloon.
describe('placeTutorBubble with a window over the table', () => {
  const wide: Rect = { left: 0, top: 48, width: 1440, height: 852 };
  const balloon = { width: 500, height: 151 };
  const chooser: Rect = { left: 262, top: 328, width: 420, height: 291 };
  const prisoner: Rect = { left: 470, top: 400, width: 84, height: 118 };
  const myHand: Rect = { left: 288, top: 770, width: 864, height: 118 };

  it('lands clear of the window, while pointing at a card inside it', () => {
    const p = placeTutorBubble({ bounds: wide, bubble: balloon, target: prisoner, avoid: [myHand, chooser], timWidth: TIM });
    expect(p.cramped).toBe(false);
    expect(apart(boxOf(p, balloon), chooser)).toBe(true);
    expect(apart(boxOf(p, balloon), myHand)).toBe(true);
  });
});

// Lesson 7's "Put one of your Heroes into battle to attack", turn 3, as
// walked at 1440 x 900 and 844 x 390 (Tim, 12/09: "why is baboony all the way
// up here for battle?"). Pointed at the whole battle zone, Tim may not sit in
// it, and went to the top of the table. The line's own place (Bubble.place,
// measured by the lesson layer) is `within` and `firm`.
describe('placeTutorBubble at a line\'s own place', () => {
  const table: Rect = { left: 0, top: 48, width: 1152, height: 852 };
  const zone: Rect = { left: 5, top: 363, width: 935, height: 142 };
  const ring: Rect = { left: 1, top: 359, width: 943, height: 150 };
  const myHalf: Rect = { left: 472.5, top: 363, width: 467.5, height: 142 };
  const myHand: Rect = { left: 0, top: 773, width: 1152, height: 127 };
  const theirHand: Rect = { left: 0, top: 48, width: 1152, height: 60 };
  const joab: Rect = { left: 33, top: 515, width: 62, height: 86 };
  const asahel: Rect = { left: 117, top: 515, width: 62, height: 86 };
  const hushai: Rect = { left: 395, top: 538, width: 62, height: 86 };
  const cards: Rect[] = [
    joab, asahel, hushai,
    { left: 285, top: 578, width: 62, height: 86 }, // Wool Fleece
    { left: 313, top: 587, width: 62, height: 86 }, // Prison Keepers
    { left: 510, top: 587, width: 62, height: 86 }, // Storehouse
    { left: 594, top: 587, width: 62, height: 86 }, // the Ark
    { left: 11, top: 695, width: 52, height: 73 }, { left: 69, top: 695, width: 52, height: 73 }, // my Lost Souls
    { left: 11, top: 114, width: 52, height: 73 }, // their Lost Soul
    { left: 402, top: 226, width: 62, height: 86 }, { left: 486, top: 226, width: 62, height: 86 }, { left: 655, top: 196, width: 62, height: 86 },
    { left: 948, top: 111, width: 201, height: 316 }, { left: 948, top: 439, width: 201, height: 316 }, // the piles
  ];
  const words: Rect = { left: 350, top: 365, width: 247, height: 12 }; // "YOU ARE ATTACKING — RESCUE ATTEMPT"
  const endBattle: Rect = { left: 11, top: 466, width: 123, height: 32 };
  const narrowBox = { width: 400, height: 132 };
  const ways = [joab, asahel, hushai].map((hero) => dragWays(hero, myHalf));
  /** From a third of the zone's height above it down to the hand. */
  const within: Rect = { left: zone.left, top: zone.top - zone.height / 3, width: zone.width, height: myHand.top - (zone.top - zone.height / 3) };
  const gapTo = (a: Rect, b: Rect) => Math.max(0, b.top - (a.top + a.height), a.top - (b.top + b.height));

  it('unhinted, places exactly as before the hint existed', () => {
    // Recorded from the code before `within` and `firm`: lesson 1's Strength,
    // the phone's long line, and this attack line pointed at the whole zone.
    const strength: Rect = { left: 511, top: 772, width: 65, height: 89 };
    const lesson1 = placeTutorBubble({
      bounds: table, bubble, target: strength, timWidth: TIM, ways: [dragWays(strength, { ...myHalf, left: 472, width: 468 })],
      avoid: [myHand, zone, theirHand, { left: 11, top: 114, width: 109, height: 73 }, { left: 411, top: 225, width: 137, height: 86 },
        { left: 948, top: 111, width: 201, height: 316 }, { left: 948, top: 439, width: 201, height: 316 },
        { left: 33, top: 587, width: 62, height: 86 }, { left: 11, top: 694, width: 166, height: 73 }],
    });
    expect(lesson1).toEqual({ spot: 'beside-target', left: 108, top: 536, side: 'right', cramped: false, under: 0 });

    const phone: Rect = { left: 0, top: 48, width: 758, height: 342 };
    const phoneZone: Rect = { left: 2, top: 148, width: 755, height: 92 };
    const card: Rect = { left: 270, top: 327, width: 51, height: 65 };
    const longLine = placeTutorBubble({
      bounds: phone, bubble: { width: 500, height: 68 }, target: card, timWidth: 68, timSide: 'left',
      avoid: [{ left: 462, top: 48, width: 289, height: 54 }, phoneZone, { left: 0, top: 332, width: 844, height: 59 }],
      ways: [dragWays(card, { ...phoneZone, left: 380, width: 377 })],
    });
    expect(longLine).toEqual({ spot: 'beside-target', left: 204, top: 251, side: 'left', cramped: true, under: 0 });

    const attack = placeTutorBubble({ bounds: table, bubble: narrowBox, target: ring, avoid: [myHand, zone, ...cards], ways, timWidth: TIM });
    expect(attack).toEqual({ spot: 'beside-target', left: 76, top: 86, side: 'right', cramped: false, under: 0 });
    // That is the place Tim objected to: nearer their hand than the battle.
    expect(gapTo(boxOf(attack, narrowBox), theirHand)).toBeLessThan(gapTo(boxOf(attack, narrowBox), zone));
  });

  it('sits at the battle zone, beside the half the Hero goes into, clear of the Heroes and the hand', () => {
    // The line, and a refusal of three rows.
    for (const size of [narrowBox, { width: 400, height: 150 }]) {
      const p = placeTutorBubble({
        bounds: table, bubble: size, target: myHalf, avoid: [myHand, ...cards, words, endBattle], ways, timWidth: TIM,
        within, firm: [joab, asahel, hushai],
      });
      const box = boxOf(p, size);
      expect(box.left).toBeGreaterThanOrEqual(within.left);
      expect(box.top).toBeGreaterThanOrEqual(within.top);
      expect(box.left + box.width).toBeLessThanOrEqual(within.left + within.width);
      expect(box.top + box.height).toBeLessThanOrEqual(within.top + within.height);
      for (const rect of [myHalf, joab, asahel, hushai, myHand, endBattle]) expect(apart(box, rect)).toBe(true);
      // In the zone's other half, nearer the battle than their hand.
      expect(gapTo(box, zone)).toBe(0);
      expect(box.top + box.height / 2).toBeGreaterThan(zone.top);
      expect(gapTo(box, zone)).toBeLessThan(gapTo(box, theirHand));
      expect(p.side).toBe('right');
    }
  });

  it('on a phone, sits at the battle zone too, clear of the Heroes, the hand and the camera buttons', () => {
    const phone: Rect = { left: 0, top: 48, width: 758, height: 342 };
    const phoneZone: Rect = { left: 2, top: 148, width: 755, height: 92 };
    const phoneHalf: Rect = { left: 379.5, top: 148, width: 377.5, height: 92 };
    const phoneHand: Rect = { left: 0, top: 332, width: 844, height: 59 };
    const cameraButtons: Rect = { left: 462, top: 48, width: 289, height: 54 };
    const heroes: Rect[] = [
      { left: 25, top: 207, width: 59, height: 83 },
      { left: 93, top: 207, width: 59, height: 83 },
      { left: 317, top: 207, width: 59, height: 83 },
    ];
    const others: Rect[] = [
      { left: 229, top: 207, width: 59, height: 83 }, { left: 251, top: 207, width: 59, height: 83 },
      { left: 410, top: 207, width: 59, height: 83 }, { left: 478, top: 207, width: 59, height: 83 },
      { left: 5, top: 290, width: 38, height: 42 }, { left: 48, top: 290, width: 38, height: 42 },
      { left: 5, top: 66, width: 40, height: 40 },
      { left: 313, top: 108, width: 59, height: 40 }, { left: 381, top: 108, width: 59, height: 40 }, { left: 517, top: 108, width: 59, height: 40 },
    ];
    const end: Rect = { left: 5, top: 193, width: 81, height: 44 };
    const twoRows = { width: 300, height: 68 };
    const phoneWithin: Rect = { left: 2, top: phoneZone.top - phoneZone.height / 3, width: 755, height: phoneHand.top - (phoneZone.top - phoneZone.height / 3) };
    const p = placeTutorBubble({
      bounds: phone, bubble: twoRows, target: phoneHalf, timWidth: 68, timSide: 'left',
      avoid: [phoneHand, cameraButtons, ...heroes, ...others, { left: 265, top: 150, width: 232, height: 12 }, end],
      ways: heroes.map((hero) => dragWays(hero, phoneHalf)),
      within: phoneWithin, firm: heroes,
    });
    const box = boxOf(p, twoRows);
    expect(box.top).toBeGreaterThanOrEqual(phoneWithin.top);
    for (const rect of [phoneHalf, ...heroes, phoneHand, cameraButtons, end]) expect(apart(box, rect)).toBe(true);
    expect(gapTo(box, phoneZone)).toBe(0);
  });

  it('covers a box it avoids before one it keeps off firmly', () => {
    // A strip with room for the box only over one or the other.
    const strip: Rect = { left: 0, top: 0, width: 600, height: 200 };
    const hero: Rect = { left: 100, top: 40, width: 60, height: 80 };
    const other: Rect = { left: 440, top: 40, width: 60, height: 80 };
    const size = { width: 400, height: 120 };
    const p = placeTutorBubble({ bounds: strip, bubble: size, target: null, avoid: [hero, other], firm: [hero], margin: 0, clearance: 0 });
    expect(apart(boxOf(p, size), hero)).toBe(true);
    expect(apart(boxOf(p, size), other)).toBe(false);
  });
});

describe('timGlide', () => {
  it('glides him up or down, however far', () => {
    expect(timGlide({ x: 433, y: 689 }, { x: 380, y: 579 })).toEqual({ x: 53, y: 110 });
    expect(timGlide({ x: 380, y: 579 }, { x: 380, y: 266 })).toEqual({ x: 0, y: 313 });
  });

  it('leaves a hop across the table instant', () => {
    expect(timGlide({ x: 128, y: 190 }, { x: 700, y: 182 })).toBeNull();
  });

  it('glides a hop across the table when the battle zone sent him there', () => {
    // Lesson 7 on an iPhone 13 held sideways: "Go on to Battle" opens the zone,
    // and the attack line sits him beside it, from the upper left to the lower right.
    expect(timGlide({ x: 46, y: 100 }, { x: 406, y: 252 }, true)).toEqual({ x: -360, y: -152 });
  });

  it('does nothing when he has not moved', () => {
    expect(timGlide({ x: 380, y: 579 }, { x: 380, y: 579 })).toBeNull();
  });
});
