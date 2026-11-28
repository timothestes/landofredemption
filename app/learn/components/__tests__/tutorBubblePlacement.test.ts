import { describe, expect, it } from 'vitest';
import { dragLane, isCompactViewport, placeTutorBubble, type Rect } from '../tutorBubblePlacement';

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

describe('placeTutorBubble while the learner may move a card', () => {
  // The same desktop table, with a battle zone across the middle of the
  // playing field and the column of piles to its right. A card goes into the
  // learner's half of the battle zone, the right half.
  const battle: Rect = { left: 0, top: 330, width: 940, height: 110 };
  const myHalf: Rect = { left: 470, top: 330, width: 470, height: 110 };
  const samsonInHand: Rect = { left: 300, top: 680, width: 70, height: 98 };
  const samsonInTerritory: Rect = { left: 300, top: 460, width: 70, height: 98 };
  const clearOf = (p: { left: number; top: number }, rects: Rect[], size = bubble) => rects.every((rect) => apart(boxOf(p, size), rect));

  it('sits between the hand and the battle zone, on the card\'s way, when it knows of no move', () => {
    const p = placeTutorBubble({ bounds, bubble, target: samsonInHand, avoid: [hand, battle], timWidth: TIM });
    expect(p.top).toBeGreaterThan(battle.top + battle.height);
    expect(clearOf(p, dragLane(samsonInHand, myHalf))).toBe(false);
  });

  it('sits above the battle zone for a card that goes from the hand into battle', () => {
    const lane = dragLane(samsonInHand, myHalf);
    const p = placeTutorBubble({ bounds, bubble, target: samsonInHand, avoid: [hand, battle], lanes: lane, timWidth: TIM });
    expect(p.cramped).toBe(false);
    expect(p.top + bubble.height).toBeLessThanOrEqual(battle.top - 8);
    expect(clearOf(p, [...lane, battle, hand, samsonInHand])).toBe(true);
    // He still points at the card: his end of the box is the end over it.
    expect(p.spot).toBe('beside-target');
    expect(timGap(p, samsonInHand).dx).toBe(0);
  });

  it('keeps out of the way of a card that goes from the territory into battle', () => {
    const lane = dragLane(samsonInTerritory, myHalf);
    const p = placeTutorBubble({ bounds, bubble, target: samsonInTerritory, avoid: [hand, battle], lanes: lane, timWidth: TIM });
    expect(p.cramped).toBe(false);
    expect(clearOf(p, [...lane, battle, hand])).toBe(true);
  });

  it('gets out of the way when the move opens under him', () => {
    const before = placeTutorBubble({ bounds, bubble, target: samsonInHand, avoid: [hand, battle], timWidth: TIM });
    const lane = dragLane(samsonInHand, myHalf);
    const p = placeTutorBubble({
      bounds, bubble, target: samsonInHand, avoid: [hand, battle], lanes: lane, timWidth: TIM, previous: before,
    });
    expect(p.spot).toBe('beside-target');
    expect(clearOf(p, lane)).toBe(true);
  });

  it('keeps clear of the way to every place the card may go', () => {
    const inBattle: Rect = { left: 520, top: 340, width: 70, height: 98 };
    const discard: Rect = { left: 950, top: 600, width: 96, height: 100 };
    const territory: Rect = { left: 0, top: 448, width: 940, height: 220 };
    const lanes = [...dragLane(inBattle, discard), ...dragLane(inBattle, territory)];
    const p = placeTutorBubble({ bounds, bubble, target: inBattle, avoid: [hand, battle, discard], lanes, timWidth: TIM });
    expect(p.cramped).toBe(false);
    expect(clearOf(p, [...lanes, battle, discard, hand])).toBe(true);
  });

  it('on a full table, goes over the backs of the opponent\'s hand, which the table stops keeping clear for the move', () => {
    // Mid-battle at 1440 x 900: the opponent's Lost Souls and two Heroes are
    // above the battle zone, and the only bare table wide enough is the lane.
    const table: Rect = { left: 0, top: 48, width: 1152, height: 852 };
    const tall = { width: 500, height: 150 };
    const midBattle: Rect = { left: 5, top: 363, width: 935, height: 142 };
    const midHalf: Rect = { left: 472, top: 363, width: 468, height: 142 };
    const myHand: Rect = { left: 0, top: 773, width: 1152, height: 127 };
    const theirHand: Rect = { left: 0, top: 48, width: 1152, height: 60 };
    const cards: Rect[] = [
      { left: 11, top: 114, width: 109, height: 72 }, // their Lost Souls
      { left: 412, top: 226, width: 134, height: 84 }, // their Heroes
      { left: 947, top: 110, width: 100, height: 212 }, // their piles
      { left: 33, top: 588, width: 60, height: 84 }, // my blocker, back in my territory
      { left: 11, top: 695, width: 166, height: 72 }, // my Lost Souls
    ];
    const strength: Rect = { left: 507, top: 768, width: 73, height: 97 };
    const lane = dragLane(strength, midHalf);
    // With their hand kept clear there is nowhere out of the lane: he stands
    // in it, beside the card.
    const kept = placeTutorBubble({
      bounds: table, bubble: tall, target: strength, avoid: [myHand, midBattle, theirHand, ...cards], lanes: lane, timWidth: TIM,
    });
    expect(kept.cramped).toBe(true);
    expect(kept.top).toBeGreaterThan(midBattle.top + midBattle.height);
    // Without it, he is above the battle zone and out of the way.
    const p = placeTutorBubble({
      bounds: table, bubble: tall, target: strength, avoid: [myHand, midBattle, ...cards], lanes: lane, timWidth: TIM,
    });
    expect(p.cramped).toBe(false);
    expect(clearOf(p, [...lane, myHand, midBattle, ...cards], tall)).toBe(true);
    expect(p.top + tall.height).toBeLessThanOrEqual(midBattle.top - 8);
    expect(apart(boxOf(p, tall), theirHand)).toBe(false);
  });

  it('with nowhere else at all, stands in the lane before it covers a card, and out of the card\'s own way', () => {
    // The opponent's cards fill the table above the battle zone.
    const theirCards: Rect = { left: 0, top: 48, width: 1280, height: 274 };
    const lane = dragLane(samsonInHand, myHalf);
    const p = placeTutorBubble({
      bounds, bubble, target: samsonInHand, avoid: [hand, battle, theirCards], lanes: lane, timWidth: TIM,
    });
    expect(p.cramped).toBe(true);
    expect(clearOf(p, [theirCards, battle, hand, samsonInHand])).toBe(true);
    // Not straight above the card, where it would be picked up through him.
    const above: Rect = { left: samsonInHand.left, top: battle.top, width: samsonInHand.width, height: samsonInHand.top - battle.top };
    expect(apart(boxOf(p), above)).toBe(true);
  });

  it('on a phone, goes to the strip above the battle zone', () => {
    const phone: Rect = { left: 0, top: 48, width: 844, height: 342 };
    const small = { width: 400, height: 58 };
    const phoneHand: Rect = { left: 169, top: 316, width: 506, height: 66 };
    const phoneBattle: Rect = { left: 169, top: 156, width: 506, height: 78 };
    const card: Rect = { left: 300, top: 318, width: 46, height: 64 };
    const lane = dragLane(card, { ...phoneBattle, left: 422, width: 253 });
    const p = placeTutorBubble({
      bounds: phone, bubble: small, target: card, avoid: [phoneHand, phoneBattle], lanes: lane, timWidth: 68, timSide: 'left',
    });
    expect(p.cramped).toBe(false);
    expect(p.top + small.height).toBeLessThanOrEqual(phoneBattle.top);
    expect(clearOf(p, [...lane, phoneBattle, phoneHand], small)).toBe(true);
  });

  it('on a phone with that strip taken, stands in the lane before it covers the buttons there', () => {
    // Measured on an 844 x 390 phone at lesson 1's first move: a long line,
    // and the camera buttons along the top of the table.
    const phone: Rect = { left: 0, top: 48, width: 758, height: 342 };
    const wide = { width: 500, height: 68 };
    const buttons: Rect = { left: 462, top: 48, width: 289, height: 54 };
    const phoneBattle: Rect = { left: 2, top: 148, width: 755, height: 92 };
    const phoneHand: Rect = { left: 0, top: 332, width: 844, height: 59 };
    const card: Rect = { left: 270, top: 327, width: 51, height: 65 };
    const lane = dragLane(card, { ...phoneBattle, left: 380, width: 377 });
    const p = placeTutorBubble({
      bounds: phone, bubble: wide, target: card, avoid: [buttons, phoneBattle, phoneHand],
      lanes: lane, timWidth: 68, timSide: 'left',
    });
    expect(p.cramped).toBe(true);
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
