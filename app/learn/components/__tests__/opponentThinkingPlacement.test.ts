import { describe, expect, it } from 'vitest';
import { placeOpponentThinking, type ThinkingPlacementInput } from '../opponentThinkingPlacement';
import type { Rect } from '../tutorBubblePlacement';

const rect = (left: number, top: number, width: number, height: number): Rect => ({ left, top, width, height });
const overlaps = (a: Rect, b: Rect) =>
  a.left < b.left + b.width && b.left < a.left + a.width && a.top < b.top + b.height && b.top < a.top + a.height;
const inside = (a: Rect, b: Rect) =>
  a.left >= b.left && a.top >= b.top && a.left + a.width <= b.left + b.width && a.top + a.height <= b.top + b.height;

const size = { width: 170, height: 26 };
const boxAt = (p: { left: number; top: number }): Rect => ({ left: p.left, top: p.top, ...size });

// The play table on a 1280x800 desktop, as the canvas reports it: the
// opponent's half of the field, their hand strip, the gap under their hand
// count in the column of piles, and where things usually are.
const desktop = {
  half: rect(4, 48, 812, 278),
  hand: rect(0, 49, 1000, 53),
  gap: rect(823, 67, 174, 38),
  battle: rect(4, 326, 812, 125),
  bubbleTopLeft: rect(12, 60, 500, 158),
  bubbleTopRight: rect(488, 60, 500, 158),
  handCards: [rect(438, 49, 38, 53), rect(479, 49, 38, 53), rect(521, 49, 38, 53), rect(563, 49, 38, 53)],
  souls: [rect(10, 107, 46, 64), rect(60, 107, 46, 64), rect(110, 107, 46, 64)],
};
// A phone held sideways, 844x390. The column of piles is too narrow for the
// note, and the table's camera buttons sit over the right of the hand strip.
const phone = {
  half: rect(2, 48, 755, 100),
  hand: rect(0, 49, 844, 18),
  gap: rect(761, 67, 82, 1),
  battle: rect(2, 148, 755, 92),
  touchControls: rect(462, 48, 289, 54),
  bubbleTopLeft: rect(12, 60, 500, 81),
  handCards: [rect(370, 49, 33, 46), rect(405, 49, 33, 46), rect(439, 49, 33, 46), rect(474, 49, 33, 46)],
  souls: [rect(5, 59, 39, 55), rect(47, 59, 39, 55)],
};

const place = (input: Partial<ThinkingPlacementInput> & Pick<ThinkingPlacementInput, 'bounds'>) =>
  placeOpponentThinking({ size, slots: [], hand: null, keepOff: [], cards: [], ...input });

const onDesktop = (more: Partial<ThinkingPlacementInput> = {}) =>
  place({
    bounds: desktop.half, slots: [desktop.gap], hand: desktop.hand,
    keepOff: [desktop.battle], cards: [...desktop.handCards, ...desktop.souls], ...more,
  });
const onPhone = (more: Partial<ThinkingPlacementInput> = {}) =>
  place({
    bounds: phone.half, slots: [phone.gap], hand: phone.hand,
    keepOff: [phone.battle, phone.touchControls], cards: [...phone.handCards, ...phone.souls], ...more,
  });

describe('placeOpponentThinking', () => {
  it('sits in the gap under the opponent\'s hand count on a desktop', () => {
    const p = onDesktop();
    expect(p.clear).toBe(true);
    expect(inside(boxAt(p), desktop.gap)).toBe(true);
  });

  it('stays there however many cards the opponent holds', () => {
    // Eleven cards: a hand of eight and a draw of three.
    const eleven = Array.from({ length: 11 }, (_, i) => rect(261 + i * 44, 49, 38, 53));
    expect(onDesktop({ cards: [...eleven, ...desktop.souls] })).toEqual(onDesktop());
  });

  it('finds room beside the hand, level with it, where there is no gap for it (a phone)', () => {
    const p = onPhone();
    expect(p.clear).toBe(true);
    const box = boxAt(p);
    for (const r of [phone.touchControls, phone.battle, ...phone.handCards, ...phone.souls]) expect(overlaps(box, r)).toBe(false);
    expect(inside(box, phone.half)).toBe(true);
    // Level with the hand, in the room to its left: the camera buttons have the right.
    expect(box.top).toBeLessThan(phone.hand.top + phone.hand.height);
    expect(box.left + box.width).toBeLessThanOrEqual(phone.handCards[0].left - 6);
  });

  it('never covers the bubble, the battle zone, the camera buttons or what Tim points at, at either size', () => {
    const cases: Array<[string, ThinkingPlacementInput['keepOff'], ReturnType<typeof place>]> = [];
    // Tim pointing at the opponent's Land of Bondage, his bubble at the top left.
    const desktopKeepOff = [desktop.battle, desktop.bubbleTopLeft, rect(4, 103, 812, 72)];
    cases.push(['desktop', desktopKeepOff, onDesktop({ keepOff: desktopKeepOff })]);
    // His bubble at the top right, over the gap.
    const desktopRight = [desktop.battle, desktop.bubbleTopRight];
    cases.push(['desktop, bubble on the right', desktopRight, onDesktop({ keepOff: desktopRight })]);
    const phoneKeepOff = [phone.battle, phone.touchControls, phone.bubbleTopLeft];
    cases.push(['phone', phoneKeepOff, onPhone({ keepOff: phoneKeepOff })]);

    for (const [name, keepOff, p] of cases) {
      expect(p.clear, name).toBe(true);
      for (const r of keepOff) expect(overlaps(boxAt(p), r), name).toBe(false);
    }
    // Off the gap, it is back on the opponent's half of the field.
    expect(inside(boxAt(cases[1][2]), desktop.half)).toBe(true);
    expect(inside(boxAt(cases[2][2]), phone.half)).toBe(true);
  });

  it('keeps a gap around what it keeps off', () => {
    const keepOff = [desktop.battle, desktop.bubbleTopRight];
    const box = boxAt(onDesktop({ keepOff }));
    const grown = (r: Rect, by: number) => rect(r.left - by, r.top - by, r.width + by * 2, r.height + by * 2);
    for (const r of keepOff) expect(overlaps(box, grown(r, 5))).toBe(false);
  });

  it('stays where it is while cards pass by, and moves when the bubble arrives on top of it', () => {
    const first = onPhone();
    // A drawn card flies across it on the way to the hand.
    const flying = rect(first.left + 20, first.top - 5, 33, 46);
    expect(onPhone({ cards: [...phone.handCards, ...phone.souls, flying], previous: first })).toEqual(first);
    // Without a place to keep, the card would have pushed it away.
    expect(onPhone({ cards: [...phone.handCards, ...phone.souls, flying] })).not.toEqual(first);

    const withBubble = [phone.battle, phone.touchControls, phone.bubbleTopLeft];
    const moved = onPhone({ keepOff: withBubble, previous: first });
    expect(moved).not.toEqual(first);
    expect(moved.clear).toBe(true);
    for (const r of withBubble) expect(overlaps(boxAt(moved), r)).toBe(false);
  });

  it('gives up a card before it gives up the bubble', () => {
    // Half the room is the bubble and the other half is cards.
    const bounds = rect(0, 0, 400, 80);
    const bubble = rect(0, 0, 400, 40);
    const card = rect(0, 40, 400, 40);
    const p = place({ bounds, hand: rect(0, 0, 400, 20), keepOff: [bubble], cards: [card], margin: 0, clearance: 0 });
    expect(p.clear).toBe(true);
    expect(overlaps(boxAt(p), bubble)).toBe(false);
    expect(overlaps(boxAt(p), card)).toBe(true);
  });

  it('says so when there is nowhere that keeps off everything it must', () => {
    const bounds = rect(0, 0, 400, 200);
    expect(place({ bounds, keepOff: [rect(0, 0, 400, 200)] }).clear).toBe(false);
  });

  it('skips a gap it does not fit in, or that is taken', () => {
    expect(inside(boxAt(onDesktop({ slots: [rect(823, 67, 100, 38)] })), desktop.half)).toBe(true);
    const taken = onDesktop({ keepOff: [desktop.battle, rect(900, 60, 40, 40)] });
    expect(inside(boxAt(taken), desktop.half)).toBe(true);
  });

  it('starts at the right-hand end of the hand strip when nothing is in the way', () => {
    const p = place({ bounds: desktop.half, hand: desktop.hand, keepOff: [desktop.battle] });
    expect(p).toEqual({ left: 4 + 812 - 8 - size.width, top: 49 + (53 - size.height) / 2, clear: true });
  });
});
