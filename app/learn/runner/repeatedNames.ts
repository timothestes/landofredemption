// Cards that share a name. A lesson names every card by its seat and its
// name, and the dealt cards of a seat all have different names. Tokens do
// not: Harvest Time makes three Lost Soul tokens in each Land of Bondage, all
// called the same. So whoever reads the table for the lesson numbers them:
// the first made keeps the plain name, the next is "<name> #2", then "#3".
// Rows are made in id order (the game server's ids count up), so a card's
// number never changes while the lesson runs.

import type { Seat } from '../lessons/types';

/** The token Lost Soul the game server's `spawn_lost_soul` makes (testament NT). */
export const SOUL_TOKEN_NAME = 'Lost Soul Token "Harvest" [John 4:35]';

/** The table's own name for a card the lesson numbered. */
export function baseName(name: string): string {
  return name.replace(/ #\d+$/, '');
}

/** The rows, in the same order, with each repeated name in a seat numbered by id. */
export function numberRepeatedNames<T extends { id: string; homeSeat: Seat; name: string }>(cards: T[]): T[] {
  const byName = new Map<string, T[]>();
  for (const c of cards) {
    const key = `${c.homeSeat}:${c.name}`;
    byName.set(key, [...(byName.get(key) ?? []), c]);
  }
  const numbers = new Map<string, number>();
  for (const group of byName.values()) {
    if (group.length < 2) continue;
    [...group].sort((a, b) => Number(a.id) - Number(b.id)).forEach((c, i) => numbers.set(c.id, i + 1));
  }
  return cards.map((c) => {
    const n = numbers.get(c.id);
    return n && n > 1 ? { ...c, name: `${c.name} #${n}` } : c;
  });
}
