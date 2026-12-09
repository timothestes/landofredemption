import type { LessonCard, LessonSeat } from '../lessons/types';

/**
 * Every card a seat brings to the table: the deck in dealt order, then the
 * Reserve. For a look-up of a card's type or numbers, or of whether it was
 * dealt. The deck's own order (what is drawn next) is `seat.deck` alone.
 */
export function seatCards(seat: LessonSeat): LessonCard[] {
  return seat.reserve ? [...seat.deck, ...seat.reserve] : seat.deck;
}

/**
 * Whether the learner's seat is dealt a Reserve. The lesson data says so, not
 * the live table, which loses the fact once the Reserve has been emptied. The
 * table opens the learner's own Reserve window only in such a lesson.
 */
export function learnerHasReserve(lesson: { learnerSeat: 0 | 1; seats: readonly LessonSeat[] }): boolean {
  return (lesson.seats[lesson.learnerSeat]?.reserve?.length ?? 0) > 0;
}
