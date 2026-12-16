import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  PARAGONS,
  countParagonRequirements,
  getParagonByName,
  paragonImageUrl,
  paragonShortfalls,
} from "../paragons";

const GOOD = ["Blue", "Clay", "Gold", "Green", "Purple", "Silver", "White"];
const EVIL = ["Black", "Brown", "Crimson", "Gray", "Orange", "Pale Green"];

const moses = getParagonByName("Moses")!;
const card = (brigade: string, alignment = "Good", quantity = 1) => ({ brigade, alignment, quantity });

describe("PARAGONS", () => {
  it("has the 70 Paragons of the December 2026 release, each once", () => {
    expect(PARAGONS).toHaveLength(70);
    expect(new Set(PARAGONS.map((p) => p.name)).size).toBe(70);
    expect(getParagonByName("Abishai")).toBeUndefined();
    expect(getParagonByName("Claudia")).toBeUndefined();
  });

  it("matches the Moses example in the rules", () => {
    expect(moses.requirements).toEqual([
      { brigades: ["White"], min: 10 },
      { brigades: ["Clay", "Gold"], min: 8 },
      { brigades: ["Brown"], min: 9 },
      { brigades: ["Gray", "Pale Green"], min: 7 },
    ]);
  });

  it("gives every Paragon one good brigade, a good pair, one evil brigade and an evil pair", () => {
    for (const { name, requirements: r } of PARAGONS) {
      expect(r.map((x) => x.brigades.length), name).toEqual([1, 2, 1, 2]);
      const good = [...r[0].brigades, ...r[1].brigades];
      const evil = [...r[2].brigades, ...r[3].brigades];
      expect(good.every((b) => GOOD.includes(b)) && new Set(good).size === 3, name).toBe(true);
      expect(evil.every((b) => EVIL.includes(b)) && new Set(evil).size === 3, name).toBe(true);
      // Every card in the release asks for 18 good and 16 evil.
      expect([r[0].min + r[1].min, r[2].min + r[3].min], name).toEqual([18, 16]);
    }
  });

  it("has an image for every Paragon, and for the two retired ones old decks still use", () => {
    for (const name of [...PARAGONS.map((p) => p.name), "Abishai", "Claudia"]) {
      expect(existsSync(path.join(process.cwd(), "public", paragonImageUrl(name))), name).toBe(true);
    }
  });
});

describe("countParagonRequirements", () => {
  it("counts a White/Clay card toward both requirements", () => {
    expect(countParagonRequirements(moses, [card("Clay/White")])).toEqual([1, 1, 0, 0]);
  });

  it("counts a Clay/Gold card once toward the Clay and Gold requirement", () => {
    expect(countParagonRequirements(moses, [card("Clay/Gold", "Good", 2)])).toEqual([0, 2, 0, 0]);
  });

  it("reads Good Gold as Gold", () => {
    expect(countParagonRequirements(moses, [card("Good Gold")])).toEqual([0, 1, 0, 0]);
  });

  it("counts both sides of a two-sided card", () => {
    const hannah = getParagonByName("Hannah")!; // Green 10, Clay/Gold 8, Gray 9, Black/Pale Green 7
    expect(countParagonRequirements(hannah, [card("Green (Pale Green)", "Neutral")])).toEqual([1, 0, 0, 1]);
  });

  it("does not read Pale Green as Green", () => {
    const hannah = getParagonByName("Hannah")!;
    expect(countParagonRequirements(hannah, [card("Pale Green", "Evil")])).toEqual([0, 0, 0, 1]);
  });

  it("counts a rainbow card as every brigade of its own side", () => {
    expect(countParagonRequirements(moses, [card("Multi", "Good")])).toEqual([1, 1, 0, 0]);
    expect(countParagonRequirements(moses, [card("Multi", "Evil")])).toEqual([0, 0, 1, 1]);
  });

  it("ignores cards with no brigade", () => {
    expect(countParagonRequirements(moses, [card("", "Neutral")])).toEqual([0, 0, 0, 0]);
  });
});

describe("paragonShortfalls", () => {
  const enough = [card("White", "Good", 10), card("Clay", "Good", 8), card("Brown", "Evil", 9), card("Gray", "Evil", 7)];

  it("is empty when every minimum is met or passed", () => {
    expect(paragonShortfalls(moses, enough)).toEqual([]);
    expect(paragonShortfalls(moses, [...enough, card("White", "Good", 5)])).toEqual([]);
  });

  it("says what is missing and how many you have", () => {
    expect(paragonShortfalls(moses, enough.slice(0, 3).concat(card("Gray", "Evil", 4)))).toEqual([
      "Moses needs at least 7 Gray or Pale Green cards. You have 4.",
    ]);
  });
});
