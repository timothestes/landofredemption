// How something outside the play canvas asks where things are on it.
//
// The canvas owns the layout, the camera (touch pan and zoom) and the card
// nodes, so an overlay that rings a card or a zone cannot work them out
// itself. MultiplayerCanvas hands one of these to its `onLessonHandle` prop
// once it has mounted, and null when it unmounts.

import type { LessonSeat } from './lessonGate';

/** A rectangle in page coordinates (CSS px from the top-left of the
 *  document), the same space as `getBoundingClientRect()` plus the page's
 *  scroll offset. The play page does not scroll, so these are also viewport
 *  coordinates there. */
export interface LessonRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** How a card lies: its middle in page coordinates, its width as drawn, and how far it is turned, in degrees. */
export interface CardPose {
  x: number;
  y: number;
  width: number;
  angle: number;
}

/** Where Organize puts the cards of a Territory. Attached cards are not
 *  listed: they are drawn from the card they are attached to. */
export interface TerritoryLayout {
  /** Paint order, bottom-most card first. */
  orderedIds: string[];
  /** Owner-local, 0 to 1, as strings: what the reducers take. */
  positions: Record<string, { posX: string; posY: string }>;
}

export interface LessonCanvasHandle {
  /**
   * Where a card is drawn right now, or null when it has no node on the
   * canvas (a card inside a face-down pile, or a card that has left the
   * table). For a card in a pile, ask for the pile's zone instead.
   */
  getCardRect: (cardInstanceId: string | bigint) => LessonRect | null;
  /** The same card's middle, width and turn, for something that has to lie exactly over it. Null as above. */
  getCardPose: (cardInstanceId: string | bigint) => CardPose | null;
  /** A tossed card slams down on this one, which gives way and springs back. `dir` is the way it came, `power` 0 to 1. */
  strikeCard?: (cardInstanceId: string | bigint, dir: { x: number; y: number }, power: number) => void;
  /**
   * Where the player has just let go of a card they dragged. Only while the
   * table handles that drop, so ask from the reducer call or refusal it leads
   * to: by then the card itself is off the table or back where it was.
   */
  getDropPose: (cardInstanceId: string | bigint) => CardPose | null;
  /**
   * Where a zone is. Zones: 'hand', 'territory', 'land-of-bondage',
   * 'land-of-redemption', 'deck', 'discard', 'reserve', 'banish', 'battle'.
   * `seat` is the seat whose zone it is, and is ignored for 'battle' (one
   * shared band). The battle rect is where the band is, or will be once it
   * opens. 'resting-land-of-bondage' is where the learner's Land of Bondage
   * is while no battle is open, whatever the seat. Null for a zone the table
   * does not have. `zoomed` false: where it is while the whole board is in
   * view, however a phone is zoomed or panned now.
   */
  getZoneRect: (zone: string, seat: LessonSeat, zoomed?: boolean) => LessonRect | null;
  /**
   * Where a pile's card is drawn in its cell ('deck', 'discard', 'reserve'):
   * the card, not the whole cell `getZoneRect` gives. The place is kept while
   * the pile is empty. Null before the pile has been drawn.
   */
  getPileCardRect: (zone: string, seat: LessonSeat) => LessonRect | null;
  /**
   * Where the two totals at the foot of the battle zone are (each side's
   * strength / toughness added up), as one rect around both. Null while no
   * battle is open or no card is in it yet, when the totals are not drawn.
   */
  getBattleTotalsRect: () => LessonRect | null;
  /**
   * Where the words of the line along the top of the battle zone are (the
   * one that says who has the initiative): a rect around the words, not the
   * whole width of the bar they sit on. Null while no battle is open.
   */
  getBattleBannerRect: () => LessonRect | null;
  /** A card's width as a fraction of the battle zone's width: the `cardRelW`
   *  the table gives `battleSideOf`. 0 until the canvas has been laid out. */
  getBattleCardRelWidth: () => number;
  /** A card's height as drawn, as a fraction of the battle zone's height. 0 until the canvas has been laid out. */
  getBattleCardRelHeight: () => number;
  /**
   * Where the Organize button would put `seat`'s Territory cards, as things
   * stand now. Dominants are left out: in a lesson one lies there only until
   * it is discarded. Null before the canvas is laid out, or with nothing to
   * lay out.
   */
  getTerritoryLayout: (seat: LessonSeat) => TerritoryLayout | null;
  /**
   * Touch only (no effect with a mouse, where the board cannot be panned):
   * put the camera back on its default framing, the one a double-tap on bare
   * board gives. On a phone held sideways that is the whole board, so a rect
   * that was off screen comes back on. Rects change; listeners are told.
   */
  showWholeBoard: () => void;
  /**
   * Call `listener` whenever rects may have changed: a resize, a touch pan
   * or zoom, the battle zone opening or closing, cards moving, a card being
   * dragged. Calls are batched to one per animation frame, and one more
   * follows after the table's short glide animations settle. Returns the
   * unsubscribe function.
   */
  subscribe: (listener: () => void) => () => void;
}
