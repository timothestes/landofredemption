import { describe, expect, it } from "vitest";
import type { DeckCheckIssue, DeckCheckResult } from "@/utils/deckcheck/types";
import type { DeckValidation, ValidationIssue } from "../deckValidation";
import {
  PARAGON_RULE_CATEGORIES,
  T1_RULE_CATEGORIES,
  T2_RULE_CATEGORIES,
  groupErrors,
  ruleCategoriesFor,
  withClientParagonIssues,
} from "../legality";

function server(issues: DeckCheckIssue[], format = "Paragon"): DeckCheckResult {
  return {
    valid: !issues.some((i) => i.type === "error"),
    format,
    issues,
    stats: { mainDeckSize: 40, reserveSize: 0, totalCards: 40, lostSoulCount: 0, requiredLostSouls: 0, dominantCount: 0, siteCityCount: 0 },
  };
}

function client(issues: ValidationIssue[]): DeckValidation {
  return {
    isValid: !issues.some((i) => i.type === "error"),
    issues,
    stats: { totalCards: 40, mainDeckSize: 40, reserveSize: 0, lostSoulCount: 0, requiredLostSouls: 0, dominantCount: 0 },
  };
}

const brigadeIssue: ValidationIssue = {
  type: "error",
  category: "paragon",
  rule: "paragon-brigades",
  message: "Abraham requires exactly 5 Red evil cards (currently: 0)",
};
const noLostSouls: ValidationIssue = {
  type: "error",
  category: "souls",
  rule: "paragon-no-lost-souls",
  message: "Paragon format does not allow Lost Souls: found 5 Lost Soul(s)",
};
const sizeIssue: ValidationIssue = { type: "error", category: "size", message: "Main deck is too small: 39 cards" };

describe("withClientParagonIssues", () => {
  it("makes a server-legal Paragon deck illegal when the builder's Paragon checks fail", () => {
    const merged = withClientParagonIssues(server([]), client([brigadeIssue, noLostSouls]), "Paragon");
    expect(merged?.valid).toBe(false);
    expect(merged?.issues.map((i) => i.rule)).toEqual(["paragon-brigades", "paragon-no-lost-souls"]);
  });

  it("adds only the Paragon-only checks, not the client's size or reserve issues the server already makes", () => {
    const sizeFromServer: DeckCheckIssue = { type: "error", rule: "paragon-deck-size", message: "Main deck has 39 cards — Paragon requires exactly 40." };
    const merged = withClientParagonIssues(server([sizeFromServer]), client([sizeIssue, brigadeIssue]), "Paragon");
    expect(merged?.issues.map((i) => i.rule)).toEqual(["paragon-deck-size", "paragon-brigades"]);
  });

  it("keeps a legal Paragon deck legal", () => {
    const s = server([]);
    expect(withClientParagonIssues(s, client([]), "Paragon")).toBe(s);
  });

  it("leaves other formats alone", () => {
    const s = server([], "Type 1");
    expect(withClientParagonIssues(s, client([brigadeIssue]), "Type 1")).toBe(s);
    expect(withClientParagonIssues(s, client([brigadeIssue]), "T2")).toBe(s);
  });

  it("returns null while there is no server answer", () => {
    expect(withClientParagonIssues(null, client([brigadeIssue]), "Paragon")).toBeNull();
  });
});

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

  it("shows paragon-deck-size under Deck Structure and the Paragon checks under their own groups", () => {
    const issues: DeckCheckIssue[] = [
      { type: "error", rule: "paragon-deck-size", message: "size" },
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
