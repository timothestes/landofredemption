// Where the "Opponent is thinking" note sits. Pure, so it is tested in node.
//
// It belongs at the top of the table, on the opponent's side, beside their
// hand. It is small and it gives way to everything: it never covers what Tim
// is pointing at, his bubble, the battle zone or the table's own buttons, and
// it keeps off the opponent's cards when it can.

import type { Rect } from './tutorBubblePlacement';

export interface ThinkingPlacementInput {
  /** Where it may go looking for room: the opponent's half of the playing field. */
  bounds: Rect;
  /** The note's own measured size. */
  size: { width: number; height: number };
  /**
   * Places kept for it, best first: it is centred in the first one it fits
   * inside without covering anything. (On a desktop, the gap under the
   * opponent's hand count.) They need not be inside `bounds`.
   */
  slots: Rect[];
  /** The opponent's hand strip. The search for room starts level with it. */
  hand: Rect | null;
  /** Never covered: what Tim points at, his bubble, the battle zone, the table's own buttons. */
  keepOff: Rect[];
  /** Kept off when there is room: the opponent's cards, in hand and on the table. */
  cards: Rect[];
  /**
   * Where it is now, if it is showing. It stays put for as long as it covers
   * nothing in `keepOff`, so cards passing by (a draw on its way from the
   * deck to the hand) do not push it around.
   */
  previous?: { left: number; top: number } | null;
  /** Gap kept from the edges of `bounds`. Default 8. */
  margin?: number;
  /** Gap kept around everything it keeps off. Default 6. */
  clearance?: number;
}

export interface ThinkingPlacement {
  left: number;
  top: number;
  /** False when even the best spot covers something in `keepOff`: do not show it. */
  clear: boolean;
}

/** Covering something in `keepOff` is far worse than covering a card. */
const KEEP_OFF_WEIGHT = 1000;
/** How far apart the spots tried along a row are. */
const STEP_PX = 4;

function overlapArea(a: Rect, b: Rect): number {
  const w = Math.min(a.left + a.width, b.left + b.width) - Math.max(a.left, b.left);
  const h = Math.min(a.top + a.height, b.top + b.height) - Math.max(a.top, b.top);
  return w > 0 && h > 0 ? w * h : 0;
}

const grow = (rect: Rect, by: number): Rect => ({
  left: rect.left - by,
  top: rect.top - by,
  width: rect.width + by * 2,
  height: rect.height + by * 2,
});

/**
 * In order: where it already is, if that still keeps off everything it must;
 * a slot kept for it; then the first clear spot found by starting at the
 * right-hand end of the opponent's hand strip and working left along it, and
 * after that row by row down their side of the table (never past the bottom
 * of `bounds`, where the battle zone begins). With no clear spot it
 * takes the one that covers least, and `clear` says whether that at least
 * keeps off everything in `keepOff`.
 */
export function placeOpponentThinking(input: ThinkingPlacementInput): ThinkingPlacement {
  const { bounds, size, hand, previous } = input;
  const margin = input.margin ?? 8;
  const clearance = input.clearance ?? 6;

  const keepOff = input.keepOff.map((rect) => grow(rect, clearance));
  const cards = input.cards.map((rect) => grow(rect, clearance));
  const boxAt = (left: number, top: number): Rect => ({ left, top, width: size.width, height: size.height });
  const hardCost = (box: Rect) => keepOff.reduce((sum, rect) => sum + overlapArea(box, rect), 0);
  const softCost = (box: Rect) => cards.reduce((sum, rect) => sum + overlapArea(box, rect), 0);

  if (previous && hardCost(boxAt(previous.left, previous.top)) === 0) {
    return { left: previous.left, top: previous.top, clear: true };
  }

  for (const slot of input.slots) {
    if (slot.width < size.width || slot.height < size.height) continue;
    const left = slot.left + (slot.width - size.width) / 2;
    const top = slot.top + (slot.height - size.height) / 2;
    const box = boxAt(left, top);
    if (hardCost(box) === 0 && softCost(box) === 0) return { left, top, clear: true };
  }

  const minLeft = bounds.left + margin;
  const minTop = bounds.top + margin;
  const maxLeft = Math.max(minLeft, bounds.left + bounds.width - margin - size.width);
  const maxTop = Math.max(minTop, bounds.top + bounds.height - margin - size.height);
  const homeTop = Math.min(Math.max(hand ? hand.top + (hand.height - size.height) / 2 : minTop, minTop), maxTop);

  // Rows from the hand strip down, the row right under each thing it must
  // keep off (where a gap often is), and always the lowest one that fits.
  const rows = new Set<number>();
  for (let top = homeTop; top < maxTop; top += size.height + clearance) rows.add(top);
  for (const rect of keepOff) rows.add(rect.top + rect.height);
  rows.add(maxTop);
  const tops = [...rows].filter((top) => top >= homeTop && top <= maxTop).sort((a, b) => a - b);

  let best: ThinkingPlacement | null = null;
  let bestCost = Infinity;
  for (const top of tops) {
    for (let left = maxLeft; left >= minLeft; left -= STEP_PX) {
      const box = boxAt(left, top);
      const hard = hardCost(box);
      const cost = hard * KEEP_OFF_WEIGHT + softCost(box);
      if (cost === 0) return { left, top, clear: true };
      if (cost < bestCost) {
        bestCost = cost;
        best = { left, top, clear: hard === 0 };
      }
    }
  }
  return best ?? { left: maxLeft, top: homeTop, clear: false };
}
