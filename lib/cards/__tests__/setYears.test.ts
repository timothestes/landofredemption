import { describe, expect, it } from "vitest";
import { CARDS } from "../lookup";
import { SETS_WITHOUT_YEAR, SET_YEARS, SET_YEAR_OPTIONS, cardYear, yearSetOf } from "../setYears";

describe("cardYear", () => {
  it("gives a printing its set's year", () => {
    expect(cardYear({ name: "Son of God", set: "Main" })).toBe(1995);
    expect(cardYear({ name: "Moses", set: "Pat" })).toBe(2002);
  });

  it("counts a banned printing under its set", () => {
    expect(cardYear({ name: "Anything", set: "CoW [Ban]" })).toBe(2016);
    expect(cardYear({ name: "Anything", set: "Main UL [Ban]" })).toBe(1995);
  });

  it("counts an alternate-border printing under its normal set", () => {
    expect(cardYear({ name: "Anything", set: "CoW (AB)" })).toBe(2016);
    expect(cardYear({ name: "Anything", set: "RoJ (AB)" })).toBe(2017);
    expect(cardYear({ name: "Anything", set: "T2C (AB)" })).toBe(2025);
  });

  it("reads a promo's year from its name", () => {
    expect(cardYear({ name: "Angel of the Lord (2016 Promo)", set: "Pmo-P2" })).toBe(2016);
    expect(cardYear({ name: "Angel of the Lord (Promo 2018)", set: "Pmo-P2" })).toBe(2018);
    expect(cardYear({ name: "Ark of the Covenant [2024 - Winner]", set: "Pmo-P3" })).toBe(2024);
    expect(cardYear({ name: "Christian Martyr (2019) (Promo)", set: "Pmo-P2" })).toBe(2019);
  });

  it("has no year for a promo that doesn't name one", () => {
    expect(cardYear({ name: "Angel at Shur (Promo)", set: "Pmo-P1" })).toBeNull();
    expect(cardYear({ name: "A Child is Born", set: "Pmo-P1" })).toBeNull();
  });

  it("ignores a number outside brackets", () => {
    expect(cardYear({ name: "The 2000 Chariots", set: "Pmo-P1" })).toBeNull();
  });
});

describe("the set table", () => {
  it("covers every set in the catalog, by year or as a known gap", () => {
    const unknown = [...new Set(CARDS.map((c) => yearSetOf(c.set)))].filter(
      (set) => !(set in SET_YEARS) && !SETS_WITHOUT_YEAR.has(set),
    );
    expect(unknown).toEqual([]);
  });

  it("never lists a set both ways", () => {
    expect(Object.keys(SET_YEARS).filter((set) => SETS_WITHOUT_YEAR.has(set))).toEqual([]);
  });

  it("offers each year once, newest first", () => {
    expect(SET_YEAR_OPTIONS[0]).toBe(2026);
    expect(SET_YEAR_OPTIONS[SET_YEAR_OPTIONS.length - 1]).toBe(1995);
    expect(new Set(SET_YEAR_OPTIONS).size).toBe(SET_YEAR_OPTIONS.length);
  });
});
