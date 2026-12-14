import { SET_YEARS } from "./setYears";

/**
 * The card sets, as players know them, for the /sets page, the deck builder's
 * Set filter, and the set name on a card. Newest first; Promo and Fundraiser,
 * which span many years, last.
 *
 * Each entry covers one or more catalog `officialSet` names: an alternate
 * border printing, a K/L "1st Print", a token set and `Promo2026` sit under
 * their parent set (the builder's AB and 1st Print toggles still decide which
 * printing shows). Everything else is its own entry, so Main and Main
 * Unlimited stay apart: folding a reprint would show every card twice.
 *
 * A new catalog set fails lib/cards/__tests__/sets.test.ts until it has an
 * entry here. Pictures come from scripts/build-set-pictures.mjs.
 *
 * No card data is imported here: this ships in the deck builder's bundle.
 */

/**
 * - `mask`: a one-colour set symbol, painted in the theme's text colour.
 * - `image`: a coloured symbol, or a pack or box photo.
 * - `card`: no symbol or photo, so one card from the set stands in.
 */
export type SetPicture =
  | { kind: "mask"; src: string }
  | { kind: "image"; src: string }
  | { kind: "card"; imgFile: string };

export interface CardSet {
  /** URL key: `?set=<slug>`. */
  slug: string;
  name: string;
  /** The catalog `officialSet` names this set covers. */
  officialSets: readonly string[];
  /** The `SET_YEARS` key its year comes from; absent when it has no one year. */
  yearCode?: string;
  picture: SetPicture;
  /** Your Turn Games product handle, where YTG sells the set. */
  ytg?: string;
}

const mask = (file: string): SetPicture => ({ kind: "mask", src: `/sets/${file}` });
const image = (file: string): SetPicture => ({ kind: "image", src: `/sets/${file}` });
const card = (imgFile: string): SetPicture => ({ kind: "card", imgFile });

export const CARD_SETS: readonly CardSet[] = [
  { slug: "end-of-times", name: "End of Times", officialSets: ["End of Times"], yearCode: "EoT", picture: mask("end-of-times.png"), ytg: "end-of-times-sets" },
  { slug: "roots-2", name: "Roots 2", officialSets: ["Roots 2"], yearCode: "RR2", picture: card("225-Kings-Sword") },
  { slug: "times-to-come", name: "Times to Come", officialSets: ["Times to Come", "Times to Come (Alternate Border)"], yearCode: "T2C", picture: image("times-to-come.webp"), ytg: "times-to-come-sets" },
  { slug: "israels-inheritance", name: "Israel's Inheritance", officialSets: ["Israel's Inheritance"], yearCode: "II", picture: image("israels-inheritance.webp"), ytg: "israels-inheritance-sets" },
  { slug: "israels-rebellion", name: "Israel's Rebellion", officialSets: ["Israel's Rebellion"], yearCode: "IR", picture: mask("israels-rebellion.png"), ytg: "israels-rebellion-sets" },
  { slug: "roots", name: "Roots", officialSets: ["Roots"], yearCode: "RR", picture: image("roots.png"), ytg: "roots-complete-set" },
  { slug: "k-starter", name: "K Starter", officialSets: ["K Starter", "K Starter (1st Print)"], yearCode: "K", picture: image("k-l-starters.webp"), ytg: "k-l-starter-decks-israels-deliverance" },
  { slug: "l-starter", name: "L Starter", officialSets: ["L Starter", "L Starter (1st Print)"], yearCode: "L", picture: image("k-l-starters.webp"), ytg: "k-l-starter-decks-israels-deliverance" },
  { slug: "gospel-of-christ", name: "Gospel of Christ", officialSets: ["Gospel of Christ", "Gospel of Christ Token"], yearCode: "GoC", picture: image("gospel-of-christ.png"), ytg: "gospel-of-christ-complete-set" },
  { slug: "i-j-plus", name: "I/J+", officialSets: ["I/J+"], yearCode: "I/J+", picture: image("i-j-starters.webp"), ytg: "i-j-starter-decks-1" },
  { slug: "lineage-of-christ", name: "Lineage of Christ", officialSets: ["Lineage of Christ"], yearCode: "LoC", picture: image("lineage-of-christ.png"), ytg: "lineage-of-christ" },
  { slug: "prophecies-of-christ", name: "Prophecies of Christ", officialSets: ["Prophecies of Christ", "Prophecies of Christ Token"], yearCode: "PoC", picture: mask("prophecies-of-christ.png"), ytg: "prophecies-of-christ-complete-set-pre-order" },
  { slug: "fall-of-man", name: "Fall of Man", officialSets: ["Fall of Man"], yearCode: "FoM", picture: mask("fall-of-man.png"), ytg: "fall-of-man-complete-set" },
  { slug: "revelation-of-john", name: "Revelation of John", officialSets: ["Revelation of John", "Revelation of John (Alternate Border)"], yearCode: "RoJ", picture: mask("revelation-of-john.png"), ytg: "revelation-of-john-complete-set" },
  { slug: "cloud-of-witnesses", name: "Cloud of Witnesses", officialSets: ["Cloud of Witnesses", "Cloud of Witnesses (Alternate Border)"], yearCode: "CoW", picture: mask("cloud-of-witnesses.png"), ytg: "cloud-of-witnesses-complete-set" },
  { slug: "persecuted-church", name: "Persecuted Church", officialSets: ["Persecuted Church"], yearCode: "TPC", picture: mask("persecuted-church.png"), ytg: "persecuted-church-complete-set" },
  { slug: "early-church", name: "Early Church", officialSets: ["Early Church"], yearCode: "TEC", picture: mask("early-church.png"), ytg: "early-church-complete-set" },
  { slug: "i", name: "I", officialSets: ["I"], yearCode: "I", picture: image("i-j-starters.webp"), ytg: "i-j-starter-decks-1" },
  { slug: "j", name: "J", officialSets: ["J"], yearCode: "J", picture: image("i-j-starters.webp"), ytg: "i-j-starter-decks-1" },
  { slug: "disciples", name: "Disciples", officialSets: ["Disciples"], yearCode: "Di", picture: mask("disciples.png"), ytg: "disciples-complete-set" },
  { slug: "thesaurus-ex-preteritus", name: "Thesaurus ex Preteritus", officialSets: ["Thesaurus ex Preteritus"], yearCode: "TxP", picture: mask("thesaurus-ex-preteritus.png"), ytg: "thesaurus-ex-preteritus-complete-set" },
  { slug: "rock-of-ages", name: "Rock of Ages", officialSets: ["Rock of Ages"], yearCode: "RoA", picture: mask("rock-of-ages.png"), ytg: "rock-of-ages-complete-set" },
  { slug: "faith-of-our-fathers", name: "Faith of Our Fathers", officialSets: ["Faith of Our Fathers"], yearCode: "FoOF", picture: mask("faith-of-our-fathers.png"), ytg: "faith-of-our-fathers-complete-set" },
  { slug: "priests", name: "Priests", officialSets: ["Priests"], yearCode: "Pri", picture: mask("priests.png"), ytg: "priests-complete-set" },
  { slug: "10th-anniversary", name: "10th Anniversary", officialSets: ["10th Anniversary"], yearCode: "10A", picture: card("Son_of_God_(G)") },
  { slug: "angel-wars", name: "Angel Wars", officialSets: ["Angel Wars"], yearCode: "AW", picture: mask("angel-wars.png"), ytg: "angel-wars-complete-set" },
  { slug: "3rd-edition", name: "3rd Edition", officialSets: ["3rd Edition"], yearCode: "3E", picture: card("Angel_of_the_Lord_(E)") },
  { slug: "kings", name: "Kings", officialSets: ["Kings"], yearCode: "Ki", picture: mask("kings.png"), ytg: "kings-complete-set" },
  { slug: "patriarchs", name: "Patriarchs", officialSets: ["Patriarchs"], yearCode: "Pat", picture: mask("patriarchs.png"), ytg: "patriarchs-complete-set" },
  { slug: "2nd-edition-revised", name: "2nd Edition Revised", officialSets: ["2nd Edition Revised"], yearCode: "2ER", picture: card("Holy_of_Holies_(DL)") },
  { slug: "apostles", name: "Apostles", officialSets: ["Apostles"], yearCode: "Ap", picture: mask("apostles.png"), ytg: "apostles-complete-set" },
  { slug: "2nd-edition", name: "2nd Edition", officialSets: ["2nd Edition"], yearCode: "2E", picture: card("Son_of_God_(C)") },
  { slug: "warriors", name: "Warriors", officialSets: ["Warriors"], yearCode: "War", picture: mask("warriors.png"), ytg: "warriors-complete-set" },
  { slug: "women", name: "Women", officialSets: ["Women"], yearCode: "Wom", picture: mask("women.png"), ytg: "women-complete-set" },
  { slug: "prophets", name: "Prophets", officialSets: ["Prophets"], yearCode: "Prp", picture: mask("prophets.png"), ytg: "prophets-complete-set" },
  { slug: "main", name: "Main", officialSets: ["Main"], yearCode: "Main", picture: mask("original.png"), ytg: "original-limited-unlimited-complete-set" },
  { slug: "main-unlimited", name: "Main Unlimited", officialSets: ["Main Unlimited"], yearCode: "Main UL", picture: mask("original.png"), ytg: "original-limited-unlimited-complete-set" },
  { slug: "1st-edition", name: "1st Edition", officialSets: ["1st Edition"], yearCode: "1E", picture: card("Angel_of_the_Lord_(A)") },
  { slug: "1st-edition-unlimited", name: "1st Edition Unlimited", officialSets: ["1st Edition Unlimited"], yearCode: "1EU", picture: card("Burial_(B)") },
  { slug: "promo", name: "Promo", officialSets: ["Promo", "Promo2026", "Promo Token"], picture: card("Angel-of-God") },
  { slug: "fundraiser", name: "Fundraiser", officialSets: ["Fundraiser"], picture: card("FR-Crowds-Choice-foil") },
];

const BY_SLUG = new Map(CARD_SETS.map((s) => [s.slug, s]));
const BY_OFFICIAL_SET = new Map(CARD_SETS.flatMap((s) => s.officialSets.map((o) => [o, s] as const)));

export function setBySlug(slug: string): CardSet | undefined {
  return BY_SLUG.get(slug);
}

export function setForOfficialSet(officialSet: string): CardSet | undefined {
  return BY_OFFICIAL_SET.get(officialSet);
}

export function setYear(set: CardSet): number | null {
  return set.yearCode === undefined ? null : (SET_YEARS[set.yearCode] ?? null);
}

/** "2020s" … "1990s", or "Promos" for a set with no single year. */
export function setGroup(set: CardSet): string {
  const year = setYear(set);
  return year === null ? "Promos" : `${Math.floor(year / 10) * 10}s`;
}

/** CARD_SETS in runs of one decade (it is already newest first). */
export const CARD_SET_GROUPS: readonly { label: string; sets: CardSet[] }[] = CARD_SETS.reduce<
  { label: string; sets: CardSet[] }[]
>((groups, set) => {
  const label = setGroup(set);
  const last = groups[groups.length - 1];
  if (last?.label === label) last.sets.push(set);
  else groups.push({ label, sets: [set] });
  return groups;
}, []);

/** The deck builder showing this set. Legality goes to Unlimited: the builder
 *  opens on Limited, which would show an old set as empty. */
export function setBrowseHref(slug: string): string {
  return `/decklist/card-search?set=${encodeURIComponent(slug)}&legality=Unlimited`;
}

/** The set's plain-text card list (app/sets/[slug]/card-list.txt). */
export function setCardListHref(slug: string): string {
  return `/sets/${encodeURIComponent(slug)}/card-list.txt`;
}

export function ytgUrl(handle: string): string {
  return `https://www.yourturngames.biz/products/${handle}`;
}

/** `?set=` as slugs: unknown ones dropped, repeats removed, order kept. */
export function parseSetParam(raw: string | null): string[] {
  if (!raw) return [];
  const slugs = raw.split(",").map((s) => s.trim()).filter((s) => BY_SLUG.has(s));
  return [...new Set(slugs)];
}

/**
 * The deck builder's filters after picking a set: the set is added once, and
 * Limited (the builder's default) becomes Unlimited so an old set isn't empty.
 * Any other legality mode was chosen on purpose and stays.
 */
export function withSetPicked<L extends string>(
  sets: readonly string[],
  slug: string,
  legality: L,
): { sets: string[]; legality: L | "Unlimited" } {
  return {
    sets: sets.includes(slug) ? [...sets] : [...sets, slug],
    legality: legality === "Limited" ? "Unlimited" : legality,
  };
}

/** Every catalog `officialSet` name the given sets cover. */
export function officialSetsFor(slugs: readonly string[]): Set<string> {
  return new Set(slugs.flatMap((slug) => BY_SLUG.get(slug)?.officialSets ?? []));
}
