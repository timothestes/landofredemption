import { describe, expect, it } from "vitest";
import { matchDeck, summarizeDeckCards } from "../deckSearch";

const deck = {
  name: "Concealed Daniel",
  cards: [
    { name: "Concealed Riches", quantity: 2 },
    { name: "Daniel (Pi)", quantity: 1 },
    { name: "Jacob's Ladder", quantity: 1 },
  ],
};

describe("matchDeck", () => {
  it("matches a deck by name", () => {
    expect(matchDeck({ name: "Big Nativity" }, "nativ")).toEqual({ matches: true, cards: [] });
  });

  it("matches a deck that holds a card, and says which", () => {
    expect(matchDeck({ ...deck, name: "Untitled" }, "  riches ")).toEqual({
      matches: true,
      cards: [{ name: "Concealed Riches", quantity: 2 }],
    });
  });

  it("matches nothing when neither the name nor a card fits", () => {
    expect(matchDeck(deck, "goliath")).toEqual({ matches: false, cards: [] });
  });

  it("does not search cards for one or two letters", () => {
    expect(matchDeck({ ...deck, name: "Untitled" }, "ja")).toEqual({ matches: false, cards: [] });
  });

  it("treats a phone's curly apostrophe like a straight one", () => {
    expect(matchDeck(deck, "jacob’s").matches).toBe(true);
  });
});

describe("summarizeDeckCards", () => {
  it("adds up copies across printings and zones, leaving out the maybeboard", () => {
    expect(
      summarizeDeckCards([
        { card_name: "Son of God", quantity: 1, zone: "main" },
        { card_name: "Son of God", quantity: 1, zone: "reserve" },
        { card_name: "Goliath", quantity: 1, zone: "maybeboard" },
      ]),
    ).toEqual([{ name: "Son of God", quantity: 2 }]);
  });
});
