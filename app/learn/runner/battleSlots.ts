// Where a card goes when it is put into battle, so that no card lands on top
// of another. Pure numbers: positions are the card owner's own coordinates
// (0 to 1 across the battle zone, the left edge of the card), in which every
// seat plays into the right half.
//
// A side's cards run in a row from near the middle outwards. The first place
// is clear of the totals at the foot of the zone. Every other place is just
// outside a card that is already there (a card's width and a small gap
// further out), wherever that card was put: a learner sets a card down by
// hand, anywhere. A new card takes the place nearest the middle that
// overlaps nothing.

import type { TablePos } from './opponentDriver';

/** The first place: far enough from the middle to clear the side's total. */
const FIRST_SLOT_X = 0.6;
const SLOT_Y = 0.05;
/** The gap between two cards side by side, as a fraction of the battle zone's width. */
const SLOT_GAP = 0.012;
/** No place starts further out than this (the same bound as `onOwnHalf`). */
const LAST_SLOT_MAX_X = 0.93;
/** A card's width when the table has not said (the layout is not known yet). */
const DEFAULT_CARD_REL_W = 0.08;
/** A card counts as stacked when it hides more than half of another. */
const STACKED_AT = 0.5;
const EPSILON = 1e-9;

const widthOf = (cardRelW: number) => (cardRelW > 0 ? cardRelW : DEFAULT_CARD_REL_W);
// Positions travel to the game server as strings; four places is under a pixel.
const round = (x: number) => Math.round(x * 10_000) / 10_000;

/**
 * The first free place on a side of the battle zone. `occupied` is the
 * position of every card that side already has in battle; `cardRelW` is a
 * card's width as a fraction of the zone's (0 when not known).
 *
 * When the row is full the card goes half over a neighbour, and when even
 * that is used up, on the outermost place: a side that full overlaps
 * whatever is done.
 */
export function freeBattleSlot(occupied: readonly number[], cardRelW: number): TablePos {
  const width = widthOf(cardRelW);
  const step = width + SLOT_GAP;
  const maxX = Math.min(LAST_SLOT_MAX_X, 1 - width);
  // Whole places first (nothing overlapped), then half over a neighbour.
  for (const [reach, clearance] of [[step, width], [step / 2, step * 0.45]] as const) {
    const places = [FIRST_SLOT_X + (reach === step ? 0 : reach), ...occupied.map((o) => o + reach)]
      .filter((x) => x >= FIRST_SLOT_X - EPSILON && x <= maxX + EPSILON)
      .sort((a, b) => a - b);
    const free = places.find((x) => occupied.every((o) => Math.abs(o - x) >= clearance - EPSILON));
    if (free !== undefined) return { x: round(free), y: SLOT_Y };
  }
  return { x: round(maxX), y: SLOT_Y };
}

/**
 * Whether a card at `x` covers any part of one of `others`. The battle zone
 * is less than two cards tall, so two cards that overlap across it overlap,
 * whatever their heights: a card set down on another's corner counts.
 */
export function overlapsInBattle(x: number, others: readonly number[], cardRelW: number): boolean {
  const width = widthOf(cardRelW);
  return others.some((o) => Math.abs(o - x) < width - EPSILON);
}

/** Whether a card at `x` hides more than half of one of `others` (or is hidden by it). */
export function isStackedInBattle(x: number, others: readonly number[], cardRelW: number): boolean {
  const width = widthOf(cardRelW);
  return others.some((o) => Math.abs(o - x) < width * STACKED_AT);
}
