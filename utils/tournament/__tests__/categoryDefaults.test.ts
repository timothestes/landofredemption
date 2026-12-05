import { describe, it, expect } from "vitest";
import {
  canRequireDecklists,
  categoryDefaults,
  newTournamentFields,
  otherCategories,
  showsPods,
  STANDARD_CATEGORIES,
} from "../categoryDefaults";
import { FORMAT_IDS } from "../../../lib/formats";

describe("canRequireDecklists", () => {
  it("any event with a deck-check format can", () => {
    for (const category of ["Type 2", "Unofficial", null, "Booster Draft"]) {
      expect(canRequireDecklists(category, "Limited")).toBe(true);
    }
  });

  it("an Unofficial or uncategorised event with no format still can: the list is collected unchecked", () => {
    expect(canRequireDecklists("Unofficial", "Other")).toBe(true);
    expect(canRequireDecklists("Unofficial", null)).toBe(true);
    expect(canRequireDecklists(null, null)).toBe(true);
  });

  it.each([
    ["Booster Draft", "Other"],
    ["Sealed Deck - 2 Player", "Other"],
    ["Closed Deck - 2 Player", "Other"],
    ["Sealed Deck", "Sealed"],
  ])("an official %s event (format %s) cannot: its decks are built after joining", (category, format) => {
    expect(canRequireDecklists(category, format)).toBe(false);
  });
});

describe("newTournamentFields", () => {
  it("an Unofficial event created with a format starts on that format's settings", () => {
    expect(newTournamentFields("Unofficial", "T2")).toEqual({
      deck_format: "T2",
      max_score: 7,
      round_length: 75,
      require_decklists: false,
    });
    expect(newTournamentFields("Unofficial", "Paragon")).toMatchObject({ deck_format: "Paragon", round_length: 40 });
  });

  it.each(FORMAT_IDS)("keeps %s as the Unofficial event's format", (id) => {
    expect(newTournamentFields("Unofficial", id).deck_format).toBe(id);
  });

  it("an Unofficial event with no format, or Other, starts as today", () => {
    const expected = { deck_format: "Other", max_score: 5, round_length: 45, require_decklists: false };
    expect(newTournamentFields("Unofficial")).toEqual(expected);
    expect(newTournamentFields("Unofficial", "Other")).toEqual(expected);
  });

  it("an official category ignores the Unofficial format", () => {
    expect(newTournamentFields("Type 2", "Paragon")).toEqual({
      deck_format: "T2",
      max_score: 7,
      round_length: 75,
      require_decklists: true,
    });
  });
});

describe("showsPods", () => {
  it.each(["Booster Draft", "Booster Draft - 2 Player", "Sealed Deck", "Closed Deck - 2 Player"])(
    "offers pods for %s",
    (category) => {
      expect(showsPods(category)).toBe(true);
    }
  );

  it.each(["Type 1 Limited", "Type 1 Unlimited", "Type 2", "Teams", "Type A", "Paragon"])(
    "leaves pods out for %s, a constructed event",
    (category) => {
      expect(showsPods(category)).toBe(false);
    }
  );

  it("keeps pods where the event's type is not known", () => {
    expect(showsPods("Unofficial")).toBe(true);
    expect(showsPods(null)).toBe(true);
    expect(showsPods(undefined)).toBe(true);
  });
});

describe("categoryDefaults", () => {
  it.each([
    ["Type 1 Limited", "Limited"],
    ["Type 1 Unlimited", "Unlimited"],
    ["Type 2", "T2"],
    ["Teams", "Teams"],
    ["Type 1 - Teams", "Teams"],
    ["Paragon", "Paragon"],
    ["Booster Draft (GoC x3)", "Other"],
    ["Type A 2-Player", "Limited"],
  ])("%s → %s", (cat, fmt) => {
    expect(categoryDefaults(cat).deck_format).toBe(fmt);
  });

  it("lists both T1 categories", () => {
    expect(STANDARD_CATEGORIES).toContain("Type 1 Unlimited");
  });

  describe("otherCategories", () => {
    it("offers every standard category when nothing is offered", () => {
      expect(otherCategories([])).toEqual([...STANDARD_CATEGORIES]);
    });

    it("drops a category the listing already offers, whatever its wording", () => {
      const rest = otherCategories(["Booster Draft - 2 Player"]);
      expect(rest).not.toContain("Booster Draft");
      expect(rest).toContain("Type 2");
    });

    it("treats a listing's Type 1 as Type 1 Limited, not Unlimited", () => {
      const rest = otherCategories(["Type 1 - 2 Player"]);
      expect(rest).not.toContain("Type 1 Limited");
      expect(rest).toContain("Type 1 Unlimited");
    });

    it("keeps Unlimited out of reach of the Limited rule", () => {
      expect(otherCategories(["Type 1 Unlimited"])).toContain("Type 1 Limited");
    });
  });
});
