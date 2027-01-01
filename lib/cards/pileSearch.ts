import { matchesDeckCard, type CardAbility, type DeckCardFields, type DeckCardMatch } from './cardAbilities';

/** The local player's own piles. A table's zone record fits. */
export type SearchPiles = { [zone: string]: readonly DeckCardFields[] | undefined };

type MenuItem = 'hidden' | { label: string; disabled: boolean };
type PileSearch = Extract<CardAbility, { type: 'search_deck' | 'search_reserve' | 'search_discard' }>;

const PILES = {
  search_deck: { zone: 'deck', name: 'deck' },
  search_reserve: { zone: 'reserve', name: 'Reserve' },
  search_discard: { zone: 'discard', name: 'discard pile' },
} as const;

const isWhereFound = (a: CardAbility): a is PileSearch => 'onlyWhereFound' in a && a.onlyWhereFound === true;

/**
 * The menu items of a card's `onlyWhereFound` searches, by ability index: one
 * for each pile that holds a card it looks for, naming what is there ("Search
 * discard pile for Blood of the Lamb…"). Copies in several piles give several
 * items, so the player picks the pile. A pile without the card it `needs` is
 * dimmed and says so. With nothing in any pile, one dimmed line says that.
 */
export function whereFoundItems(abilities: readonly CardAbility[], piles: SearchPiles): Map<number, MenuItem> {
  const items = new Map<number, MenuItem>();
  const searches = abilities.flatMap((ability, index) => (isWhereFound(ability) ? [{ ability, index }] : []));
  for (const { ability, index } of searches) {
    const { zone, name } = PILES[ability.type];
    const pile = piles[zone] ?? [];
    const holds = (match: DeckCardMatch[]) => pile.some((c) => matchesDeckCard(c, match));
    const found = ability.match.filter((m) => holds([m])).flatMap((m) => m.names ?? []);
    if (!found.length) {
      items.set(index, 'hidden');
      continue;
    }
    const label = `Search ${name} for ${found.join(' or ')}`;
    const needs = ability.type === 'search_discard' ? ability.needs : undefined;
    items.set(index, needs && !holds(needs.match)
      ? { label: `${label} (needs ${needs.target} there)`, disabled: true }
      : { label: `${label}…`, disabled: false });
  }
  if (searches.length && [...items.values()].every((i) => i === 'hidden')) {
    items.set(searches[0].index, { label: `No ${searches[0].ability.target} to search for`, disabled: true });
  }
  return items;
}
