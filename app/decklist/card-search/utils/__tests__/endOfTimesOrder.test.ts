import { describe, expect, it } from "vitest";
import { ALL_CARDS } from "../../data/cardIndex";
import type { Card } from "../../utils";
import type { DeckCard } from "../../types/deck";
import { compareCardsDefault, compareCardsEndOfTimes, sortCardsDefault } from "@/lib/cards/defaultSort";
import { groupDeckCardsBySet } from "../setGroups";

// End of Times now carries its printed numbers. They must not move a single
// card: 1-148 agree with the set's hand-written rules, and L1-L4 stay mixed in
// by type (Tim, 11/30), so the deck builder reads exactly as it did before.

const eot = ALL_CARDS.filter((c) => c.set === "EoT");
const byRules = [...eot].sort(compareCardsEndOfTimes);

// The Default sort as it was before card numbers: the default order, with End
// of Times cards dealt into their positions by the set's rules. Card 148 is
// left where the default order puts it, among the Dominants.
function orderBeforeNumbers(cards: readonly Card[]): Card[] {
  const dealt = (c: Card) => c.set === "EoT" && c.name !== "Alpha and Omega [148]";
  const sorted = [...cards].sort(compareCardsDefault);
  const inPrintOrder = sorted.filter(dealt).sort(compareCardsEndOfTimes);
  let next = 0;
  return sorted.map((c) => (dealt(c) ? inPrintOrder[next++] : c));
}

describe("End of Times print order with card numbers", () => {
  it("has every card numbered once: 1-148 and L1-L4", () => {
    expect(eot).toHaveLength(152);
    const expected = [...Array.from({ length: 148 }, (_, i) => String(i + 1)), "L1", "L2", "L3", "L4"];
    expect([...eot.map((c) => c.number)].sort()).toEqual([...expected].sort());
  });

  it("numbers agree with the set's rules, with L1-L4 by type", () => {
    const numbers = byRules.map((c) => c.number);
    expect(numbers.filter((n) => /^\d+$/.test(n ?? ""))).toEqual(
      Array.from({ length: 148 }, (_, i) => String(i + 1)),
    );
    expect(["L1", "L2", "L3", "L4"].map((n) => numbers.indexOf(n))).toEqual([5, 6, 29, 30]);
  });

  it("leaves the deck builder's Default sort unchanged, card for card, across the whole catalog", () => {
    const now = sortCardsDefault(ALL_CARDS);
    const before = orderBeforeNumbers(ALL_CARDS);
    expect(now.map((c) => c.dataLine)).toEqual(before.map((c) => c.dataLine));
  });

  it("lists every Dominant ahead of everything else across the whole catalog", () => {
    const isDominant = sortCardsDefault(ALL_CARDS).map((c) => c.type.startsWith("Dominant"));
    expect(isDominant.lastIndexOf(true)).toBe(isDominant.filter(Boolean).length - 1);
  });

  it("leaves Group by Set unchanged for End of Times", () => {
    const deck = eot.map((card): DeckCard => ({ card, quantity: 1, zone: "main" }) as DeckCard);
    const groups = groupDeckCardsBySet(deck);
    expect(groups).toHaveLength(1);
    expect(groups[0].cards.map((dc) => dc.card.dataLine)).toEqual(byRules.map((c) => c.dataLine));
  });
});
