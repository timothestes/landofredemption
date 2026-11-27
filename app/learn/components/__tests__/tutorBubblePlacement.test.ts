import { describe, expect, it } from 'vitest';
import { isCompactViewport, placeTutorBubble, type Rect } from '../tutorBubblePlacement';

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
    expect(p).toEqual({ spot: 'home', left: 12, top: 60, side: null, cramped: false });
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

describe('isCompactViewport', () => {
  it('is true for a phone held either way, false for a laptop or tablet', () => {
    expect(isCompactViewport(844, 390)).toBe(true);
    expect(isCompactViewport(932, 430)).toBe(true);
    expect(isCompactViewport(390, 844)).toBe(true);
    expect(isCompactViewport(1280, 800)).toBe(false);
    expect(isCompactViewport(1024, 768)).toBe(false);
  });
});
