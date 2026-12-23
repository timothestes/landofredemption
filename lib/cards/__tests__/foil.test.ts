import { describe, it, expect } from "vitest";
import { CARDS } from "../lookup";
import { foilOf, isFoil, stripFoil, foilSuffix, withFoils } from "../foil";
import { getCardImageUrl } from "@/app/shared/utils/cardImageUrl";
import { ALL_CARDS } from "@/app/decklist/card-search/data/cardIndex";

const promisedLand = ALL_CARDS.find((c) => c.name === "Promised Land [II]")!;

describe("foil printings", () => {
  it("marks the cards YTG lists in foil", () => {
    const foils = CARDS.filter((c) => c.hasFoil).map((c) => `${c.name}|${c.set}`);
    expect(foils).toEqual(
      expect.arrayContaining(["Promised Land [II]|II", "The Ancient of Days|T2C", "Alpha and Omega [148]|EoT"]),
    );
    expect(ALL_CARDS.filter((c) => c.hasFoil)).toHaveLength(foils.length);
  });

  it("gives a foil its own key and leads back to the regular card", () => {
    const foil = foilOf(promisedLand);
    expect(foil.dataLine).toBe(`${promisedLand.dataLine}#foil`);
    expect(isFoil(foil.imgFile)).toBe(true);
    expect(isFoil(promisedLand.imgFile)).toBe(false);
    expect(stripFoil(foil.dataLine)).toBe(promisedLand.dataLine);
    expect(foilSuffix(foil.imgFile)).toBe(" · Foil");
    expect(foilSuffix(promisedLand.imgFile)).toBe("");
  });

  it("lists a foil right after its regular card", () => {
    const rahab = ALL_CARDS.find((c) => c.name === "Rahab, the Promised")!;
    expect(withFoils([promisedLand, rahab])).toEqual([promisedLand, foilOf(promisedLand), rahab]);
  });

  it("shows the regular card's image", () => {
    expect(getCardImageUrl(foilOf(promisedLand).imgFile)).toBe(getCardImageUrl(promisedLand.imgFile));
  });
});
