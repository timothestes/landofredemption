// How big the stamp over a card with a note is, and where it sits. Pure, so
// it is tested in node.

import type { Rect } from './tutorBubblePlacement';

/** The plate is a little wider than the card, so a long word still has room. */
const PLATE_OVERHANG = 0.08;
/** The plate's middle, down the card: over the picture, clear of the name and the numbers. */
const PLATE_CENTRE_Y = 0.46;
/** A bold capital with its letter-spacing, as a fraction of the font size. */
const GLYPH_WIDTH_EM = 0.74;
/** Space inside the plate's border, each side, in font sizes. */
const PLATE_PAD_EM = 0.45;
const MIN_FONT_PX = 8;
/** A short word on a big card stops growing here. */
const MAX_FONT_OF_CARD_WIDTH = 0.3;
/** The plate never grows past this, however long the note: the rest is cut off. */
const MAX_PLATE_OF_CARD_WIDTH = 1.6;

/** A card to stamp: its row id and the note on it, which is the stamp's word. */
export interface StampedCard {
  id: string;
  note: string;
}

/** The cards of a table that get a stamp: every one with a note. A cleared note ('') is no note. */
export function cardsToStamp(cards: ReadonlyArray<{ id: string; note: string }>): StampedCard[] {
  return cards.filter((c) => c.note !== '').map((c) => ({ id: c.id, note: c.note }));
}

export interface StampLayout {
  /** The plate's box before it is tilted, in the same coordinates as the card's rect. */
  left: number;
  top: number;
  width: number;
  height: number;
  fontSize: number;
}

/**
 * The stamp for a note of `text` over a card drawn at `card`. The letters are
 * as large as will fit the plate on one line: seven letters ("NEGATED") come
 * out about 11px on a phone's 59px card, nine ("PREVENTED") about 9px and
 * eleven ("INTERRUPTED") 8px, the smallest. A word too long for the plate at
 * that size gets a wider plate, up to a limit.
 */
export function stampLayout(card: Rect, text: string): StampLayout {
  const usual = card.width * (1 + PLATE_OVERHANG * 2);
  const letters = Math.max(1, text.length);
  const emsWide = letters * GLYPH_WIDTH_EM + PLATE_PAD_EM * 2;
  const fontSize = Math.max(MIN_FONT_PX, Math.min(usual / emsWide, card.width * MAX_FONT_OF_CARD_WIDTH));
  // A long word on a small card is at the smallest letters already: the plate
  // grows to hold it instead (a desktop's cards are narrower than a phone's).
  const width = Math.min(Math.max(usual, fontSize * emsWide), card.width * MAX_PLATE_OF_CARD_WIDTH);
  const height = fontSize * 1.7;
  return {
    left: card.left + card.width / 2 - width / 2,
    top: card.top + card.height * PLATE_CENTRE_Y - height / 2,
    width,
    height,
    fontSize,
  };
}
