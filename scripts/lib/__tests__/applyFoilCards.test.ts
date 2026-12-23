import { describe, it, expect } from "vitest";
import { applyFoilCards } from "../applyFoilCards";

const card = (name: string): { name: string; set: string; hasFoil?: boolean } => ({ name, set: "II" });

describe("applyFoilCards", () => {
  it("marks only the cards named", () => {
    const a = card("Promised Land [II]");
    const b = card("Rahab, the Promised");
    expect(applyFoilCards([a, b], { cards: ["Promised Land [II]|II"] })).toEqual({ applied: 1, errors: [] });
    expect(a.hasFoil).toBe(true);
    expect("hasFoil" in b).toBe(false);
  });

  it("keeps foil-only cards apart from cards with both versions", () => {
    const a: ReturnType<typeof card> & { foilOnly?: boolean } = card("Buckler [Fundraiser]");
    expect(applyFoilCards([a], { foilOnly: ["Buckler [Fundraiser]|II"] }).applied).toBe(1);
    expect(a.foilOnly).toBe(true);
    expect("hasFoil" in a).toBe(false);
  });

  it("errors on a key that isn't exactly one card", () => {
    expect(applyFoilCards([card("A")], { cards: ["B|II"] }).errors).toEqual(['"B|II" matches 0 catalog cards, not 1']);
    expect(applyFoilCards([card("A"), card("A")], { cards: ["A|II"] }).errors[0]).toContain("matches 2");
  });
});
