// The note "Paralyzed" is drawn as a padlock on the card, which is also greyed
// a little, instead of the note pill (GameCardNode). Where the padlock goes
// and how big it is. Pure, so it is tested in node.
//
// To have a stamp like "Negated" instead: add 'PARALYZED' to STAMP_WORDS (and
// NoteStampWord) in negatedStamp.ts. A stamped note never gets the padlock.

import { noteStampWord } from './negatedStamp';

/** True for the note the card menus set with "Paralyzed", however it was typed, unless it is stamped. */
export function hasParalyzedBadge(note: string | null | undefined): boolean {
  return (note ?? '').trim().toUpperCase() === 'PARALYZED' && noteStampWord(note) === null;
}

/** On a card too small for the usual badge it stops shrinking. */
const MIN_RADIUS_PX = 10;

export interface ParalyzedBadgeLayout {
  /** The badge's middle, in the card's own units. */
  x: number;
  y: number;
  radius: number;
}

/**
 * The badge on the lower right corner of the card's picture, clear of the name
 * and the numbers. It sits a little below the card's middle on purpose: with a
 * battle open on a phone, the battle zone covers the half of a territory card
 * nearer to it, which is its top half on both sides of the table.
 */
export function paralyzedBadgeLayout(cardWidth: number, cardHeight: number): ParalyzedBadgeLayout {
  const radius = Math.max(MIN_RADIUS_PX, cardWidth * 0.17);
  return { x: cardWidth * 0.97 - radius, y: cardHeight * 0.64, radius };
}
