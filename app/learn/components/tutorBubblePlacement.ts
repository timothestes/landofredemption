// Where Baboony Tim's speech bubble sits. Pure, so it is tested in node.

/** A box in page coordinates. A DOMRect fits. */
export interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export type BubbleSpot =
  | 'top-left'
  | 'top-right'
  | 'bottom-right'
  | 'bottom-left'
  | 'middle-left'
  | 'middle-right'
  /** None of the usual spots was clear: a free strip beside something being kept clear. */
  | 'gap';

export interface BubblePlacementInput {
  /** The area the bubble may use: the table, below the turn bar. */
  bounds: Rect;
  /** The bubble's own measured size. */
  bubble: { width: number; height: number };
  /** What the bubble is pointing at, or null when it points at nothing. */
  target: Rect | null;
  /** Things it must not cover: the learner's hand, the open battle zone. */
  avoid: Rect[];
  /** Gap kept from the edges of `bounds`. Default 12. */
  margin?: number;
  /** Gap kept around the target and the avoided boxes. Default 8. */
  clearance?: number;
}

export interface BubblePlacement {
  spot: BubbleSpot;
  left: number;
  top: number;
  /** True when no spot was clear and this is the one that covers least. */
  cramped: boolean;
}

/**
 * Home is the upper left, under the turn bar. When the target or an avoided
 * box is under a spot, the next one is tried: across to the upper right first,
 * then the lower corners, then the middle of either side.
 */
const SPOT_ORDER: Exclude<BubbleSpot, 'gap'>[] = [
  'top-left',
  'top-right',
  'bottom-right',
  'bottom-left',
  'middle-left',
  'middle-right',
];

/** Covering the target is far worse than covering an avoided box. */
const TARGET_WEIGHT = 1000;

function overlapArea(a: Rect, b: Rect): number {
  const w = Math.min(a.left + a.width, b.left + b.width) - Math.max(a.left, b.left);
  const h = Math.min(a.top + a.height, b.top + b.height) - Math.max(a.top, b.top);
  return w > 0 && h > 0 ? w * h : 0;
}

function grow(rect: Rect, by: number): Rect {
  return { left: rect.left - by, top: rect.top - by, width: rect.width + by * 2, height: rect.height + by * 2 };
}

export function placeTutorBubble(input: BubblePlacementInput): BubblePlacement {
  const { bounds, bubble, target, avoid } = input;
  const margin = input.margin ?? 12;
  const clearance = input.clearance ?? 8;

  // A bubble wider or taller than the bounds is pinned to the top left corner.
  const minLeft = bounds.left + margin;
  const minTop = bounds.top + margin;
  const maxLeft = Math.max(minLeft, bounds.left + bounds.width - margin - bubble.width);
  const maxTop = Math.max(minTop, bounds.top + bounds.height - margin - bubble.height);
  const midTop = Math.max(minTop, bounds.top + (bounds.height - bubble.height) / 2);

  const corner: Record<Exclude<BubbleSpot, 'gap'>, { left: number; top: number }> = {
    'top-left': { left: minLeft, top: minTop },
    'top-right': { left: maxLeft, top: minTop },
    'bottom-right': { left: maxLeft, top: maxTop },
    'bottom-left': { left: minLeft, top: maxTop },
    'middle-left': { left: minLeft, top: midTop },
    'middle-right': { left: maxLeft, top: midTop },
  };

  const keepOffTarget = target ? grow(target, clearance) : null;
  const keepOff = avoid.map((rect) => grow(rect, clearance));

  const costAt = (left: number, top: number): number => {
    const box: Rect = { left, top, width: bubble.width, height: bubble.height };
    return (
      (keepOffTarget ? overlapArea(box, keepOffTarget) * TARGET_WEIGHT : 0) +
      keepOff.reduce((sum, rect) => sum + overlapArea(box, rect), 0)
    );
  };

  let best: BubblePlacement | null = null;
  let bestCost = Infinity;
  for (const spot of SPOT_ORDER) {
    const { left, top } = corner[spot];
    const cost = costAt(left, top);
    if (cost === 0) return { spot, left, top, cramped: false };
    if (cost < bestCost) {
      bestCost = cost;
      best = { spot, left, top, cramped: true };
    }
  }

  // No usual spot is clear (a phone held sideways with a battle open leaves
  // little room). Look for a gap right beside something being kept clear, at
  // either side of the table, and take the highest one.
  const boxes = keepOffTarget ? [keepOffTarget, ...keepOff] : keepOff;
  const tops = boxes
    .flatMap((rect) => [rect.top - bubble.height, rect.top + rect.height])
    .filter((top) => top >= minTop && top <= maxTop)
    .sort((a, b) => a - b);
  for (const top of tops) {
    for (const left of [minLeft, maxLeft]) {
      if (costAt(left, top) === 0) return { spot: 'gap', left, top, cramped: false };
    }
  }

  return best!;
}

/**
 * A phone-sized screen: short like a phone held sideways, or narrow like one
 * held upright. The bubble uses the head-only mascot there.
 */
export function isCompactViewport(width: number, height: number): boolean {
  return height <= 500 || width < 640;
}
