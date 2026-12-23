import { stripFoil } from "@/lib/cards/foil";

/** A deck card as the cover pick sees it. No catalog import, so the deck builder can use this client side. */
export type CoverCandidate = {
  imgFile?: string | null;
  name?: string | null;
  type?: string | null;
  zone: string;
  quantity: number;
};

const HERO_TYPES = ["Hero", "HC", "Hero Character"];
const EVIL_TYPES = ["Evil Character", "EC"];

/**
 * The cards a player can choose a cover from: the main deck and the Reserve, one entry per image
 * (a foil has its regular card's), main-deck entries first.
 */
export function coverChoices<T extends { zone: string; quantity: number }>(
  cards: T[],
  imgFileOf: (card: T) => string | null | undefined,
): T[] {
  const seen = new Set<string>();
  return ["main", "reserve"]
    .flatMap((zone) => cards.filter((c) => c.zone === zone && c.quantity > 0))
    .filter((c) => {
      const file = stripFoil(imgFileOf(c) ?? "");
      if (!file || seen.has(file)) return false;
      seen.add(file);
      return true;
    });
}

/**
 * A deck's two cover cards. A chosen cover stays while its card is still in the main deck or Reserve, in
 * its new printing if the player swapped printings (`nameOf` names a cover's image file). A slot that is
 * empty, or whose card was cut (or moved to the maybeboard), gets the builder's pick for that slot: the
 * first Hero for cover 1, the first Evil Character for cover 2, else the first main-deck card the other
 * cover isn't already showing.
 */
export function pickCovers(
  chosen: readonly [string | null | undefined, string | null | undefined],
  cards: CoverCandidate[],
  nameOf: (imgFile: string) => string | undefined = () => undefined,
): [string | null, string | null] {
  const choices = coverChoices(cards, (c) => c.imgFile).map((c) => ({ ...c, imgFile: stripFoil(c.imgFile!) }));
  const main = choices.filter((c) => c.zone === "main");
  const keep = (chosenFile: string | null | undefined) => {
    if (!chosenFile) return null;
    const file = stripFoil(chosenFile);
    if (choices.some((c) => c.imgFile === file)) return file;
    const name = nameOf(file);
    return (name && choices.find((c) => c.name === name)?.imgFile) || null;
  };
  const pick = (types: string[], other: string | null) =>
    (main.find((c) => types.includes(c.type ?? "") && c.imgFile !== other) ??
      main.find((c) => c.imgFile !== other))?.imgFile ?? null;

  const kept1 = keep(chosen[0]);
  const kept2 = keep(chosen[1]);
  const cover1 = kept1 ?? pick(HERO_TYPES, kept2);
  const cover2 = kept2 ?? pick(EVIL_TYPES, cover1);
  return [cover1, cover2];
}
