import { every, holds, readConditions, type Table } from './conditions';
import { sentencesOf, type Answer, type TableCard } from './tableCard';

/**
 * The "Humble" Lost Soul: "During battle, while opponent has more cards in hand
 * than you, your cards cannot be prevented by opponents' cards."
 *
 * REG 11.1: a card has "cannot be prevented" when it is played or not at all,
 * so what counts is the hands at that moment, after the card has left its own.
 */
const HUMBLE = /^During battle, ((?:while|if) [^,]*), your cards cannot be prevented by opponents['’]? cards$/i;

/** "Negate Lost Souls", alone or in a list; not a chosen one ("negate a Lost Soul"). */
const NEGATES_SOULS = /^(.*?)\bnegates? (?!an? |up to |and )[^.]*?\b(?:Lost Souls\b|Lost Soul cards|neutral cards(?! in battle))/i;

/** What comes before "negate Lost Souls" on a card, and the rest of that sentence; null when it does not say it. */
function readNegate(card: TableCard): { when: string; what: string } | null {
  for (const printed of sentencesOf(card.specialAbility)) {
    const sentence = printed.replace(/^\/? ?[A-Z]+: ?/, '');
    const found = NEGATES_SOULS.exec(sentence);
    if (found) return { when: found[1].trim(), what: sentence.slice(found[1].length) };
  }
  return null;
}
export const negatesLostSouls = (card: TableCard) => readNegate(card) !== null;

/** Does `card` negate `soul` right now? */
function negating(card: TableCard, soul: TableCard, table: Table): Answer {
  const negate = card.isMeek ? null : readNegate(card);
  if (!negate || (/\bopponent/i.test(negate.what) && card.ownerId === soul.ownerId)) return 'no';
  // James 4:6 is N.T., and the card names Proverbs 3:34 beside it.
  if (/\bOT Lost Souls/.test(negate.what)) return 'maybe';
  const { when } = negate;
  if (when === '' || /^(place in territory:|while in battle,|beginning in the phase after .*,)$/i.test(when)) return 'yes';
  const conditions = readConditions(when.replace(/^Place in territory: /i, ''));
  return conditions ? every(conditions.map((c) => holds(c, card, table))) : 'maybe';
}

/** An Artifact, Fortress or Lost Soul works from where it lies; a character does nothing in Territory. */
const worksOutside = (card: TableCard) =>
  !card.faceDown && ['territory', 'land-of-bondage'].includes(card.zone) && !/^(hero|evil character|ge|ee)$/i.test(card.type.trim());

/**
 * The "Humble" that keeps `source` from preventing `card`, if its player has
 * one. Not `sure` when something may have negated it, or a hand size is in doubt.
 */
export function humbleFor(
  card: TableCard,
  source: TableCard,
  table: Table,
  playedNegators: readonly TableCard[],
  works: (c: TableCard) => boolean,
): { card: TableCard; sure: boolean } | null {
  if (source.ownerId === card.ownerId) return null;
  let unsure: TableCard | null = null;
  for (const soul of table.others) {
    if (soul.zone !== 'land-of-bondage' || soul.ownerId !== card.ownerId || soul.faceDown || soul.isMeek) continue;
    const when = sentencesOf(soul.specialAbility).map((s) => HUMBLE.exec(s)?.[1]).find(Boolean);
    if (!when || !works(soul)) continue;
    const negators = [...playedNegators, ...table.others.filter(worksOutside)].filter((c) => c.id !== soul.id && works(c)).map((c) => negating(c, soul, table));
    if (negators.includes('yes')) continue;
    const met = every(readConditions(when)!.map((c) => holds(c, soul, table)));
    if (met === 'yes' && !negators.includes('maybe')) return { card: soul, sure: true };
    if (met !== 'no') unsure = soul;
  }
  return unsure && { card: unsure, sure: false };
}
