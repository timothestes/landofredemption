/**
 * Foil copies.
 *
 * A foil is stored as its own printing: the card's name and set, with FOIL_MARK
 * on the end of the image file. Collections, trade lists, the trade log and
 * card_prices all key a printing by `name|set|imgFile`, so a foil gets its own
 * count, trade entries and price in each of them. getCardImageUrl gives a
 * marked file its own picture, the regular card's art with the foil look in it.
 *
 * A deck does the same: a foil and a regular copy are two entries that count as
 * one card for deck limits and legality. The foil entries look foil in games.
 *
 * Which cards came in foil: `CardData.hasFoil`, from scripts/data/foil-cards.json
 * or the Forge's "Has a foil version" checkbox, frozen when a set is released.
 *
 * A card printed only in foil (`CardData.foilOnly`, same file) keeps its one plain
 * key everywhere; it only gets the mark inside a game, for the look.
 */

export const FOIL_MARK = "#foil";

export function isFoil(imgFile: string): boolean {
  return imgFile.endsWith(FOIL_MARK);
}

/** The regular card's image file; also takes a whole `name|set|imgFile` key. */
export function stripFoil(imgFileOrKey: string): string {
  return isFoil(imgFileOrKey) ? imgFileOrKey.slice(0, -FOIL_MARK.length) : imgFileOrKey;
}

/** The foil printing of a card. */
export function foilOf<T extends { name: string; set: string; imgFile: string; dataLine: string }>(card: T): T {
  const imgFile = `${card.imgFile}${FOIL_MARK}`;
  return { ...card, imgFile, dataLine: `${card.name}|${card.set}|${imgFile}` };
}

/** The list with each card's foil printing, where it has one, right after it. */
export function withFoils<
  T extends { name: string; set: string; imgFile: string; dataLine: string; hasFoil?: boolean },
>(cards: T[]): T[] {
  return cards.flatMap((card) => (card.hasFoil ? [card, foilOf(card)] : [card]));
}

/** A deck card's image file as a game holds it: the mark is what makes a card look
 *  foil there, so a card printed only in foil gets it too. */
export function gameImgFile(imgFile: string, card: { foilOnly?: boolean } | undefined): string {
  return card?.foilOnly && !isFoil(imgFile) ? `${imgFile}${FOIL_MARK}` : imgFile;
}

/** " · Foil" after a foil's set name, '' for a regular card. */
export function foilSuffix(imgFile: string): string {
  return isFoil(imgFile) ? " · Foil" : "";
}
