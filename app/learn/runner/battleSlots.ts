// Where a card goes in the battle zone. Pure numbers: positions are the card
// owner's own coordinates (0 to 1 across the battle zone, the left edge of the
// card), in which every seat plays into the right half. So one rule serves
// both seats, and the table draws the opponent's side as the mirror image of
// the learner's.
//
// The rule (the site owner's review, 2026-11-28):
//
// Characters on a side stand in one row, all at one height. The first is
// nearest the middle, clear of the totals at the foot of the zone; each next
// one is beside the last, further out, with a small gap between them.
//
// An enhancement goes ON its character, at the character's height, a third of
// a card further out; a second one a third further again. The table draws the
// card moved last on top, so an enhancement covers the outer two thirds of
// its character and leaves the inner third showing. That third holds the
// character's corner box (its icon and numbers) on both sides of the table:
// the learner's cards are upright with the box top left, the opponent's are
// upside down with it bottom right, and in both cases that is the edge
// towards the middle.
//
// A weapon attached to a warrior is not placed here: the table tucks it in
// behind him by itself.

import type { TablePos } from './opponentDriver';

/** The first place: far enough from the middle to clear the side's total. */
const FIRST_SLOT_X = 0.6;
/**
 * The row's height. On a desktop the battle zone is about a card and two
 * thirds tall, and this puts the row in the middle of it: below the banner
 * along the top (which is drawn over the cards, and at 0.05 covered the
 * numbers in every corner box), above the totals, and level with the other
 * side's row, which the table mirrors. A weapon tucked behind its warrior
 * shows whole there too. Where the zone is barely a card tall (a phone) the
 * table keeps the card inside it, whatever this says.
 */
const SLOT_Y = 0.2;
/** The gap between two characters side by side, as a fraction of a card's width. */
const CHARACTER_GAP = 0.1;
/** How far along the row each enhancement is from the card under it, as a fraction of a card's width. */
const ENHANCEMENT_SHIFT = 1 / 3;
/** No place starts further out than this (the same bound as `onOwnHalf`). */
const LAST_SLOT_MAX_X = 0.93;
/** A card's width when the table has not said (the layout is not known yet). */
const DEFAULT_CARD_REL_W = 0.08;
/** Its height, likewise. */
const DEFAULT_CARD_REL_H = 0.65;
/** A card counts as stacked when it hides more than half of another. */
const STACKED_AT = 0.5;
/** Two positions this close are the same place (positions are sent to four places). */
const SAME_PLACE = 0.0006;
const EPSILON = 1e-9;

const widthOf = (cardRelW: number) => (cardRelW > 0 ? cardRelW : DEFAULT_CARD_REL_W);
const maxXOf = (width: number) => Math.min(LAST_SLOT_MAX_X, 1 - width);
// Positions travel to the game server as strings; four places is under a pixel.
const round = (x: number) => Math.round(x * 10_000) / 10_000;

/**
 * The same place seen from the other seat: each seat's coordinates run the
 * other way, across the zone and down it. A Hero borrowed by a band lies on
 * the other seat's half, but its position stays in its owner's coordinates.
 */
export function acrossTheTable(pos: TablePos, cardRelW: number, cardRelH: number): TablePos {
  return { x: round(1 - pos.x - widthOf(cardRelW)), y: round(1 - pos.y - (cardRelH > 0 ? cardRelH : DEFAULT_CARD_REL_H)) };
}

/** A card on one side of the battle that has a place of its own (not a weapon attached to a warrior). */
export interface BattleRowCard {
  id: string;
  x: number;
  y: number;
  /** A Hero or an Evil Character; anything else is played on one. */
  character: boolean;
}

/**
 * The place for a character joining a side: the first free one in the row,
 * counting out from the middle. `occupied` is the position of every card that
 * side already has in battle, enhancements included, so a character never
 * lands under the cards played on its neighbour. `cardRelW` is a card's width
 * as a fraction of the zone's (0 when not known).
 *
 * When the row is full the card goes half over a neighbour, and when even
 * that is used up, on the outermost place: a side that full overlaps
 * whatever is done.
 */
export function freeBattleSlot(occupied: readonly number[], cardRelW: number): TablePos {
  const width = widthOf(cardRelW);
  const step = width * (1 + CHARACTER_GAP);
  const maxX = maxXOf(width);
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
 * The character a card set down at `x` was played on: the one it is nearest
 * to. With no `x` (the card is not in battle yet) it is the first character,
 * the one nearest the middle. Null when the side has no character.
 */
export function characterUnder(x: number | null, row: readonly BattleRowCard[]): BattleRowCard | null {
  const characters = row.filter((c) => c.character).sort((a, b) => a.x - b.x);
  if (characters.length === 0) return null;
  if (x === null) return characters[0];
  return characters.reduce((best, c) => (Math.abs(c.x - x) < Math.abs(best.x - x) ? c : best));
}

/**
 * The place for an enhancement played on `host`: at its height, a third of a
 * card further out, or a third beyond the last card already lying on it.
 * `others` is every other card on the side.
 */
export function enhancementPlace(host: BattleRowCard, others: readonly BattleRowCard[], cardRelW: number): TablePos {
  const width = widthOf(cardRelW);
  const shift = width * ENHANCEMENT_SHIFT;
  const maxX = maxXOf(width);
  for (let n = 1; ; n++) {
    const x = host.x + n * shift;
    // The edge of the zone: the card stops there, on whatever is there.
    if (x >= maxX - EPSILON) return { x: round(maxX), y: host.y };
    const taken = others.some((o) => o.id !== host.id && Math.abs(o.x - x) < shift / 2);
    if (!taken) return { x: round(x), y: host.y };
  }
}

/**
 * Whether a card at `pos` lies on the character at `host` the way
 * `enhancementPlace` puts it: at the character's height, a whole number of
 * thirds further out (or stopped at the edge of the zone).
 */
export function liesOn(pos: TablePos, host: TablePos, cardRelW: number): boolean {
  if (Math.abs(pos.y - host.y) > SAME_PLACE) return false;
  const width = widthOf(cardRelW);
  const shift = width * ENHANCEMENT_SHIFT;
  const steps = Math.round((pos.x - host.x) / shift);
  if (steps >= 1 && Math.abs(host.x + steps * shift - pos.x) <= SAME_PLACE) return true;
  return Math.abs(pos.x - round(maxXOf(width))) <= SAME_PLACE;
}

/** Whether a card at `pos` already lies on one of the side's characters (see `liesOn`). */
export function isOnACharacter(pos: TablePos, row: readonly BattleRowCard[], cardRelW: number): boolean {
  return row.some((c) => c.character && liesOn(pos, c, cardRelW));
}

/**
 * Whether a card stands at the row's height: a character the lesson already
 * put in the row, rather than one the learner let go of somewhere.
 */
export function isInRow(pos: TablePos): boolean {
  return Math.abs(pos.y - SLOT_Y) <= SAME_PLACE;
}

/** Whether two positions are the same place on the table. */
export function isSamePlace(a: TablePos, b: TablePos): boolean {
  return Math.abs(a.x - b.x) <= SAME_PLACE && Math.abs(a.y - b.y) <= SAME_PLACE;
}

/** Whether a card at `x` hides more than half of one of `others` (or is hidden by it). */
export function isStackedInBattle(x: number, others: readonly number[], cardRelW: number): boolean {
  const width = widthOf(cardRelW);
  return others.some((o) => Math.abs(o - x) < width * STACKED_AT);
}
