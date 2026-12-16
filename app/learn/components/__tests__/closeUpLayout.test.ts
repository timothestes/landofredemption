import { describe, expect, it } from 'vitest';
import { CARD_FACE, CARD_PARTS, CORNER_BOX, layOutCloseUp } from '../closeUpLayout';
import type { Rect } from '../tutorBubblePlacement';

const overlap = (a: Rect, b: Rect) =>
  a.left < b.left + b.width && b.left < a.left + a.width && a.top < b.top + b.height && b.top < a.top + a.height;
const inside = (a: Rect, b: Rect) =>
  a.left >= b.left && a.top >= b.top && a.left + a.width <= b.left + b.width && a.top + a.height <= b.top + b.height;

describe('where a card close up goes', () => {
  // The whole of the screen a lesson has at each size, and the least the card may be there.
  const screens: Array<[string, Rect, boolean, number]> = [
    ['a desktop, beside the preview', { left: 0, top: 48, width: 1152, height: 852 }, false, 560],
    ['a laptop', { left: 0, top: 48, width: 992, height: 720 }, false, 560],
    ['a phone on its side', { left: 0, top: 0, width: 844, height: 390 }, true, 374],
    ['a small phone on its side', { left: 0, top: 0, width: 667, height: 375 }, true, 350],
    ['a phone held upright', { left: 0, top: 0, width: 390, height: 844 }, true, 500],
    ['a narrow desktop window', { left: 0, top: 48, width: 560, height: 852 }, false, 500],
  ];

  for (const [name, area, compact, least] of screens) {
    it(`${name}: the card is at least ${least} tall, and he is beside it and never over it`, () => {
      const { card, seat } = layOutCloseUp(area, compact);
      expect(card.height).toBeGreaterThanOrEqual(least);
      expect(card.width / card.height).toBeCloseTo(CARD_FACE.width / CARD_FACE.height, 5);
      expect(inside(card, area)).toBe(true);
      expect(inside(seat, area)).toBe(true);
      expect(overlap(card, seat)).toBe(false);
      // Room for his longest line.
      expect(seat.width).toBeGreaterThanOrEqual(compact ? 340 : 400);
    });
  }
});

describe('the parts of a card', () => {
  it('are all on the card, with the icon and the numbers apart inside the corner box', () => {
    for (const part of [CARD_PARTS.ability, CARD_PARTS.verse]) expect(inside(part, CARD_FACE)).toBe(true);
    expect(CARD_PARTS.brigade).toBe(CORNER_BOX);
    expect(inside(CARD_PARTS.icon, CORNER_BOX)).toBe(true);
    expect(inside(CARD_PARTS.numbers, CORNER_BOX)).toBe(true);
    expect(overlap(CARD_PARTS.icon, CARD_PARTS.numbers)).toBe(false);
    expect(overlap(CARD_PARTS.ability, CARD_PARTS.verse)).toBe(false);
  });
});
