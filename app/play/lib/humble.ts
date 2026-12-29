import { every, holds, readConditions, type Table } from './conditions';
import { sentencesOf, type TableCard } from './tableCard';

/**
 * The "Humble" Lost Soul: "During battle, while opponent has more cards in hand
 * than you, your cards cannot be prevented by opponents' cards."
 *
 * REG 11.1: a card has "cannot be prevented" when it is played or not at all,
 * so what counts is `table` at that moment, after the card has left its hand. A
 * character is played whenever it enters battle, from Territory too (REG, Play).
 *
 * It is a modifier, not an ability, so negating it does nothing (REG 11.1,
 * Modifiers: "they cannot be targeted by interrupt, prevent or negate
 * effects"). It ends when the Lost Soul leaves the Land of Bondage (Duration).
 */
const HUMBLE = /^During battle, ((?:while|if) [^,]*), your cards cannot be prevented by opponents['’]? cards$/i;

/**
 * The "Humble" that keeps `source` from preventing `card`, if its player has
 * one. Not `sure` when a hand size is in doubt.
 */
export function humbleFor(card: TableCard, source: TableCard, table: Table): { card: TableCard; sure: boolean } | null {
  if (source.ownerId === card.ownerId) return null;
  for (const soul of table.others) {
    if (soul.zone !== 'land-of-bondage' || soul.ownerId !== card.ownerId || soul.faceDown || soul.isMeek) continue;
    const when = sentencesOf(soul.specialAbility).map((s) => HUMBLE.exec(s)?.[1]).find(Boolean);
    const met = when ? every(readConditions(when)!.map((c) => holds(c, soul, table))) : 'no';
    if (met !== 'no') return { card: soul, sure: met === 'yes' };
  }
  return null;
}
