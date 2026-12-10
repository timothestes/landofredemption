import { describe, expect, it } from "vitest";
import type { DeckCard } from "../../types/deck";
import { groupDeckCardsBySet, sortDeckCardsBySet } from "../setGroups";

function entry(
  name: string,
  officialSet: string,
  over: { set?: string; type?: string; quantity?: number } = {},
): DeckCard {
  return {
    card: {
      name,
      officialSet,
      set: over.set ?? officialSet,
      type: over.type ?? "Artifact",
      brigade: "",
      alignment: "",
      strength: "",
      toughness: "",
      reference: "",
    },
    quantity: over.quantity ?? 1,
    zone: "main",
  } as DeckCard;
}

describe("groupDeckCardsBySet", () => {
  it("makes one group per official set, A to Z", () => {
    const groups = groupDeckCardsBySet([
      entry("Third", "Warriors"),
      entry("First", "Apostles"),
      entry("Second", "Priests"),
    ]);
    expect(groups.map((g) => g.set)).toEqual(["Apostles", "Priests", "Warriors"]);
  });

  it("keeps set codes that share an official set together", () => {
    const groups = groupDeckCardsBySet([
      entry("One", "Promo", { set: "Pmo-P1" }),
      entry("Two", "Promo", { set: "Pmo-P2" }),
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0].cards).toHaveLength(2);
  });

  it("lists a set's cards in print order, not by name alone", () => {
    const [group] = groupDeckCardsBySet([
      entry("Aaron", "Priests", { type: "Hero" }),
      entry("Zeal", "Priests", { type: "Dominant" }),
      entry("Manna", "Priests", { type: "Artifact" }),
    ]);
    expect(group.cards.map((dc) => dc.card.name)).toEqual(["Zeal", "Manna", "Aaron"]);
  });

  it("lists End of Times by card number: Alpha and Omega, Word of the Lord, then dual-icon Armageddon", () => {
    const dom = (name: string, alignment: string) => {
      const dc = entry(name, "End of Times", { set: "EoT", type: "Dominant" });
      dc.card.alignment = alignment;
      return dc;
    };
    const [group] = groupDeckCardsBySet([
      dom("Armageddon", "Good/Evil"),
      dom("Word of the Lord", "Good"),
      dom("Alpha and Omega", "Good"),
    ]);
    expect(group.cards.map((dc) => dc.card.name)).toEqual(["Alpha and Omega", "Word of the Lord", "Armageddon"]);
  });

  it("lists a set whose cards carry printed numbers by those numbers", () => {
    const numbered = (name: string, number: string, type: string) => {
      const dc = entry(name, "New Set", { set: "NEW", type });
      dc.card.number = number;
      return dc;
    };
    const [group] = groupDeckCardsBySet([
      numbered("Artifact", "7", "Artifact"),
      numbered("Dominant", "12", "Dominant"),
      numbered("Hero", "3", "Hero"),
    ]);
    expect(group.cards.map((dc) => dc.card.name)).toEqual(["Hero", "Artifact", "Dominant"]);
  });

  it("ends the End of Times group with card 148 when the deck has other sets too", () => {
    const eot = (name: string, type: string) => entry(name, "End of Times", { set: "EoT", type });
    const groups = groupDeckCardsBySet([
      eot("Alpha and Omega [148]", "Dominant"),
      eot("Golden Censer [EoT]", "Artifact"),
      entry("Lamp", "Priests"),
    ]);
    expect(groups[0].cards.map((dc) => dc.card.name)).toEqual(["Golden Censer [EoT]", "Alpha and Omega [148]"]);
  });

  it("counts copies, not rows", () => {
    const [group] = groupDeckCardsBySet([
      entry("Lamp", "Priests", { quantity: 3 }),
      entry("Ark", "Priests"),
    ]);
    expect(group.count).toBe(4);
  });

  it("falls back to the set code, then to Unknown set", () => {
    const groups = groupDeckCardsBySet([
      entry("Missing", "", { set: "XYZ" }),
      entry("Nothing", "", { set: "" }),
    ]);
    expect(groups.map((g) => g.set)).toEqual(["Unknown set", "XYZ"]);
  });
});

describe("sortDeckCardsBySet", () => {
  it("orders a flat list the same way the groups read, without mutating it", () => {
    const cards = [entry("B", "Warriors"), entry("A", "Apostles")];
    expect(sortDeckCardsBySet(cards).map((dc) => dc.card.name)).toEqual(["A", "B"]);
    expect(cards.map((dc) => dc.card.name)).toEqual(["B", "A"]);
  });
});
