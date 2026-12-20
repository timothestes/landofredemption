import { describe, it, expect } from "vitest";
import { applyCardNumbers } from "../applyCardNumbers";

const card = (over: Record<string, string> = {}) => ({
  name: "Hymenaeus", set: "TPC", imgFile: "Hymenaeus_(PC)", officialSet: "Persecuted Church", number: "", ...over,
});

describe("applyCardNumbers", () => {
  it("sets the printed number on the card its name|set names", () => {
    const c = card();
    const other = card({ name: "Philetus (PC)", imgFile: "Philetus_(PC)" });
    const r = applyCardNumbers([c, other], { numbers: { "Hymenaeus|TPC": "93" } });
    expect(r).toEqual({ applied: 1, errors: [] });
    expect(c.number).toBe("93");
    expect(other.number).toBe("");
  });

  it("errors on an entry no catalog card matches", () => {
    const r = applyCardNumbers([card()], { numbers: { "Hymenaeus|PC": "93" } });
    expect(r.errors).toEqual(['no catalog card "Hymenaeus|PC"']);
  });

  it("errors when name|set matches more than one row", () => {
    const r = applyCardNumbers([card(), card()], { numbers: { "Hymenaeus|TPC": "93" } });
    expect(r.errors[0]).toContain("more than one");
  });

  it("errors on a value that isn't a card number", () => {
    const r = applyCardNumbers([card()], { numbers: { "Hymenaeus|TPC": "Tin 01" } });
    expect(r.errors[0]).toContain("is not a card number");
  });

  it("keeps a number the row already has, and errors if the file disagrees", () => {
    const same = card({ number: "93" });
    expect(applyCardNumbers([same], { numbers: { "Hymenaeus|TPC": "93" } }).errors).toEqual([]);
    const differs = card({ number: "92" });
    const r = applyCardNumbers([differs], { numbers: { "Hymenaeus|TPC": "93" } });
    expect(r.errors[0]).toContain("already carries number 92");
    expect(differs.number).toBe("92");
  });
});
