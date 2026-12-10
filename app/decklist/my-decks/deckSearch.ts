export interface DeckCardSummary {
  name: string;
  quantity: number;
}

/** One or two letters are in nearly every deck, so they only search deck names. */
const MIN_CARD_QUERY = 3;

const normalize = (text: string) => text.toLowerCase().replace(/[‘’]/g, "'").trim();

/** The cards in a deck by name, main and reserve together. */
export function summarizeDeckCards(
  rows: { card_name: string; quantity: number; zone: string }[],
): DeckCardSummary[] {
  const totals = new Map<string, number>();
  for (const row of rows) {
    if (row.zone === "maybeboard") continue;
    totals.set(row.card_name, (totals.get(row.card_name) ?? 0) + row.quantity);
  }
  return Array.from(totals, ([name, quantity]) => ({ name, quantity }));
}

/** Whether a search finds this deck, and which of its cards the search hit. */
export function matchDeck(
  deck: { name: string; cards?: DeckCardSummary[] },
  query: string,
): { matches: boolean; cards: DeckCardSummary[] } {
  const q = normalize(query);
  const cards =
    q.length >= MIN_CARD_QUERY ? (deck.cards ?? []).filter((c) => normalize(c.name).includes(q)) : [];
  return { matches: cards.length > 0 || normalize(deck.name).includes(q), cards };
}
