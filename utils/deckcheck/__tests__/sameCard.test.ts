import { describe, it, expect } from "vitest";
import { buildSameCardMap, lookupSameCard, type SameCardRow } from "../sameCard";

const row = (card_name: string, id: number, canonical_name: string, ordir_sets: string | null = null): SameCardRow => ({
  card_name,
  ordir_sets,
  duplicate_card_groups: { id, canonical_name },
});

const ids = (name: string, rows: SameCardRow[]) =>
  lookupSameCard(name, buildSameCardMap(rows)).map((e) => e.groupId);

describe("lookupSameCard", () => {
  it("returns every group for a card that stands for several duplicates", () => {
    const rows = [
      row("Job's Three Friends", 1, "Job's Three Friends", "Pi"),
      row("Bildad, the Shuhite", 1, "Job's Three Friends", "RJ"),
      row("Job's Three Friends", 2, "Job's Three Friends (2)", "Pi"),
      row("Eliphaz, the Temanite", 2, "Job's Three Friends (2)", "RJ"),
    ];
    expect(ids("Job's Three Friends", rows)).toEqual([1, 2]);
    expect(ids("Bildad, the Shuhite", rows)).toEqual([1]);
  });

  it("treats rows with no ORDIR sets as agreeing (manual hub groups)", () => {
    const rows = [
      row("The Two Witnesses (RoJ)", 5, "The Fire Speaker"),
      row("The Fire Speaker", 5, "The Fire Speaker"),
      row("The Two Witnesses (RoJ)", 6, "The Sky Shutter"),
      row("The Sky Shutter", 6, "The Sky Shutter"),
    ];
    expect(ids("The Two Witnesses (RoJ)", rows)).toEqual([5, 6]);
    expect(ids("The Fire Speaker", rows)).toEqual([5]);
  });

  it("keeps one group when two different people share a name (different sets)", () => {
    const rows = [
      row("King Ahaziah", 7, "Ahaziah", "PC"),
      row("King Ahaziah", 8, "King Ahaziah", "Ki"),
    ];
    expect(ids("King Ahaziah", rows)).toHaveLength(1);
  });

  it("still falls back to the name without its set", () => {
    const rows = [row("Michael, Dragon Slayer", 9, "Michael")];
    expect(ids("Michael, Dragon Slayer (Roots)", rows)).toEqual([9]);
    expect(ids("Michael Dragon Slayer", rows)).toEqual([9]);
    expect(ids("Somebody Else", rows)).toEqual([]);
  });

  it("resolves a two-name card by its first half", () => {
    const rows = [
      row("Thomas the Twin", 12, "Thomas", "GC"),
      row("Thomas the Assured", 12, "Thomas", "GC"),
      row("Second Name Only", 13, "Other"),
    ];
    expect(ids("Thomas the Twin / Thomas the Assured (GoC)", rows)).toEqual([12]);
    expect(ids("Somebody / Second Name Only (GoC)", rows)).toEqual([]);
  });

  it("prefers an exact name over a comma-normalized one", () => {
    const rows = [
      row("David the Psalmist", 10, "A"),
      row("David, the Psalmist", 11, "B"),
    ];
    expect(ids("David the Psalmist", rows)).toEqual([10]);
    expect(ids("David, the Psalmist", rows)).toEqual([11]);
  });
});
