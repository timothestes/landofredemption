import { sortByCardDefault } from "@/lib/cards/defaultSort";
import type { DeckCard } from "../types/deck";

/**
 * "Group by Set" for the deck builder, for pulling a deck out of a collection
 * that's filed by set: sets A to Z, and inside a set the print order the
 * collection page uses.
 */

function setNameOf(dc: DeckCard): string {
  return dc.card.officialSet || dc.card.set || "Unknown set";
}

// Print order first (card numbers where a set has them); the sort by set name
// is stable, so it keeps that order inside each set.
export function sortDeckCardsBySet(cards: DeckCard[]): DeckCard[] {
  return sortByCardDefault(cards, (dc) => dc.card).sort((a, b) => setNameOf(a).localeCompare(setNameOf(b)));
}

export function groupDeckCardsBySet(cards: DeckCard[]) {
  const groups: { set: string; cards: DeckCard[]; count: number }[] = [];
  for (const dc of sortDeckCardsBySet(cards)) {
    const set = setNameOf(dc);
    let group = groups[groups.length - 1];
    if (group?.set !== set) {
      group = { set, cards: [], count: 0 };
      groups.push(group);
    }
    group.cards.push(dc);
    group.count += dc.quantity;
  }
  return groups;
}
