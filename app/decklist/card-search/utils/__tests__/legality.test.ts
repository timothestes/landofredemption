import { describe, expect, it } from "vitest";
import type { DeckCheckIssue } from "@/utils/deckcheck/types";
import {
  PARAGON_RULE_CATEGORIES,
  T1_RULE_CATEGORIES,
  T2_RULE_CATEGORIES,
  groupErrors,
  ruleCategoriesFor,
} from "../legality";

describe("groupErrors", () => {
  it("lists an error whose rule is in no category under Other, so the count matches the list", () => {
    const issues: DeckCheckIssue[] = [
      { type: "error", rule: "t2-deck-size", message: "too small" },
      { type: "error", rule: "some-new-rule", message: "new" },
      { type: "warning", rule: "some-new-rule", message: "a warning is not counted" },
    ];
    const groups = groupErrors(issues, T2_RULE_CATEGORIES);
    expect(groups.map((g) => g.label)).toEqual(["Deck Structure", "Other"]);
    const listed = groups.reduce((n, g) => n + g.errors.length, 0);
    expect(listed).toBe(issues.filter((i) => i.type === "error").length);
  });

  it("shows the Paragon sizes under Deck Structure and the Paragon checks under their own groups", () => {
    const issues: DeckCheckIssue[] = [
      { type: "error", rule: "paragon-deck-size", message: "size" },
      { type: "error", rule: "paragon-reserve-size", message: "reserve" },
      { type: "error", rule: "paragon-brigades", message: "brigades" },
      { type: "error", rule: "paragon-choice", message: "choose" },
      { type: "error", rule: "paragon-no-lost-souls", message: "souls" },
      { type: "error", rule: "paragon-dominant-limit", message: "doms" },
    ];
    const groups = groupErrors(issues, ruleCategoriesFor("Paragon"));
    expect(groups.map((g) => g.label)).toEqual(["Deck Structure", "Paragon", "Lost Souls", "Dominants"]);
    expect(groups.find((g) => g.id === "other")).toBeUndefined();
  });

  it("shows a T2 banned card under Banned Cards", () => {
    const groups = groupErrors([{ type: "error", rule: "banned-card", message: "Harvest Time is banned" }], ruleCategoriesFor("T2"));
    expect(groups.map((g) => g.label)).toEqual(["Banned Cards"]);
  });
});

describe("rule categories", () => {
  it("never puts one rule in two categories, which would list it twice", () => {
    for (const cats of [T1_RULE_CATEGORIES, T2_RULE_CATEGORIES, PARAGON_RULE_CATEGORIES]) {
      const ids = cats.flatMap((c) => c.ruleIds);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it("picks the list by format", () => {
    expect(ruleCategoriesFor("Paragon")).toBe(PARAGON_RULE_CATEGORIES);
    expect(ruleCategoriesFor("T2")).toBe(T2_RULE_CATEGORIES);
    expect(ruleCategoriesFor(undefined)).toBe(T1_RULE_CATEGORIES);
  });
});
