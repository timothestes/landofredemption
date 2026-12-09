import type { LessonCard, LessonSeat } from '../lessons/types';

/**
 * Every card a seat brings to the table: the deck in dealt order, then the
 * Reserve. For a look-up of a card's type or numbers, or of whether it was
 * dealt. The deck's own order (what is drawn next) is `seat.deck` alone.
 */
export function seatCards(seat: LessonSeat): LessonCard[] {
  return seat.reserve ? [...seat.deck, ...seat.reserve] : seat.deck;
}
