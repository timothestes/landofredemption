import { describe, it, expect } from "vitest";
import { ALL_CARDS } from "../data/cardIndex";
import { PUBLIC_BUILDER_CONFIG } from "../builderConfig";
import { parseDeckText } from "../utils/deckImportExport";
import { validateDeck } from "../utils/deckValidation";
import { snapshotDeck } from "../hooks/useDeckState";
import { pickCovers } from "../../pickCovers";
import { foilOf, isFoil } from "@/lib/cards/foil";
import { deckToGameData } from "@/app/play/lib/deckToGameData";
import { checkDeck } from "@/utils/deckcheck";
import type { Deck, DeckCard } from "../types/deck";

const promisedLand = ALL_CARDS.find((c) => c.name === "Promised Land [II]")!;
const foilDominant = ALL_CARDS.find((c) => c.hasFoil && c.type.includes("Dominant"));

const deckOf = (cards: DeckCard[]): Deck => ({ name: "T", cards, createdAt: new Date(0), updatedAt: new Date(0) });

describe("foils in decks", () => {
  it("searches each foil as its own card right after the regular one", () => {
    const pool = PUBLIC_BUILDER_CONFIG.pool;
    const at = pool.indexOf(promisedLand);
    expect(pool[at + 1].dataLine).toBe(`${promisedLand.dataLine}#foil`);
    expect(pool.length - ALL_CARDS.length).toBe(ALL_CARDS.filter((c) => c.hasFoil).length);
  });

  it("imports deck text as the regular copy, without a warning about versions", () => {
    const { deck, warnings } = parseDeckText("1\tPromised Land [II]", PUBLIC_BUILDER_CONFIG.pool);
    expect(deck!.cards.map((c) => c.card.dataLine)).toEqual([promisedLand.dataLine]);
    expect(warnings).toEqual([]);
  });

  it("sees swapping a regular copy for a foil as a change to save", () => {
    const regular = deckOf([{ card: promisedLand, quantity: 1, zone: "main" }]);
    const foil = deckOf([{ card: foilOf(promisedLand), quantity: 1, zone: "main" }]);
    expect(snapshotDeck(foil)).not.toBe(snapshotDeck(regular));
  });

  it("counts a foil and a regular copy as two copies of one card", async () => {
    const both = deckOf([
      { card: promisedLand, quantity: 1, zone: "main" },
      { card: foilOf(promisedLand), quantity: 1, zone: "main" },
    ]);
    const twice = deckOf([{ card: promisedLand, quantity: 2, zone: "main" }]);
    expect(validateDeck(both).issues).toEqual(validateDeck(twice).issues);

    const row = { name: promisedLand.name, set: promisedLand.set };
    const issues = async (cards: Parameters<typeof checkDeck>[0]) =>
      (await checkDeck(cards, [], "Limited")).issues.filter((i) => i.cards?.length);
    const split = await issues([
      { ...row, quantity: 1, imgFile: promisedLand.imgFile },
      { ...row, quantity: 1, imgFile: foilOf(promisedLand).imgFile },
    ]);
    const single = await issues([{ ...row, quantity: 2, imgFile: promisedLand.imgFile }]);
    expect(split.map((i) => i.message)).toEqual(single.map((i) => i.message));
  });

  it("limits a foil Dominant with its regular copy", () => {
    if (!foilDominant) return;
    const { issues } = validateDeck(deckOf([
      { card: foilDominant, quantity: 1, zone: "main" },
      { card: foilOf(foilDominant), quantity: 1, zone: "main" },
    ]));
    expect(issues.some((i) => i.message.includes("Too many copies of Dominant"))).toBe(true);
  });

  it("uses the regular image file for a cover", () => {
    const { name, type, imgFile } = foilOf(promisedLand);
    expect(pickCovers([imgFile, null], [{ imgFile, name, type, zone: "main", quantity: 1 }])[0]).toBe(promisedLand.imgFile);
  });

  it("deals only the copies chosen as foil as foils", () => {
    const row = { card_name: promisedLand.name, card_set: promisedLand.set, zone: "main" };
    const dealt = deckToGameData([
      { ...row, card_img_file: promisedLand.imgFile, quantity: 2 },
      { ...row, card_img_file: foilOf(promisedLand).imgFile, quantity: 1 },
    ]);
    expect(dealt.map((c) => isFoil(c.cardImgFile))).toEqual([false, false, true]);
    expect(dealt[2].cardType).toBe(promisedLand.type);
  });
});
