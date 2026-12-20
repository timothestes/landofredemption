import { describe, expect, it } from "vitest";
import { printedNumberOrder, spoilerCardName } from "../forgeSpoilerName";

const EOT = ["EoT"];

describe("spoilerCardName", () => {
  it.each([
    // The catalog's set-code suffix goes.
    ["Resurrection of Martyrs [EoT]", "Resurrection of Martyrs"],
    // An alternate-art number goes; the number column tells the two apart.
    ["Alpha and Omega [148]", "Alpha and Omega"],
    // A Lost Soul's verse goes, with or without the set code.
    ['Lost Soul "Again" [Revelation 10:11]', 'Lost Soul "Again"'],
    ['Lost Soul "Forsaken" [Hebrews 10:25 - EoT]', 'Lost Soul "Forsaken"'],
    ['Lost Soul "Humble" [James 4:6 (Proverbs 3:34) - EoT]', 'Lost Soul "Humble"'],
    // Words that tell printings apart stay.
    ["The Depraved [Gray - EoT]", "The Depraved [Gray]"],
    ["The Depraved [Pale Green - EoT]", "The Depraved [Pale Green]"],
    ["Vultures [3 Birds]", "Vultures [3 Birds]"],
    // No bracket: unchanged.
    ["Armageddon", "Armageddon"],
    ["  Armageddon  ", "Armageddon"],
  ])("%s → %s", (title, expected) => {
    expect(spoilerCardName(title, EOT)).toBe(expected);
  });

  it("compares set codes without case", () => {
    expect(spoilerCardName("Sower [eot]", EOT)).toBe("Sower");
  });

  it("keeps a bracket that names another set", () => {
    expect(spoilerCardName("Sower [RoJ]", EOT)).toBe("Sower [RoJ]");
  });

  it("leaves a bracket in the middle of a title alone", () => {
    expect(spoilerCardName("The [Unknown] Prophet", EOT)).toBe("The [Unknown] Prophet");
  });
});

describe("printedNumberOrder", () => {
  it("sorts numbered cards by their number", () => {
    expect(printedNumberOrder("1")).toBe(1);
    expect(printedNumberOrder("148")).toBe(148);
  });

  it("puts Legacy reprints after every numbered card", () => {
    expect(printedNumberOrder("L1")).toBe(1001);
    expect(printedNumberOrder("L4")! > printedNumberOrder("148")!).toBe(true);
  });

  it("gives other values no position", () => {
    expect(printedNumberOrder("")).toBeNull();
    expect(printedNumberOrder(null)).toBeNull();
    expect(printedNumberOrder("P3")).toBeNull();
  });
});
