// Where Baboony Tim's speech bubble sits. Pure, so it is tested in node.
//
// Two things decide it. He never sits on something the learner needs to see
// (his target, the cards on the table, the hands, the piles), and when he is
// pointing at something he sits right beside it, with his own end of the box
// (not his words) nearest to it. With nothing to point at he stays where he
// is, and before his first line he sits as near the upper left as the cards
// there allow.
//
// A third thing while the learner may move a card: nobody should have to drag
// a card through him. A card can be dragged into a place along many straight
// ways (see dragWays), and he leaves at least one of them clear, so he can
// sit near a card in the hand, to one side of the way it will go. That is a
// softer rule than the first, and softer than being near: he takes a clear
// spot when one is close by, but sits in a way beside a card in the hand
// before he goes to the far end of the table, and never covers a card for it.
// While a card is being dragged he keeps his place and fades (TutorBubble).

/** A box in page coordinates. A DOMRect fits. */
export interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Which end of the box Tim is at. */
export type BubbleSide = 'left' | 'right';

export type BubbleSpot =
  /** Beside the thing he is pointing at. */
  | 'beside-target'
  /** Nothing to point at and nowhere to stay: the upper left, or as near it as is clear. */
  | 'home'
  /** Where he already was. */
  | 'stay';

export interface BubblePlacementInput {
  /** The area the bubble may use: the table, below the turn bar. */
  bounds: Rect;
  /** The bubble's own measured size: Tim and his balloon together. */
  bubble: { width: number; height: number };
  /** What the bubble is pointing at, or null when it points at nothing. */
  target: Rect | null;
  /** Things it must not cover: cards on the table, the hands, the piles, the open battle zone. */
  avoid: Rect[];
  /**
   * For each card the learner may move and each place it may go: the
   * straight ways it can be dragged there (see dragWays). It leaves at least
   * one way of each clear while there is anywhere it can, and stands in them
   * before it covers anything in `avoid`.
   */
  ways?: Rect[][][];
  /** Gap kept from the edges of `bounds`. Default 12. */
  margin?: number;
  /** Gap kept around the target and the avoided boxes. Default 8. */
  clearance?: number;
  /**
   * How wide Tim is at his end of the box. It is that end which is brought
   * next to the target. Default: the whole box counts as him.
   */
  timWidth?: number;
  /**
   * `near` (the default): Tim takes whichever end of the box is nearer the
   * target. `left`: he is always at the left end (the head on a phone, which
   * has no arm to point with).
   */
  timSide?: 'near' | 'left';
  /**
   * Where the box is now, if it is on screen. He does not hop between two
   * spots that are about as good, and with no target he stays put unless
   * something he must not cover has moved under him.
   */
  previous?: { left: number; top: number } | null;
  /**
   * Given when `previous` is the place he took for the line he is still
   * saying: the `under` that placement came back with. He then holds that
   * place whatever else has changed, until his target or something he must
   * not cover comes further under him than it was then, by more than a few
   * pixels. A card that grows a pixel under the mouse, or a rect read half
   * way through a glide, does not move him.
   */
  held?: number | null;
  /**
   * Where the box must be, inside `bounds`: a lesson line's own place for him
   * (Bubble.place). Of two spots there that are otherwise as good, he takes
   * the one whose middle is nearer the target's. Without it he may be
   * anywhere in `bounds`, and ties go as they always have.
   */
  within?: Rect;
  /**
   * Things kept off as firmly as the target: covering one costs as much. At a
   * line's own place, the cards the learner is asked to move. Default none.
   */
  firm?: Rect[];
}

export interface BubblePlacement {
  spot: BubbleSpot;
  left: number;
  top: number;
  /** The end of the box Tim should be at. Null with no target: he keeps the end he had. */
  side: BubbleSide | null;
  /** True when no spot was clear and this is the one that covers least. */
  cramped: boolean;
  /**
   * How much of his target and the avoided boxes is under the box here, in
   * square pixels, with no gap counted: 0 at a clear place. Hand it back as
   * `held` for as long as he is saying the same line.
   */
  under: number;
}

/** Spots are tried this far apart, as well as the ones that touch the target. */
const GRID_PX = 16;
/** Covering the target is far worse than covering an avoided box. */
const TARGET_WEIGHT = 1000;
/** One square pixel over an avoided box costs as much as this many pixels of distance. */
const AVOID_WEIGHT = 40;
/**
 * Standing in the clearest way at all costs this many pixels of distance. So
 * a clear spot up to about this much further off is taken before one in the
 * way, but beyond that being near the card counts for more than a clear way:
 * he sits by a card in the hand before he goes to the far end of the table
 * (the site owner, 2026-11-28: "closer to the hand"; he fades while a card is
 * dragged, see TutorBubble). It is always far less than covering a card or a
 * button.
 */
const WAY_PX = 260;
/**
 * And on top of that, the square root of the square pixels of the way under
 * the box times this: of two spots in the way, the one further out of it.
 * The middle of a way is under several of its boxes, so it costs most there.
 */
const WAY_WEIGHT = 0.3;
/** A lane is never more boxes than this, however far the card has to go. */
const LANE_MAX_STEPS = 24;
/** Where across a place a card may be put down, as a share of the room it has there. */
const WAY_SPOTS = [0, 0.25, 0.5, 0.75, 1];
/** A spot directly above or below the target is this much "further" than one beside it: his arm points sideways. */
const VERTICAL_WEIGHT = 1.5;
/** A new spot has to be better than the current one by more than this many pixels to be worth a move. */
const STAY_PX = 32;
/** Holding his place for a line, a box has to come this far under him before he gives way. */
const HOLD_PX = 4;
/**
 * Inside `within`, a pixel between the box's middle and the target's costs
 * this much: a tie-break, so a hundred pixels count for one of distance.
 */
const MIDDLE_WEIGHT = 0.01;

function overlapArea(a: Rect, b: Rect): number {
  const w = Math.min(a.left + a.width, b.left + b.width) - Math.max(a.left, b.left);
  const h = Math.min(a.top + a.height, b.top + b.height) - Math.max(a.top, b.top);
  return w > 0 && h > 0 ? w * h : 0;
}

function grow(rect: Rect, by: number): Rect {
  return { left: rect.left - by, top: rect.top - by, width: rect.width + by * 2, height: rect.height + by * 2 };
}

/** How far apart two boxes are, with the up-and-down part counted for more. 0 when they touch or overlap. */
function gapBetween(a: Rect, b: Rect): number {
  const dx = Math.max(0, b.left - (a.left + a.width), a.left - (b.left + b.width));
  const dy = Math.max(0, b.top - (a.top + a.height), a.top - (b.top + b.height));
  return Math.hypot(dx, dy * VERTICAL_WEIGHT);
}

/**
 * The way a card will be dragged to a place it may be dropped: the card where
 * it lies, the place, and the boxes between as the one grows into the other.
 * Together they cover every straight line from the card to anywhere in the
 * place, and no more. Each box overlaps the next, so nothing slips between
 * them. Empty when either could not be measured.
 */
export function dragLane(card: Rect | null, place: Rect | null): Rect[] {
  if (!card || !place) return [];
  const edges = (r: Rect) => [r.left, r.top, r.left + r.width, r.top + r.height];
  const from = edges(card);
  const to = edges(place);
  const furthest = Math.max(...from.map((edge, i) => Math.abs(to[i] - edge)));
  const smallest = Math.max(1, Math.min(card.width, card.height, place.width, place.height));
  const count = Math.min(LANE_MAX_STEPS, Math.max(1, Math.ceil(furthest / smallest)));
  return Array.from({ length: count + 1 }, (_, i) => {
    const [left, top, right, bottom] = from.map((edge, j) => edge + ((to[j] - edge) * i) / count);
    return { left, top, width: right - left, height: bottom - top };
  });
}

/**
 * The straight ways a card can be dragged into a place: one lane (dragLane)
 * to each of a few spots across the place where it could be put down, the
 * spot nearest the card first. A learner takes whichever way is open, so the
 * bubble has to leave only one of them clear. Empty when either could not be
 * measured.
 */
export function dragWays(card: Rect | null, place: Rect | null): Rect[][] {
  if (!card || !place) return [];
  const width = Math.min(card.width, place.width);
  const height = Math.min(card.height, place.height);
  const room = place.width - width;
  const top = place.top + (place.height - height) / 2;
  const nearest = Math.min(place.left + room, Math.max(place.left, card.left));
  const lefts = [nearest, ...WAY_SPOTS.map((share) => place.left + room * share)];
  return lefts
    // Two spots less than half a card apart are one way.
    .filter((left, i) => lefts.findIndex((other) => Math.abs(other - left) < width / 2) === i)
    .map((left) => dragLane(card, { left, top, width, height }));
}

function steps(from: number, to: number): number[] {
  const out: number[] = [];
  for (let v = from; v < to; v += GRID_PX) out.push(v);
  out.push(to);
  return out;
}

export function placeTutorBubble(input: BubblePlacementInput): BubblePlacement {
  const { bounds, bubble, target, avoid } = input;
  const margin = input.margin ?? 12;
  const clearance = input.clearance ?? 8;
  const timWidth = Math.min(input.timWidth ?? bubble.width, bubble.width);
  const timSide = input.timSide ?? 'near';

  // A bubble wider or taller than the bounds is pinned to the top left corner.
  // So is one too big for `within`, inside it.
  const room = input.within;
  const minLeft = Math.max(bounds.left + margin, room ? room.left : -Infinity);
  const minTop = Math.max(bounds.top + margin, room ? room.top : -Infinity);
  const right = Math.min(bounds.left + bounds.width - margin, room ? room.left + room.width : Infinity);
  const bottom = Math.min(bounds.top + bounds.height - margin, room ? room.top + room.height : Infinity);
  const maxLeft = Math.max(minLeft, right - bubble.width);
  const maxTop = Math.max(minTop, bottom - bubble.height);
  const clampLeft = (left: number) => Math.min(maxLeft, Math.max(minLeft, left));
  const clampTop = (top: number) => Math.min(maxTop, Math.max(minTop, top));

  const keepOffTarget = target ? grow(target, clearance) : null;
  const keepOff = avoid.map((rect) => grow(rect, clearance));
  const firm = input.firm ?? [];
  const keepOffFirmly = firm.map((rect) => grow(rect, clearance));
  const ways = (input.ways ?? [])
    .filter((group) => group.length > 0)
    .map((group) => group.map((way) => way.map((rect) => grow(rect, clearance))));
  const previous = input.previous ? { left: clampLeft(input.previous.left), top: clampTop(input.previous.top) } : null;
  // With nothing to point at, he wants to be where he is, or else at home.
  const anchor = previous ?? { left: minLeft, top: minTop };

  /** How much of the clearest way to each place is under the box: 0 when every card has a way past him. */
  const inTheWay = (box: Rect): number =>
    ways.reduce(
      (sum, group) =>
        sum + Math.min(...group.map((way) => way.reduce((over, rect) => over + overlapArea(box, rect), 0))),
      0,
    );

  const covered = (left: number, top: number): number => {
    const box: Rect = { left, top, width: bubble.width, height: bubble.height };
    const way = inTheWay(box);
    return (
      (keepOffTarget ? overlapArea(box, keepOffTarget) * TARGET_WEIGHT : 0) +
      keepOffFirmly.reduce((sum, rect) => sum + overlapArea(box, rect) * TARGET_WEIGHT, 0) +
      keepOff.reduce((sum, rect) => sum + overlapArea(box, rect) * AVOID_WEIGHT, 0) +
      (way > 0 ? WAY_PX + Math.sqrt(way) * WAY_WEIGHT : 0)
    );
  };

  /** How far Tim's end of a box at (left, top) is from the target, and which end that is. */
  const reach = (left: number, top: number): { distance: number; side: BubbleSide } => {
    const end = (side: BubbleSide): Rect => ({
      left: side === 'left' ? left : left + bubble.width - timWidth,
      top,
      width: timWidth,
      height: bubble.height,
    });
    const fromLeft = gapBetween(end('left'), target!);
    if (timSide === 'left') return { distance: fromLeft, side: 'left' };
    const fromRight = gapBetween(end('right'), target!);
    if (fromLeft !== fromRight) return fromLeft < fromRight ? { distance: fromLeft, side: 'left' } : { distance: fromRight, side: 'right' };
    // Level: the end on the target's side of the box.
    const targetIsLeft = target!.left + target!.width / 2 < left + bubble.width / 2;
    return { distance: fromLeft, side: targetIsLeft ? 'left' : 'right' };
  };

  /** Inside `within`: how far the box's middle is from the target's. */
  const offMiddle = (left: number, top: number): number =>
    room && target
      ? Math.hypot(left + bubble.width / 2 - (target.left + target.width / 2), top + bubble.height / 2 - (target.top + target.height / 2))
      : 0;

  const score = (left: number, top: number) => {
    const over = covered(left, top);
    if (target) {
      const { distance, side } = reach(left, top);
      return { cost: over + distance + offMiddle(left, top) * MIDDLE_WEIGHT, over, side: side as BubbleSide | null };
    }
    return { cost: over + Math.hypot(left - anchor.left, top - anchor.top), over, side: null };
  };

  /** How much of the target and the avoided boxes, each drawn in by `inset`, is under a box at (left, top). */
  const under = (left: number, top: number, inset = 0): number => {
    const box: Rect = { left, top, width: bubble.width, height: bubble.height };
    return [...(target ? [target] : []), ...firm, ...avoid].reduce((sum, rect) => sum + overlapArea(box, grow(rect, -inset)), 0);
  };

  // Holding his place for the line: nothing has come further under him.
  if (previous && input.held != null && under(previous.left, previous.top, HOLD_PX) <= input.held) {
    const stay = score(previous.left, previous.top);
    return { spot: 'stay', left: previous.left, top: previous.top, side: stay.side, cramped: stay.over > 0, under: input.held };
  }

  const lefts = steps(minLeft, maxLeft);
  const tops = steps(minTop, maxTop);
  // The spots that just clear something, which the grid would only come near:
  // on a phone the one free strip can be a few pixels taller than the bubble.
  // The same for each way's two ends, the card and the spot it is put down.
  const ends = ways.flatMap((group) => group.flatMap((way) => [way[0], way[way.length - 1]]));
  for (const rect of [...keepOffFirmly, ...keepOff, ...ends]) {
    lefts.push(clampLeft(rect.left - bubble.width), clampLeft(rect.left + rect.width));
    tops.push(clampTop(rect.top - bubble.height), clampTop(rect.top + rect.height));
  }
  if (keepOffTarget) {
    // The spots that touch the target, which the grid would only come near.
    const right = keepOffTarget.left + keepOffTarget.width;
    const bottom = keepOffTarget.top + keepOffTarget.height;
    const middleX = keepOffTarget.left + keepOffTarget.width / 2;
    lefts.push(
      clampLeft(keepOffTarget.left - bubble.width),
      clampLeft(right),
      clampLeft(middleX - timWidth / 2),
      clampLeft(middleX - bubble.width + timWidth / 2),
    );
    tops.push(
      clampTop(keepOffTarget.top - bubble.height),
      clampTop(bottom),
      clampTop(keepOffTarget.top + keepOffTarget.height / 2 - bubble.height / 2),
    );
  }

  let best = { left: minLeft, top: minTop, ...score(minLeft, minTop) };
  for (const top of new Set(tops)) {
    for (const left of new Set(lefts)) {
      const s = score(left, top);
      if (s.cost < best.cost) best = { left, top, ...s };
    }
  }

  if (previous) {
    const stay = score(previous.left, previous.top);
    if (stay.cost <= best.cost + STAY_PX) {
      return {
        spot: 'stay', left: previous.left, top: previous.top, side: stay.side, cramped: stay.over > 0,
        under: under(previous.left, previous.top),
      };
    }
  }
  return {
    spot: target ? 'beside-target' : 'home',
    left: best.left,
    top: best.top,
    side: best.side,
    cramped: best.over > 0,
    under: under(best.left, best.top),
  };
}

/**
 * A phone-sized screen: short like a phone held sideways, or narrow like one
 * held upright. The bubble uses the head-only mascot there.
 */
export function isCompactViewport(width: number, height: number): boolean {
  return height <= 500 || width < 640;
}

/** Further than this sideways it is a hop across the table: he is simply there. */
const GLIDE_MAX_DX = 160;

/**
 * Where Tim starts from when he moves up or down (the battle zone opening or
 * closing under him), as an offset from where he is going. Null when there is
 * nothing to ease: he has not moved, or it is a hop across the table.
 *
 * `battleMoved`: the battle zone has opened or closed since the line before
 * this one began, so the zone is what sent him, and a hop across the table is eased
 * too. On a phone the zone can send him to the far side of the table, and
 * there he was gone from one spot and somewhere else in the same frame just
 * as the learner went to battle (the site owner, 2026-12-13: "baboony jumps
 * when you go to battle").
 */
export function timGlide(
  from: { x: number; y: number },
  to: { x: number; y: number },
  battleMoved = false,
): { x: number; y: number } | null {
  const x = from.x - to.x;
  const y = from.y - to.y;
  if ((!battleMoved && Math.abs(x) > GLIDE_MAX_DX) || Math.hypot(x, y) < 1) return null;
  return { x, y };
}
