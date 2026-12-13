import { describe, expect, it } from "vitest";
import { setSummary } from "../utils/setSummary";

const card = (officialSet: string, set = "X") => ({ officialSet, set });

describe("setSummary", () => {
  it("names a single set with its count", () => {
    expect(setSummary([card("End of Times"), card("End of Times")])).toBe("End of Times (2)");
  });

  it("lists the biggest sets first, up to three, then counts the rest", () => {
    const cards = [
      ...Array(5).fill(card("Kings")),
      ...Array(2).fill(card("Priests")),
      ...Array(9).fill(card("Patriarchs")),
      card("Women"),
      card("Fundraiser"),
    ];
    expect(setSummary(cards)).toBe("Patriarchs (9), Kings (5), Priests (2) and 2 more sets");
  });

  it("says 1 more set, singular", () => {
    const cards = [card("A"), card("A"), card("B"), card("C"), card("D")];
    expect(setSummary(cards)).toBe("A (2), B (1), C (1) and 1 more set");
  });

  it("falls back to the short set code when a card has no official set", () => {
    expect(setSummary([card("", "Promo")])).toBe("Promo (1)");
  });
});
