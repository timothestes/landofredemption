// A card close up (CardCloseUp): where its parts are on the card, and where
// the card and BaboonyTim go on the table. Pure, so it is tested in node.

import type { CardPart } from '../lessons/types';
import type { Rect } from './tutorBubblePlacement';

/** A box on a lesson card's image, which is 500 x 700, and its corner radius. */
export interface CardArea extends Rect {
  radius: number;
}

/** The printed card itself: the image has a white margin all round it. */
export const CARD_FACE: CardArea = { left: 25, top: 25, width: 450, height: 650, radius: 29 };
/** The box in its top left corner, which stands a little way out of the card. */
export const CORNER_BOX: CardArea = { left: 23, top: 21, width: 113, height: 90, radius: 28 };

/**
 * Where each part is. Every lesson card has the same layout (the boxes below
 * were measured on Tola's, and hold a dragon and 12 / 12 as well as his cross
 * and 6 / 4).
 */
export const CARD_PARTS: Record<CardPart, CardArea> = {
  whole: CARD_FACE,
  icon: { left: 40, top: 47, width: 80, height: 60, radius: 8 },
  numbers: { left: 46, top: 22, width: 70, height: 24, radius: 6 },
  // The colour of the whole corner box, not of the card's border.
  brigade: CORNER_BOX,
  // Under the pill that names a class ("Judge"), down to where the verse's black begins.
  ability: { left: 52, top: 455, width: 396, height: 100, radius: 10 },
  // The verse and its reference.
  verse: { left: 52, top: 563, width: 396, height: 72, radius: 12 },
};

/** As tall as the table's own large card (CardReaderOverlay). */
const MAX_HEIGHT = 560;
/** A card's width for its height. */
const SHAPE = CARD_FACE.width / CARD_FACE.height;
/** Between the card and BaboonyTim. */
const GAP = 16;
/** The widest his box is. */
const BUBBLE_WIDTH = 500;

export interface CloseUpLayout {
  card: Rect;
  /** The room kept for BaboonyTim and his balloon: never over the card. */
  seat: Rect;
}

/**
 * The card as large as `area` allows with BaboonyTim beside it, the two
 * together in the middle. Where that would leave a small card (a screen held
 * upright) he sits under it. It depends on nothing but the room there is, so
 * the card and he both keep their places from line to line.
 */
export function layOutCloseUp(area: Rect, compact: boolean): CloseUpLayout {
  const edge = compact ? 8 : 16;
  const width = area.width - edge * 2;
  const height = area.height - edge * 2;
  // The narrowest box his longest line reads well in, and the tallest it makes him.
  const least = compact ? { width: 340, height: 100 } : { width: 400, height: 172 };

  const beside = Math.min(MAX_HEIGHT, height, (width - GAP - least.width) / SHAPE);
  const above = Math.min(MAX_HEIGHT, height - GAP - least.height, width / SHAPE);
  if (beside >= above) {
    const card = { width: beside * SHAPE, height: beside };
    const seatWidth = Math.min(BUBBLE_WIDTH, width - GAP - card.width);
    const left = area.left + (area.width - card.width - GAP - seatWidth) / 2;
    const top = area.top + (area.height - card.height) / 2;
    return {
      card: { left, top, ...card },
      seat: { left: left + card.width + GAP, top: top + (card.height - least.height) / 2, width: seatWidth, height: least.height },
    };
  }
  const card = { width: above * SHAPE, height: above };
  const seatWidth = Math.min(BUBBLE_WIDTH, width);
  const top = area.top + (area.height - card.height - GAP - least.height) / 2;
  return {
    card: { left: area.left + (area.width - card.width) / 2, top, ...card },
    seat: { left: area.left + (area.width - seatWidth) / 2, top: top + card.height + GAP, width: seatWidth, height: least.height },
  };
}
