import type { Lesson, LessonCard, LessonSeat } from '../lessons/types';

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

/** The gate's menu item for "Search Reserve" (see `Lesson.reserveSearchCard`). */
export const SEARCH_RESERVE = 'search-reserve';

/**
 * The card menus that open the learner's Reserve window: the lesson's
 * `reserveSearchCard`, while it is in the learner's territory. Each goes into
 * the gate's `menus`, on every step, beside the step's own. None in a lesson
 * without one, or with no Reserve dealt to the learner.
 */
export function reserveSearchMenus(
  lesson: Pick<Lesson, 'learnerSeat' | 'seats' | 'reserveSearchCard'>,
  cards: readonly { id: string; name: string; ownerSeat: 0 | 1; zone: string }[],
): { cardId: string; items: readonly string[] }[] {
  const name = lesson.reserveSearchCard;
  if (!name || !learnerHasReserve(lesson)) return [];
  return cards
    .filter((c) => c.name === name && c.ownerSeat === lesson.learnerSeat && c.zone === 'territory')
    .map((c) => ({ cardId: c.id, items: [SEARCH_RESERVE] }));
}
