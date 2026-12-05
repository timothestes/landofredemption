import { describe, it, expect } from "vitest";
import {
  isUuid,
  normalizeJudgeUsername,
  usernameLikePattern,
  pickProfileByUsername,
  orderJudgePlayers,
  rosterSummary,
  type JudgePlayer,
} from "../judges";

describe("isUuid", () => {
  it("accepts a UUID in either case", () => {
    expect(isUuid("11111111-1111-4111-8111-111111111111")).toBe(true);
    expect(isUuid("ABCDEFAB-1111-4111-8111-111111111111")).toBe(true);
  });
  it("refuses anything else", () => {
    for (const v of [undefined, null, 42, {}, [], "", "t1", "11111111-1111-4111-8111-11111111111", " 11111111-1111-4111-8111-111111111111"]) {
      expect(isUuid(v)).toBe(false);
    }
  });
});

describe("normalizeJudgeUsername", () => {
  it("trims and drops one leading @", () => {
    expect(normalizeJudgeUsername("  @Alice ")).toBe("Alice");
    expect(normalizeJudgeUsername("@@x")).toBeNull();
  });
  it("keeps every character a real username has", () => {
    expect(normalizeJudgeUsername("tim_estes-2")).toBe("tim_estes-2");
    expect(normalizeJudgeUsername("Old Name.Jr")).toBe("Old Name.Jr");
  });
  it("refuses empty, too long, pattern characters and non-strings", () => {
    expect(normalizeJudgeUsername("")).toBeNull();
    expect(normalizeJudgeUsername("   @ ")).toBeNull();
    expect(normalizeJudgeUsername("a".repeat(41))).toBeNull();
    expect(normalizeJudgeUsername("a".repeat(40))).toBe("a".repeat(40));
    for (const bad of ["a%", "a*", "a\\b", "a,b", "a(b)"]) expect(normalizeJudgeUsername(bad)).toBeNull();
    expect(normalizeJudgeUsername(undefined)).toBeNull();
    expect(normalizeJudgeUsername(7)).toBeNull();
  });
});

describe("usernameLikePattern", () => {
  it("escapes the underscore so it matches only itself", () => {
    expect(usernameLikePattern("a_b")).toBe("a\\_b");
    expect(usernameLikePattern("plain")).toBe("plain");
  });
});

describe("pickProfileByUsername", () => {
  const alice = { id: "1", username: "alice" };
  it("matches ignoring case", () => {
    expect(pickProfileByUsername("Alice", [alice])).toBe(alice);
  });
  it("never returns a row that only a wildcard matched", () => {
    expect(pickProfileByUsername("a_b", [{ id: "2", username: "axb" }])).toBeNull();
  });
  it("returns null for none, several, or a row without a username", () => {
    expect(pickProfileByUsername("alice", [])).toBeNull();
    expect(pickProfileByUsername("alice", [alice, { id: "3", username: "ALICE" }])).toBeNull();
    expect(pickProfileByUsername("alice", [{ id: "4", username: null }])).toBeNull();
  });
});

const player = (name: string, dropped = false, list: JudgePlayer["list"] = null): JudgePlayer => ({
  participantId: name,
  name,
  dropped,
  list,
});

describe("orderJudgePlayers", () => {
  it("sorts by name ignoring case, dropped players last", () => {
    const out = orderJudgePlayers([player("carl"), player("Bob", true), player("alice"), player("Dana")]);
    expect(out.map((p) => p.name)).toEqual(["alice", "carl", "Dana", "Bob"]);
  });
});

describe("rosterSummary", () => {
  it("counts lists and flagged lists among players still in", () => {
    const legal = { deckName: "d", mainCount: 50, isLegal: true };
    const illegal = { deckName: "d", mainCount: 49, isLegal: false };
    const unchecked = { deckName: "d", mainCount: 50, isLegal: null };
    const s = rosterSummary([
      player("a", false, legal),
      player("b", false, illegal),
      player("c", false, unchecked),
      player("d"),
      player("e", true, illegal),
    ]);
    expect(s).toEqual({ total: 4, withList: 3, flagged: 1 });
  });
});
