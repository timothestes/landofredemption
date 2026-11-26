import { describe, expect, it } from 'vitest';
import { isCompactViewport, placeTutorBubble, type Rect } from '../tutorBubblePlacement';

// A 1280 x 800 desktop table under a 48 px turn bar.
const bounds: Rect = { left: 0, top: 48, width: 1280, height: 752 };
const bubble = { width: 390, height: 120 };
const hand: Rect = { left: 256, top: 676, width: 768, height: 112 };

const covers = (spot: { left: number; top: number }, rect: Rect) =>
  spot.left < rect.left + rect.width &&
  spot.left + bubble.width > rect.left &&
  spot.top < rect.top + rect.height &&
  spot.top + bubble.height > rect.top;

describe('placeTutorBubble', () => {
  it('sits in the upper left, under the turn bar, when nothing is in the way', () => {
    const p = placeTutorBubble({ bounds, bubble, target: null, avoid: [hand] });
    expect(p).toEqual({ spot: 'top-left', left: 12, top: 60, cramped: false });
  });

  it('stays home when its target is somewhere else', () => {
    const target: Rect = { left: 900, top: 400, width: 70, height: 98 };
    expect(placeTutorBubble({ bounds, bubble, target, avoid: [hand] }).spot).toBe('top-left');
  });

  it('moves across to the upper right when its target is underneath it', () => {
    const target: Rect = { left: 120, top: 90, width: 70, height: 98 };
    const p = placeTutorBubble({ bounds, bubble, target, avoid: [hand] });
    expect(p.spot).toBe('top-right');
    expect(p.left).toBe(1280 - 12 - 390);
    expect(covers(p, target)).toBe(false);
  });

  it('counts a target just outside the bubble as underneath it', () => {
    // 4 px below the home spot's bottom edge: inside the 8 px clearance.
    const target: Rect = { left: 100, top: 184, width: 70, height: 98 };
    expect(placeTutorBubble({ bounds, bubble, target, avoid: [] }).spot).toBe('top-right');
  });

  it('never picks a spot over the hand or the open battle zone', () => {
    // The target fills the top of the table, so both upper spots are out; the
    // lower corners clip the hand; the battle zone fills the middle.
    const target: Rect = { left: 0, top: 48, width: 1280, height: 150 };
    const wideHand: Rect = { left: 0, top: 676, width: 1280, height: 112 };
    const p = placeTutorBubble({ bounds, bubble, target, avoid: [wideHand] });
    expect(p.spot).toBe('middle-left');
    expect(p.cramped).toBe(false);
    expect(covers(p, target)).toBe(false);
    expect(covers(p, wideHand)).toBe(false);
  });

  it('skips a lower corner where the bubble would clip the end of the hand', () => {
    const target: Rect = { left: 0, top: 48, width: 1280, height: 150 };
    const p = placeTutorBubble({ bounds, bubble, target, avoid: [hand] });
    // The hand starts at x 256; the bubble would reach x 402 in the lower left
    // and start at x 878 in the lower right, both over the hand.
    expect(p.spot).toBe('middle-left');
  });

  it('uses a lower corner when the hand is narrow enough to leave it free', () => {
    const target: Rect = { left: 0, top: 48, width: 1280, height: 150 };
    const narrowHand: Rect = { left: 440, top: 676, width: 400, height: 112 };
    const p = placeTutorBubble({ bounds, bubble, target, avoid: [narrowHand] });
    expect(p.spot).toBe('bottom-right');
    expect(p.cramped).toBe(false);
  });

  it('covers an avoided box before it covers its target when nothing is clear', () => {
    const everywhere: Rect = { left: 0, top: 48, width: 1280, height: 620 };
    const wideHand: Rect = { left: 0, top: 676, width: 1280, height: 112 };
    const p = placeTutorBubble({ bounds, bubble, target: everywhere, avoid: [wideHand] });
    expect(p.cramped).toBe(true);
    expect(p.spot).toBe('bottom-right');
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
    const target: Rect = { left: 150, top: 80, width: 70, height: 98 };
    const p = placeTutorBubble({ bounds: inset, bubble, target, avoid: [] });
    expect(p).toMatchObject({ spot: 'top-right', left: 100 + 900 - 12 - 390, top: 60 });
  });

  it('on a phone held sideways, sits in the upper left and still gets off its target', () => {
    const phone: Rect = { left: 0, top: 48, width: 844, height: 342 };
    const small = { width: 400, height: 60 };
    const phoneHand: Rect = { left: 169, top: 316, width: 506, height: 66 };
    expect(placeTutorBubble({ bounds: phone, bubble: small, target: null, avoid: [phoneHand] })).toMatchObject({
      spot: 'top-left',
      left: 12,
      top: 60,
    });
    const target: Rect = { left: 60, top: 70, width: 50, height: 70 };
    expect(placeTutorBubble({ bounds: phone, bubble: small, target, avoid: [phoneHand] }).spot).toBe('top-right');
  });

  it('on a phone with a battle open, finds the strip between the battle zone and the hand', () => {
    const phone: Rect = { left: 0, top: 48, width: 844, height: 342 };
    const small = { width: 400, height: 58 };
    const phoneHand: Rect = { left: 169, top: 316, width: 506, height: 66 };
    const battle: Rect = { left: 169, top: 156, width: 506, height: 78 };
    // A card in the top centre is under both upper spots.
    const target: Rect = { left: 387, top: 48, width: 70, height: 98 };
    const p = placeTutorBubble({ bounds: phone, bubble: small, target, avoid: [phoneHand, battle] });
    expect(p).toEqual({ spot: 'gap', left: 12, top: 242, cramped: false });
    const box = { left: p.left, top: p.top, width: small.width, height: small.height };
    for (const rect of [target, phoneHand, battle]) {
      const apart =
        box.left >= rect.left + rect.width ||
        box.left + box.width <= rect.left ||
        box.top >= rect.top + rect.height ||
        box.top + box.height <= rect.top;
      expect(apart).toBe(true);
    }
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
