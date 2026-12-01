import { describe, it, expect } from "vitest";
import {
  draftChanges, releaseDrift, defaultFixIds, driftTags, driftLine, groupIssues,
  type CardFace, type DriftCard, type DriftSource,
} from "../releaseDrift";

const face = (name: string, finishedKey: string | null = "img-1", extra = {}, art: Partial<CardFace> = {}): CardFace => ({
  data: { name, cardType: ["Hero"], ...extra },
  finishedKey,
  artKey: "art-1",
  artIsPlaceholder: false,
  artOriginalKey: "orig-1",
  ...art,
});

const none = { text: false, image: false, art: false };

describe("draftChanges", () => {
  it("is quiet when the draft matches the version", () => {
    expect(draftChanges(face("A"), face("A"))).toEqual(none);
  });

  it("uses the release content rule: an emptied field is no change", () => {
    expect(draftChanges(face("A", "img-1", { reference: "", brigades: [] }), face("A"))).toEqual(none);
  });

  it("flags a text change", () => {
    expect(draftChanges(face("A", "img-1", { rarity: "Rare" }), face("A"))).toEqual({ ...none, text: true });
  });

  it("flags a new finished image even when the text matches", () => {
    expect(draftChanges(face("A", "img-2"), face("A", "img-1"))).toEqual({ ...none, image: true });
    expect(draftChanges(face("A", null), face("A", "img-1"))).toEqual({ ...none, image: true });
  });

  it("flags the other artwork fields forge_publish_card compares", () => {
    expect(draftChanges(face("A", "img-1", {}, { artKey: "art-2" }), face("A"))).toEqual({ ...none, art: true });
    expect(draftChanges(face("A", "img-1", {}, { artIsPlaceholder: true }), face("A"))).toEqual({ ...none, art: true });
    expect(draftChanges(face("A", "img-1", {}, { artOriginalKey: null }), face("A"))).toEqual({ ...none, art: true });
  });
});

describe("releaseDrift", () => {
  const card = (cardId: string, over: Partial<DriftSource>): DriftSource => ({
    cardId, title: cardId, group: "approved", draft: face(cardId), approved: null, published: null, ...over,
  });

  it("reports selected final cards whose shipped text or image moved on, and skips the rest", () => {
    const drift = releaseDrift([
      card("same", { approved: face("same") }),
      card("text", { approved: face("text"), draft: face("text", "img-1", { rarity: "Common" }) }),
      card("image", { approved: face("image"), draft: face("image", "img-9") }),
      card("artOnly", { approved: face("artOnly"), draft: face("artOnly", "img-1", {}, { artKey: "art-9" }) }),
    ], ["same", "text", "image", "artOnly"]);
    expect(drift.editedFinal.map((c) => [c.cardId, c.text, c.image])).toEqual([
      ["text", true, false],
      ["image", false, true],
    ]);
    expect(drift.notFinal).toEqual([]);
  });

  it("ignores final cards left out of this release", () => {
    const drift = releaseDrift([card("text", { approved: face("text"), draft: face("text", "img-2") })], []);
    expect(drift.editedFinal).toEqual([]);
  });

  it("lists every card not marked final, compared with what playtesters see", () => {
    const drift = releaseDrift([
      card("live", { group: "unapproved", published: face("live") }),
      card("edited", { group: "unapproved", published: face("edited"), draft: face("edited", "img-2", { rarity: "Rare" }) }),
      card("new", { group: "unapproved" }),
      card("public", { group: "promoted" }),
    ], []);
    expect(drift.notFinal).toEqual([
      { cardId: "live", title: "live", ...none, neverReleased: false },
      { cardId: "edited", title: "edited", text: true, image: true, art: false, neverReleased: false },
      { cardId: "new", title: "new", ...none, neverReleased: true },
    ]);
  });
});

const d = (title: string, over: Partial<DriftCard> = {}): DriftCard =>
  ({ cardId: title, title, ...none, neverReleased: false, ...over });

describe("defaultFixIds", () => {
  it("ticks final cards and released cards, never a draft nobody released", () => {
    expect(defaultFixIds({
      editedFinal: [d("final", { text: true })],
      notFinal: [d("released"), d("draft", { neverReleased: true }), d("edited", { image: true })],
    })).toEqual(["final", "released", "edited"]);
  });
});

describe("driftLine and driftTags", () => {
  it("words the final-card line with counts per kind of change", () => {
    const cards = [d("A", { text: true, image: true }), d("B", { image: true }), d("C", { image: true })];
    expect(driftLine("editedFinal", cards)).toBe("3 final cards have edits that won't ship (1 text changed, 3 image changed)");
    expect(driftLine("editedFinal", [d("A", { text: true })])).toBe("1 final card has edits that won't ship (1 text changed)");
  });

  it("words the not-final line, counting art, never-released and unchanged cards", () => {
    const cards = [d("A", { text: true, image: true }), d("B", { neverReleased: true }), d("C"), d("D", { art: true })];
    expect(driftLine("notFinal", cards)).toBe(
      "4 cards aren't marked final (1 text changed, 1 image changed, 1 art changed, 1 never released, 1 unchanged)",
    );
    expect(driftLine("notFinal", [d("A", { neverReleased: true })])).toBe("1 card isn't marked final (1 never released)");
  });

  it("tags one card with each kind it has", () => {
    expect(driftTags(d("A", { text: true, image: true }))).toBe("text changed, image changed");
    expect(driftTags(d("B", { art: true }))).toBe("art changed");
    expect(driftTags(d("C"))).toBe("unchanged");
    expect(driftTags(d("D", { neverReleased: true }))).toBe("never released");
  });
});

describe("groupIssues", () => {
  const rarity = (name: string) => ({ code: "no_rarity", cardId: name, name, message: `"${name}" has no rarity.` });

  it("collapses a repeated per-card warning into one counted line, in first-seen order", () => {
    const issues = [
      { code: "dup_name", message: "Two cards are named X." },
      rarity("A"), rarity("B"), rarity("C"),
    ];
    const groups = groupIssues(issues);
    expect(groups.map((g) => [g.code, g.summary, g.issues.length])).toEqual([
      ["dup_name", null, 1],
      ["no_rarity", "3 cards have no rarity.", 3],
    ]);
  });

  it("keeps a lone issue as its own message", () => {
    expect(groupIssues([rarity("A")])).toEqual([{ code: "no_rarity", summary: null, issues: [rarity("A")] }]);
  });

  it("never folds kinds it has no wording for, or issues that carry a fix", () => {
    const collide = (n: string) => ({ code: "public_name_collision", name: n, message: n, suggestion: `${n} (X)` });
    const groups = groupIssues([collide("A"), collide("B"), { code: "mystery", message: "1" }, { code: "mystery", message: "2" }]);
    expect(groups.every((g) => g.summary === null && g.issues.length === 1)).toBe(true);
    expect(groups).toHaveLength(4);
  });
});
