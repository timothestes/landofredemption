// Where Tim keeps his seat. Pure, so it is tested in node.
//
// An ordinary line is said beside the thing it points at, and he is simply
// there (placeTutorBubble). Twice he keeps the seat he has instead, and the
// ring and his arm do the pointing:
//
// - For a whole battle. He takes one seat as the battle zone opens, under the
//   zone and by the learner's hand, and stays in it until the zone has closed
//   (the site owner, 2026-12-16: "going to battle bumps baboony around").
// - For the line that follows the opponent's thinking. He has been in view
//   the whole time, so the line comes from where he sits.
//
// He gives a seat up only when something the learner needs is under him, and
// then takes the nearest clear one. With a whole figure his balloon may change
// sides for that: it is he who should not be seen to move.
//
// The seat is the middle of his own end of the box, not the box's corner: a
// line with more words makes a taller box, which then grows up and down round
// him and leaves him where he was.

import { placeTutorBubble, type BubblePlacement, type BubbleSide, type Rect } from './tutorBubblePlacement';

export interface Seat {
  x: number;
  y: number;
  /** The end of the box he is at. */
  side: BubbleSide;
}

interface Size {
  width: number;
  height: number;
}

/** Where he sits in a box. */
export function seatIn(box: Rect, side: BubbleSide, timWidth: number): Seat {
  return {
    x: side === 'left' ? box.left + timWidth / 2 : box.left + box.width - timWidth / 2,
    y: box.top + box.height / 2,
    side,
  };
}

/** The box of this size that has him in that seat. */
export function boxAtSeat(seat: Seat, size: Size, timWidth: number): Rect {
  return {
    left: Math.round(seat.side === 'left' ? seat.x - timWidth / 2 : seat.x + timWidth / 2 - size.width),
    top: Math.round(seat.y - size.height / 2),
    ...size,
  };
}

export interface SeatInput {
  /** The area the box may use: the table, below the turn bar. */
  bounds: Rect;
  /** This line's box, as measured. */
  size: Size;
  timWidth: number;
  /** Where he is sitting. Null: he has no seat for this battle yet. */
  seat: Seat | null;
  /** For a first seat in a battle: the strip under the zone, down to the learner's hand. */
  room?: Rect | null;
  /** On a phone his head is always at the left end, and he sits at the right of `room`. */
  compact: boolean;
  /** What he points at, and the rest he never covers (see placeTutorBubble). */
  target: Rect | null;
  avoid: Rect[];
  /**
   * Cards lying on the learner's side that the line has no use for. The first
   * seat of a battle is clear of them when it can be, and late in a long
   * lesson it cannot: he covers one of them sooner than he sits up on the
   * opponent's side. Never a reason to leave a seat, and when he has to leave
   * one, he goes no further for them.
   */
  idle?: Rect[];
  /** The ways a card may be dragged: a new seat leaves one clear when it can. Never a reason to leave a seat. */
  ways?: Rect[][][];
  /**
   * The boxes a new seat may be for, best first: the widths the box can be
   * drawn at, each with how tall the lines to come may make it, and then the
   * heights that will do in `room` when there is no more to be had (as many
   * for each width). On a phone the first that covers nothing needed is
   * taken, whatever idle card is under it: in a narrower one a long line has
   * too many rows for the strip. That is little taller than the box, and he
   * sits in the middle of it.
   */
  shapes: Array<{ width: number; heights: number[] }>;
  margin?: number;
  clearance?: number;
  /** How much was under him when he took this seat for this line: more than this moves him. Default 0. */
  held?: number | null;
}

export interface SeatPlacement extends BubblePlacement {
  seat: Seat;
  /** The width the box is drawn at. Null when he kept his seat: as it was. */
  width: number | null;
}

/** A thing has to come this far under the box before he gives way: further than one Artifact of a pile shows from under the next. */
const GIVE_PX = 10;
/** A new seat is clear of everything but for this much, for what is measured a pixel off. */
const CLEAR_PX = 2;

function overlapArea(a: Rect, b: Rect, inset: number): number {
  const w = Math.min(a.left + a.width, b.left + b.width - inset) - Math.max(a.left, b.left + inset);
  const h = Math.min(a.top + a.height, b.top + b.height - inset) - Math.max(a.top, b.top + inset);
  return w > 0 && h > 0 ? w * h : 0;
}

/** Leaving a seat, he goes this much further to keep his balloon on the side it is... */
const SIDE_PX = 40;
/** ...and this much further for a box of the first width, not the next. */
const WIDTH_PX = 60;

/** On a desktop, how far along the strip under the battle zone his box begins, as a share of it. */
const HOME_FROM_LEFT = 0.2;

/**
 * Where the box would be in `room` with nothing in the way: against the hand,
 * with his `tallest` box in mind also when a lower one is being tried.
 */
function homeIn(room: Rect, shape: Size, tallest: number, compact: boolean): { left: number; top: number } {
  const top = room.top + room.height - (tallest + shape.height) / 2;
  // With a mouse a card is dragged up into the learner's half of the zone,
  // the right one, so he sits more under the other half, past the first few
  // cards of the rows on this side. On a phone a card is tapped, not dragged,
  // and the bar of places it may go has its buttons at the left: he sits at
  // the right, clear of them and of both rows of cards.
  return compact
    ? { left: room.left + room.width - shape.width, top }
    : { left: room.left + room.width * HOME_FROM_LEFT, top };
}

export function placeSeat(input: SeatInput): SeatPlacement {
  const { bounds, size, timWidth, seat, room, compact, target, avoid, shapes } = input;
  const firm = target ? [target] : [];
  const idle = seat ? [] : input.idle ?? [];
  const under = (box: Rect, inset = GIVE_PX) => [...firm, ...avoid].reduce((sum, rect) => sum + overlapArea(box, rect, inset), 0);
  const inside = (box: Rect) =>
    box.left >= bounds.left && box.top >= bounds.top &&
    box.left + box.width <= bounds.left + bounds.width && box.top + box.height <= bounds.top + bounds.height;
  const at = (s: Seat, width: number | null, spot: BubblePlacement['spot']): SeatPlacement => {
    const box = boxAtSeat(s, { width: compact ? size.width : width ?? size.width, height: size.height }, timWidth);
    const over = under(box);
    return { seat: s, width, spot, left: box.left, top: box.top, side: s.side, cramped: over > 0, under: over };
  };

  if (seat) {
    const here = at(seat, null, 'stay');
    const box: Rect = { left: here.left, top: here.top, ...size };
    if (inside(box) && here.under <= (input.held ?? 0)) return here;
  }

  let best: { seat: Seat; width: number; over: number; cost: number; spot: BubblePlacement['spot'] } | null = null;
  const sides: BubbleSide[] = !seat || compact ? ['left'] : seat.side === 'left' ? ['left', 'right'] : ['right', 'left'];
  // Under the battle zone first; anywhere on the table when that has no room.
  // On a phone, when he has to leave his seat, the strip runs on past the
  // zone, over the piles, to the edge of the table.
  const [{ heights }] = shapes;
  const strip = room && compact
    ? {
        left: room.left,
        top: room.top + (room.height - heights[0]) / 2,
        width: seat ? bounds.left + bounds.width - room.left : room.width,
        height: heights[0],
      }
    : room;
  const tries: Array<{ within?: Rect; nth: number; clearance?: number }> = [
    ...(strip ? heights.map((_, nth) => ({ within: strip, nth, clearance: nth > 0 || compact ? 0 : input.clearance })) : []),
    ...heights.map((_, nth) => ({ nth, clearance: input.clearance })),
  ];
  for (const { within, nth, clearance } of tries) {
    if (best?.over === 0) break;
    for (const [i, { width, heights }] of shapes.entries()) {
      const shape = { width, height: heights[nth] };
      for (const end of sides) {
        const p = placeTutorBubble({
          bounds,
          bubble: shape,
          target: null,
          avoid,
          firm,
          idle,
          ways: input.ways,
          margin: input.margin,
          clearance,
          ...(within ? { within } : {}),
          // Nearest to where he is, or to where he would sit with nothing in the way.
          previous: seat ? boxAtSeat({ ...seat, side: end }, shape, timWidth) : room ? homeIn(room, shape, heights[0], compact) : null,
        });
        const box: Rect = { left: p.left, top: p.top, ...shape };
        const middle = room ? room.left + room.width / 2 : bounds.left + bounds.width / 2;
        const side: BubbleSide = seat || compact ? end : box.left + box.width / 2 < middle ? 'right' : 'left';
        const sits = seatIn(box, side, timWidth);
        const over = under(box, CLEAR_PX);
        // Of the places that cover nothing needed: on a phone the widest box,
        // then for a first seat the one over the least of the idle cards, and
        // for a new one the one that moves him least.
        const cost = compact ? i
          : seat ? Math.hypot(sits.x - seat.x, sits.y - seat.y) + (side === seat.side ? 0 : SIDE_PX) + i * WIDTH_PX
          : idle.reduce((sum, rect) => sum + overlapArea(box, rect, GIVE_PX), 0);
        if (best && (over > best.over || (over === best.over && cost >= best.cost))) continue;
        best = { seat: sits, width: shape.width, over, cost, spot: p.spot };
      }
    }
  }
  return best ? at(best.seat, best.width, best.spot) : at(seat ?? { x: 0, y: 0, side: 'left' }, null, 'stay');
}
