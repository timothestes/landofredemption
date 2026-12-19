import { splitBrigades } from "@/lib/tournament/brigades";

/**
 * The Paragons, and how a deck is counted against one (Paragon Format Rules 1.3, December 2026).
 *
 * The numbers are read off the cards in the December 2026 release. Kept by hand: the spreadsheet the old
 * list was generated from still holds the 42 Paragons this release replaced.
 */

export interface ParagonRequirement {
  /** A card of any one of these brigades counts. */
  brigades: string[];
  /** The fewest such cards the deck and Reserve must hold together. */
  min: number;
}

export interface Paragon {
  name: string;
  /** In card order: a good brigade, a pair of good brigades, an evil brigade, a pair of evil brigades. */
  requirements: ParagonRequirement[];
}

function paragon(
  name: string,
  goodMin: number, good: string,
  goodPairMin: number, goodPair: string,
  evilMin: number, evil: string,
  evilPairMin: number, evilPair: string,
): Paragon {
  return {
    name,
    requirements: [
      { brigades: [good], min: goodMin },
      { brigades: goodPair.split("/"), min: goodPairMin },
      { brigades: [evil], min: evilMin },
      { brigades: evilPair.split("/"), min: evilPairMin },
    ],
  };
}

export const PARAGONS: Paragon[] = [
  paragon("Aaron", 10, "Clay", 8, "Gold/White", 9, "Gray", 7, "Brown/Pale Green"),
  paragon("Abigail", 9, "Purple", 9, "Clay/Green", 9, "Crimson", 7, "Black/Brown"),
  paragon("Abraham", 9, "Blue", 9, "Gold/Green", 8, "Black", 8, "Brown/Pale Green"),
  paragon("Adam", 9, "Silver", 9, "Blue/Clay", 8, "Pale Green", 8, "Crimson/Orange"),
  paragon("Agabus", 10, "Green", 8, "Clay/White", 9, "Orange", 7, "Black/Pale Green"),
  paragon("Agur", 10, "Purple", 8, "Blue/White", 8, "Crimson", 8, "Black/Pale Green"),
  paragon("Ahimaaz", 9, "Clay", 9, "Blue/Purple", 9, "Black", 7, "Brown/Crimson"),
  paragon("Andrew", 10, "Purple", 8, "Green/Silver", 8, "Gray", 8, "Crimson/Orange"),
  paragon("Antipas", 9, "White", 9, "Clay/Silver", 8, "Gray", 8, "Orange/Pale Green"),
  paragon("Bartimaeus", 9, "Gold", 9, "Purple/White", 9, "Orange", 7, "Crimson/Pale Green"),
  paragon("Benaiah", 9, "Purple", 9, "Clay/Gold", 8, "Pale Green", 8, "Black/Brown"),
  paragon("Bezalel", 10, "White", 8, "Blue/Clay", 8, "Orange", 8, "Brown/Gray"),
  paragon("Boaz", 10, "White", 8, "Blue/Gold", 8, "Black", 8, "Brown/Pale Green"),
  paragon("Caleb", 9, "Gold", 9, "Blue/White", 9, "Black", 7, "Crimson/Pale Green"),
  paragon("Chenaniah", 10, "White", 8, "Green/Purple", 8, "Crimson", 8, "Brown/Pale Green"),
  paragon("Cornelius", 10, "Silver", 8, "Clay/Gold", 9, "Gray", 7, "Orange/Pale Green"),
  paragon("Dan", 9, "Blue", 9, "Gold/Silver", 9, "Brown", 7, "Black/Gray"),
  paragon("Daniel", 9, "White", 9, "Green/Silver", 8, "Brown", 8, "Crimson/Orange"),
  paragon("David", 9, "Green", 9, "Purple/White", 8, "Brown", 8, "Black/Crimson"),
  paragon("Deborah", 9, "Gold", 9, "Green/Silver", 8, "Gray", 8, "Black/Crimson"),
  paragon("Esther", 10, "Purple", 8, "Gold/White", 9, "Brown", 7, "Crimson/Orange"),
  paragon("Eve", 9, "Blue", 9, "Clay/Gold", 8, "Crimson", 8, "Black/Pale Green"),
  paragon("Ezekiel", 9, "Silver", 9, "Clay/Green", 9, "Crimson", 7, "Orange/Pale Green"),
  paragon("Gideon", 10, "Gold", 8, "Blue/Silver", 8, "Orange", 8, "Black/Brown"),
  paragon("Habakkuk", 9, "Green", 9, "Silver/White", 9, "Crimson", 7, "Orange/Pale Green"),
  paragon("Hannah", 10, "Green", 8, "Clay/Gold", 9, "Gray", 7, "Black/Pale Green"),
  paragon("Isaiah", 10, "Silver", 8, "Green/White", 9, "Pale Green", 7, "Brown/Crimson"),
  paragon("Jacob", 10, "Silver", 8, "Blue/Gold", 8, "Crimson", 8, "Gray/Pale Green"),
  paragon("Jairus", 10, "Gold", 8, "Purple/White", 9, "Gray", 7, "Crimson/Orange"),
  paragon("James", 10, "Purple", 8, "Blue/White", 9, "Pale Green", 7, "Crimson/Gray"),
  paragon("Jephthah", 10, "Gold", 8, "Blue/White", 9, "Pale Green", 7, "Brown/Crimson"),
  paragon("Jeremiah", 10, "Green", 8, "Clay/Silver", 9, "Brown", 7, "Crimson/Gray"),
  paragon("Job", 10, "Silver", 8, "Blue/Green", 9, "Brown", 7, "Crimson/Orange"),
  paragon("Joel", 10, "Green", 8, "Clay/Gold", 9, "Black", 7, "Orange/Pale Green"),
  paragon("John", 10, "Silver", 8, "Green/Purple", 9, "Orange", 7, "Gray/Pale Green"),
  paragon("Jonathan", 10, "Purple", 8, "Gold/Green", 8, "Orange", 8, "Black/Brown"),
  paragon("Joseph", 10, "Blue", 8, "Green/Silver", 9, "Pale Green", 7, "Brown/Crimson"),
  paragon("Joshua", 10, "Gold", 8, "Silver/White", 9, "Brown", 7, "Black/Gray"),
  paragon("Judah", 10, "Blue", 8, "Green/Purple", 9, "Brown", 7, "Crimson/Pale Green"),
  paragon("Lazarus", 10, "White", 8, "Purple/Silver", 8, "Pale Green", 8, "Black/Orange"),
  paragon("Lot", 10, "Silver", 8, "Blue/Purple", 9, "Black", 7, "Brown/Pale Green"),
  paragon("Luke", 9, "Clay", 9, "Gold/Silver", 9, "Orange", 7, "Crimson/Gray"),
  paragon("Malachi", 9, "Green", 9, "Blue/Gold", 9, "Orange", 7, "Crimson/Gray"),
  paragon("Melchizedek", 9, "Blue", 9, "Clay/Purple", 8, "Pale Green", 8, "Black/Gray"),
  paragon("Meshach", 9, "Silver", 9, "Blue/White", 8, "Orange", 8, "Black/Brown"),
  paragon("Miriam", 9, "White", 9, "Clay/Green", 9, "Pale Green", 7, "Brown/Crimson"),
  paragon("Moses", 10, "White", 8, "Clay/Gold", 9, "Brown", 7, "Gray/Pale Green"),
  paragon("Nathan", 10, "Green", 8, "Gold/Purple", 8, "Pale Green", 8, "Black/Brown"),
  paragon("Noah", 10, "Blue", 8, "Green/Purple", 9, "Crimson", 7, "Orange/Pale Green"),
  paragon("Obadiah", 10, "Green", 8, "Blue/Clay", 9, "Crimson", 7, "Black/Brown"),
  paragon("Paul", 9, "Clay", 9, "Green/Purple", 9, "Gray", 7, "Black/Pale Green"),
  paragon("Peter", 9, "Purple", 9, "Clay/Silver", 9, "Orange", 7, "Gray/Pale Green"),
  paragon("Phinehas", 10, "Clay", 8, "Gold/White", 8, "Brown", 8, "Crimson/Gray"),
  paragon("Priscilla", 10, "Clay", 8, "Blue/White", 8, "Orange", 8, "Black/Crimson"),
  paragon("Rachel", 10, "Blue", 8, "Silver/White", 9, "Gray", 7, "Orange/Pale Green"),
  paragon("Rahab", 10, "Gold", 8, "Purple/Silver", 9, "Black", 7, "Brown/Orange"),
  paragon("Reuben", 10, "Blue", 8, "Purple/White", 9, "Orange", 7, "Brown/Gray"),
  paragon("Rhoda", 10, "Clay", 8, "Green/Silver", 9, "Pale Green", 7, "Brown/Crimson"),
  paragon("Ruth", 10, "White", 8, "Gold/Green", 9, "Gray", 7, "Black/Brown"),
  paragon("Samson", 10, "Gold", 8, "Blue/Silver", 9, "Crimson", 7, "Black/Brown"),
  paragon("Samuel", 9, "Gold", 9, "Green/Purple", 8, "Brown", 8, "Black/Crimson"),
  paragon("Sarah", 10, "Blue", 8, "Purple/White", 8, "Black", 8, "Brown/Crimson"),
  paragon("Simeon", 9, "Green", 9, "Silver/White", 9, "Pale Green", 7, "Gray/Orange"),
  paragon("Solomon", 9, "Purple", 9, "Clay/White", 8, "Black", 8, "Brown/Pale Green"),
  paragon("Stephen", 9, "White", 9, "Clay/Purple", 8, "Black", 8, "Crimson/Gray"),
  paragon("Timothy", 9, "Clay", 9, "Gold/White", 9, "Crimson", 7, "Black/Gray"),
  paragon("Titus", 10, "Clay", 8, "Silver/White", 9, "Black", 7, "Orange/Pale Green"),
  paragon("Uriah", 10, "Purple", 8, "Blue/Gold", 9, "Black", 7, "Brown/Gray"),
  paragon("Zadok", 10, "Clay", 8, "Purple/Silver", 8, "Crimson", 8, "Brown/Gray"),
  paragon("Zechariah", 9, "Silver", 9, "Blue/Green", 8, "Gray", 8, "Black/Brown"),
];

export function getParagonByName(name: string): Paragon | undefined {
  return PARAGONS.find((p) => p.name.toLowerCase() === name.toLowerCase());
}

/** What is wrong with a deck's choice of Paragon, or null when it names a current one. */
export function paragonChoiceProblem(name: string | null | undefined): string | null {
  if (!name) return "No Paragon chosen. Choose one in the deck builder.";
  return getParagonByName(name) ? null : `${name} isn't a current Paragon. Choose another one in the deck builder.`;
}

/**
 * The card image. Abishai and Claudia left in December 2026 but keep theirs, for the decks that still name them. The
 * "Paragon <Name>.png" files beside them are the old art, which two published articles show.
 */
export function paragonImageUrl(name: string): string {
  return `/paragons/${name}.webp`;
}

export interface ParagonCountedCard {
  brigade: string;
  alignment: string;
  quantity: number;
}

// A rainbow card's brigades. Red, Teal and evil Gold do not exist in this format.
const RAINBOW_GOOD = ["Blue", "Clay", "Gold", "Green", "Purple", "Silver", "White"];
const RAINBOW_EVIL = ["Black", "Brown", "Crimson", "Gray", "Orange", "Pale Green"];

function brigadesOf(card: ParagonCountedCard): string[] {
  // "Green (Pale Green)" is a two-sided card: it has both brigades, so it counts as both.
  const brigades = splitBrigades(card.brigade.replace(/[()]/g, "/"));
  if (!brigades.includes("Multi")) return brigades;
  return card.alignment === "Evil" ? RAINBOW_EVIL : RAINBOW_GOOD;
}

/**
 * How many of the cards count toward each requirement, in the Paragon's own order. A card counts toward every
 * requirement it matches, but once toward each: a Clay and Gold Hero is one card for "Clay or Gold".
 */
export function countParagonRequirements(paragon: Paragon, cards: ParagonCountedCard[]): number[] {
  const counts = paragon.requirements.map(() => 0);
  for (const card of cards) {
    const brigades = brigadesOf(card);
    paragon.requirements.forEach((r, i) => {
      if (r.brigades.some((b) => brigades.includes(b))) counts[i] += card.quantity;
    });
  }
  return counts;
}

/** One sentence for each requirement the cards fall short of. */
export function paragonShortfalls(paragon: Paragon, cards: ParagonCountedCard[]): string[] {
  const counts = countParagonRequirements(paragon, cards);
  return paragon.requirements.flatMap((r, i) =>
    counts[i] >= r.min
      ? []
      : [`${paragon.name} needs at least ${r.min} ${r.brigades.join(" or ")} cards. You have ${counts[i]}.`],
  );
}
