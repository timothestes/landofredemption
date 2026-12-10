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

// Each set is sorted on its own, so it reads in full print order (card numbers
// where a set has them) whatever else is in the deck.
export function sortDeckCardsBySet(cards: DeckCard[]): DeckCard[] {
  const bySet = new Map<string, DeckCard[]>();
  for (const dc of cards) {
    const set = setNameOf(dc);
    const members = bySet.get(set);
    if (members === undefined) bySet.set(set, [dc]);
    else members.push(dc);
  }
  return [...bySet.keys()]
    .sort((a, b) => a.localeCompare(b))
    .flatMap((set) => sortByCardDefault(bySet.get(set)!, (dc) => dc.card));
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
