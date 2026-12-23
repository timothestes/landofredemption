/**
 * Canonical "default" card sort order, shared by every surface that lists
 * cards (deckbuilder, public deck view, exports, Forge, play-area reserve
 * browsing, collection). Pure and dependency-free — no card data imports —
 * so it can be bundled anywhere and mirrored 1:1 in the sister Python API.
 *
 * Order (the design team's print order): Dominants (neutral/dual, good,
 * evil), Artifacts, Covenants, Curses, Cities, Fortresses, Sites, Lost Souls
 * (biblical reference order), dual characters/enhancements (characters,
 * character+enhancement dual-types, enhancements — each strength
 * descending), Good brigades, Evil brigades, then everything else.
 *
 * Brigade-grouped sections (Covenants, Curses, Cities, Sites, Good, Evil)
 * put MULTI FIRST — any card with 2+ brigades or a literal "Multi" — then
 * single brigades alphabetically by color. Inside a Good/Evil brigade:
 * characters (strength descending) then enhancements (strength descending).
 * Covenants and Curses also sort strength descending inside a brigade;
 * Cities and Sites go straight to name. Same-strength ties go by toughness
 * descending, then name. Validated against Times to Come and Israel's
 * Inheritance, whose card-data file order is the print order.
 *
 * Alphabetical tie-breaks ignore a leading "The " (confirmed against real
 * print-number order in Times to Come, Revelation of John, and Israel's
 * Rebellion — e.g. "The Book of Knowledge" prints between "Abomination..."
 * and "Darius' Decree", i.e. alphabetized as "Book of Knowledge").
 *
 * `compareCardsEndOfTimes` is a validated one-off for that single set (real
 * print numbers, not a generalizable rule — see app/forge/lib/cardOrder.ts
 * for where it's applied): it counts a leading "The" as a real word ("The
 * Book of Life" prints after "Letters to Thessalonica", not before).
 * Same-strength ties break by toughness descending, as in every other set
 * (Stand Firm 2/5 prints 49, Risen by Christ 2/3 prints 50).
 * It also hand-orders the set's five Dominants (Alpha and Omega is card 1,
 * dual-icon Armageddon card 3) and puts card 148, the alternate-art Alpha
 * and Omega [148], last. `sortCardsDefault` applies it to End of
 * Times catalog cards (set code "EoT") in the deck builder.
 *
 * Cards with a printed card number (`number`, carried by Forge releases and,
 * for older sets, scripts/data/card-numbers.json) list by it in a list of
 * their set alone, End of Times in any list (`sortByCardDefault`). In End of
 * Times plain numbers decide
 * and its Legacy reprints L1-L4 fall back to its rules, which is why the End
 * of Times rules stay (`comparePrintedNumbers`); an older set lists its plain
 * numbers, then each lettered run (Legacy Rares "LR19"…, a starter deck's
 * "L1"…) in turn (`compareSetPrintRun`).
 *
 * The comparator degrades gracefully: given only `name` + `type` it still
 * yields section order then alphabetical.
 */

import { isFoil, stripFoil } from "./foil";

export interface SortableCard {
  name: string;
  type: string;
  brigade?: string;
  alignment?: string;
  strength?: string;
  toughness?: string;
  reference?: string;
}

// Brigade orders: Multi first, then alphabetical by color. "Gold" covers
// Good Gold / Evil Gold per the list it appears in.
export const GOOD_BRIGADE_ORDER = [
  "Multi", "Blue", "Clay", "Gold", "Green", "Purple", "Red", "Silver", "Teal", "White",
] as const;

export const EVIL_BRIGADE_ORDER = [
  "Multi", "Black", "Brown", "Crimson", "Gold", "Gray", "Orange", "Pale Green",
] as const;

// Sections whose cards can carry either alignment's colors (Covenants, Curses,
// Cities, Sites) group by this merged order — the same rule, both palettes.
const ALL_BRIGADE_ORDER = [
  "Multi", "Black", "Blue", "Brown", "Clay", "Crimson", "Gold", "Gray", "Green",
  "Orange", "Pale Green", "Purple", "Red", "Silver", "Teal", "White",
] as const;

// Books as they appear in card data (Roman numerals, "Psalms").
export const BIBLE_BOOK_ORDER = [
  "Genesis", "Exodus", "Leviticus", "Numbers", "Deuteronomy", "Joshua",
  "Judges", "Ruth", "I Samuel", "II Samuel", "I Kings", "II Kings",
  "I Chronicles", "II Chronicles", "Ezra", "Nehemiah", "Esther", "Job",
  "Psalms", "Proverbs", "Ecclesiastes", "Song of Solomon", "Isaiah",
  "Jeremiah", "Lamentations", "Ezekiel", "Daniel", "Hosea", "Joel", "Amos",
  "Obadiah", "Jonah", "Micah", "Nahum", "Habakkuk", "Zephaniah", "Haggai",
  "Zechariah", "Malachi", "Matthew", "Mark", "Luke", "John", "Acts",
  "Romans", "I Corinthians", "II Corinthians", "Galatians", "Ephesians",
  "Philippians", "Colossians", "I Thessalonians", "II Thessalonians",
  "I Timothy", "II Timothy", "Titus", "Philemon", "Hebrews", "James",
  "I Peter", "II Peter", "I John", "II John", "III John", "Jude",
  "Revelation",
] as const;

// ---------------------------------------------------------------------------
// Section ranks
// ---------------------------------------------------------------------------

const SECTION_DOMINANT = 0;
const SECTION_ARTIFACT = 1;
const SECTION_COVENANT = 2;
const SECTION_CURSE = 3;
const SECTION_CITY = 4;
const SECTION_FORTRESS = 5;
const SECTION_SITE = 6;
const SECTION_LOST_SOUL = 7;
const SECTION_DUAL = 8;
const SECTION_GOOD = 9;
const SECTION_EVIL = 10;
const SECTION_MISC = 11;
// End of Times only: card 148, the alternate-art Alpha and Omega, prints
// after every other numbered card.
const SECTION_EOT_LAST = 12;

// Normalize a type/brigade token for matching: lowercase, drop spaces/hyphens.
// Handles both raw carddata forms ("Evil Character", "Lost Soul", "Pale Green")
// and Forge forms ("EvilCharacter", "LostSoul", "PaleGreen").
function norm(s: string): string {
  return s.toLowerCase().replace(/[\s-]+/g, "");
}

// Lowercased alphabetization key for a card name, ignoring a leading "The "
// the way the designers do (see module docstring) unless `literalArticles`
// is set, in which case "The" sorts as a real word. "Theodore..." is left
// alone either way — only a standalone leading "The" article is stripped.
function alphaKey(name: string | undefined, literalArticles: boolean = false): string {
  const n = (name ?? "").toLowerCase();
  return literalArticles === true ? n : n.replace(/^the\s+/, "");
}

const GOOD_CHAR_TYPES = new Set(["hero", "heroes", "herocharacter", "hc", "goodcharacter", "gc"]);
const GOOD_ENH_TYPES = new Set(["ge", "goodenhancement", "goodenhancements"]);
const EVIL_CHAR_TYPES = new Set(["evilcharacter", "evilcharacters", "ec"]);
const EVIL_ENH_TYPES = new Set(["ee", "evilenhancement", "evilenhancements"]);

function isGoodSideType(part: string): boolean {
  const n = norm(part);
  if (GOOD_CHAR_TYPES.has(n) === true) return true;
  return GOOD_ENH_TYPES.has(n);
}

function isEvilSideType(part: string): boolean {
  const n = norm(part);
  if (EVIL_CHAR_TYPES.has(n) === true) return true;
  return EVIL_ENH_TYPES.has(n);
}

function typeParts(type: string): string[] {
  // Split on "/" and trim — handles "Fortress / Evil Character".
  return type.split("/").map((p) => p.trim()).filter((p) => p !== "");
}

// ---------------------------------------------------------------------------
// Brigade parsing
// ---------------------------------------------------------------------------

// Unambiguously good/evil brigade tokens (normalized). "gold" and "multi"
// appear in both alignments so they can't prove dual-ness on their own.
const GOOD_ONLY_TOKENS = new Set(["blue", "clay", "goodgold", "green", "purple", "red", "silver", "teal", "white"]);
const EVIL_ONLY_TOKENS = new Set(["black", "brown", "crimson", "evilgold", "gray", "orange", "palegreen"]);

// Normalized token → canonical name as it appears in the order arrays.
const CANONICAL_BRIGADE: Record<string, string> = {
  blue: "Blue", clay: "Clay", gold: "Gold", goodgold: "Gold", evilgold: "Gold",
  green: "Green", multi: "Multi", purple: "Purple", red: "Red", silver: "Silver",
  teal: "Teal", white: "White", black: "Black", brown: "Brown", crimson: "Crimson",
  gray: "Gray", orange: "Orange", palegreen: "Pale Green",
};

interface BrigadeInfo {
  tokens: string[]; // trimmed raw tokens, paren segments stripped
  spansAnd: boolean; // remainder contained " and " → spans both alignments
}

function parseBrigade(raw: string): BrigadeInfo {
  const parenMatch = /\(([^)]*)\)/.exec(raw);
  let stripped = raw.replace(/\([^)]*\)/g, "").trim();
  // "(Gold/Red)" alone → fall back to the paren content.
  if (stripped === "" && parenMatch !== null) stripped = parenMatch[1].trim();
  const spansAnd = / and /i.test(stripped);
  const tokens = stripped
    .split(/\/|\band\b/i)
    .map((t) => t.trim())
    .filter((t) => t !== "");
  return { tokens, spansAnd };
}

function brigadeSpansBothAlignments(info: BrigadeInfo): boolean {
  if (info.spansAnd === true) return true;
  let anyGood = false;
  let anyEvil = false;
  for (const t of info.tokens) {
    const n = norm(t);
    if (GOOD_ONLY_TOKENS.has(n) === true) anyGood = true;
    if (EVIL_ONLY_TOKENS.has(n) === true) anyEvil = true;
  }
  return anyGood === true && anyEvil === true;
}

// ---------------------------------------------------------------------------
// Per-section subkeys
// ---------------------------------------------------------------------------

// First integer in the strength string ("4 (0)" → 4, "-1" → -1);
// null for "X" / "*" / "" — those sort after all numbered cards.
function strengthValue(strength: string | undefined): number | null {
  const m = /-?\d+/.exec(strength ?? "");
  if (m === null) return null;
  return parseInt(m[0], 10);
}

// Longest-prefix book match — required so "II Kings" doesn't half-match
// "I Kings"-style confusions and "I John"/"II John"/"III John" win over "John".
function referenceKey(reference: string | undefined): { book: number; chapter: number; verse: number } {
  const ref = (reference ?? "").trim();
  const refLower = ref.toLowerCase();
  let bookIdx = -1;
  let matchLen = 0;
  for (let i = 0; i < BIBLE_BOOK_ORDER.length; i++) {
    const book = BIBLE_BOOK_ORDER[i].toLowerCase();
    if (refLower.startsWith(book) === true && book.length > matchLen) {
      bookIdx = i;
      matchLen = book.length;
    }
  }
  // Singular "Psalm 23:1" counts as Psalms (only when "Psalms" itself missed).
  if (bookIdx === -1 && refLower.startsWith("psalm") === true) {
    bookIdx = BIBLE_BOOK_ORDER.indexOf("Psalms");
    matchLen = "psalm".length;
  }
  if (bookIdx === -1) {
    // Unknown book / empty reference → after all known books.
    return { book: BIBLE_BOOK_ORDER.length, chapter: 0, verse: 0 };
  }
  const m = /(\d+)\s*:\s*(\d+)/.exec(ref.slice(matchLen));
  return {
    book: bookIdx,
    chapter: m !== null ? parseInt(m[1], 10) : 0,
    verse: m !== null ? parseInt(m[2], 10) : 0,
  };
}

// Rank of the card's brigade group within an order array. Multi — a literal
// "Multi" token, or 2+ distinct recognized colors outside any parens — ranks
// first; a single color ranks by its position; unknown/dirty/empty → after all
// known brigades, tie-broken by raw string. Only recognized colors count, so a
// stray token ("Good/White") doesn't make a card multi.
function brigadeRank(brigade: string | undefined, side: "good" | "evil" | "any"): { rank: number; tie: string } {
  const order: readonly string[] =
    side === "good" ? GOOD_BRIGADE_ORDER : side === "evil" ? EVIL_BRIGADE_ORDER : ALL_BRIGADE_ORDER;
  const colors = new Set<string>();
  let literalMulti = false;
  for (const t of parseBrigade(brigade ?? "").tokens) {
    const canonical = CANONICAL_BRIGADE[norm(t)];
    if (canonical === "Multi") literalMulti = true;
    else if (canonical !== undefined) colors.add(canonical);
  }
  if (literalMulti === true || colors.size >= 2) return { rank: order.indexOf("Multi"), tie: "" };
  if (colors.size === 1) {
    const idx = order.indexOf([...colors][0]);
    if (idx !== -1) return { rank: idx, tie: "" };
  }
  return { rank: order.length, tie: (brigade ?? "").toLowerCase() };
}

// Numbered strength first (descending), then X / * / empty; same-strength
// ties by toughness descending.
function strengthKey(strength: string | undefined, toughness: string | undefined): [number, number, number, number] {
  const str = strengthValue(strength);
  const tough = strengthValue(toughness);
  return [str !== null ? 0 : 1, str !== null ? -str : 0, tough !== null ? 0 : 1, tough !== null ? -tough : 0];
}

function dominantAlignmentRank(alignment: string | undefined): number {
  if (alignment === "Good") return 1;
  if (alignment === "Evil") return 2;
  return 0; // Neutral / dual / missing first
}

// End of Times hand-orders its five Dominants in a sequence that doesn't
// reduce to any rule: dual-icon Armageddon prints third, not first, and
// Beast's Mark prints last despite alphabetizing before "Deceiving the
// Nations". A Dominant missing from the list sorts after them.
const END_OF_TIMES_DOMINANT_ORDER = [
  "Alpha and Omega", "Word of the Lord", "Armageddon", "Deceiving the Nations", "Beast's Mark",
];

// Card 148 reprints card 1 with alternate art ("148 (1)" on the card), so it
// closes the set instead of joining the Dominants up front.
const END_OF_TIMES_LAST_CARD = "Alpha and Omega [148]";

function endOfTimesDominantRank(name: string | undefined): number {
  const idx = END_OF_TIMES_DOMINANT_ORDER.indexOf(name ?? "");
  return idx === -1 ? END_OF_TIMES_DOMINANT_ORDER.length : idx;
}

// ---------------------------------------------------------------------------
// Sort key
// ---------------------------------------------------------------------------

type SortKey = (string | number)[];

// Covenants, Curses, Cities, Sites: brigade group (multi first), optionally
// strength descending (Covenants/Curses carry power), then name.
function brigadeGroupKey(section: number, card: SortableCard, byStrength: boolean, eot: boolean): SortKey {
  const { rank, tie } = brigadeRank(card.brigade, "any");
  return byStrength === true
    ? [section, rank, tie, ...strengthKey(card.strength, card.toughness), alphaKey(card.name, eot)]
    : [section, rank, tie, alphaKey(card.name, eot)];
}

// Dual section: characters, then character+enhancement dual-types
// (GE/Evil Character, Hero/EE), then enhancements — each strength
// descending.
function dualKey(card: SortableCard, parts: string[], eot: boolean): SortKey {
  const hasChar = parts.some((p) => GOOD_CHAR_TYPES.has(norm(p)) === true || EVIL_CHAR_TYPES.has(norm(p)) === true);
  const hasEnh = parts.some((p) => GOOD_ENH_TYPES.has(norm(p)) === true || EVIL_ENH_TYPES.has(norm(p)) === true);
  const group = hasChar === true && hasEnh === true ? 1 : hasChar === true ? 0 : 2;
  return [SECTION_DUAL, group, ...strengthKey(card.strength, card.toughness), alphaKey(card.name, eot)];
}

// `eot` bundles End of Times' validated deviations from every other set: a
// literal (not ignored) leading "The" and the hand-ordered Dominants. See
// compareCardsEndOfTimes and cardOrder.ts.
function buildKey(card: SortableCard, eot: boolean): SortKey {
  const name = alphaKey(card.name, eot);
  const type = card.type ?? "";
  const parts = typeParts(type);
  const first = parts.length > 0 ? parts[0] : "";
  const firstNorm = norm(first);

  if (eot === true && card.name === END_OF_TIMES_LAST_CARD) return [SECTION_EOT_LAST, name];
  if (firstNorm === "dominant" || firstNorm === "dom") {
    const rank = eot === true ? endOfTimesDominantRank(card.name) : dominantAlignmentRank(card.alignment);
    return [SECTION_DOMINANT, rank, name];
  }
  if (firstNorm === "artifact" || firstNorm === "art") return [SECTION_ARTIFACT, name];
  if (firstNorm === "covenant" || firstNorm === "cov") return brigadeGroupKey(SECTION_COVENANT, card, true, eot);
  if (firstNorm === "curse" || firstNorm === "cur") return brigadeGroupKey(SECTION_CURSE, card, true, eot);
  if (firstNorm === "city") return brigadeGroupKey(SECTION_CITY, card, false, eot);
  if (firstNorm === "fortress" || firstNorm === "fort") return [SECTION_FORTRESS, name];
  if (firstNorm === "site") return brigadeGroupKey(SECTION_SITE, card, false, eot);
  if (firstNorm === "lostsoul" || firstNorm === "ls") {
    const key = referenceKey(card.reference);
    return [SECTION_LOST_SOUL, key.book, key.chapter, key.verse, (card.reference ?? "").toLowerCase(), name];
  }

  const hasGoodType = parts.some(isGoodSideType);
  const hasEvilType = parts.some(isEvilSideType);
  // Dual: type parts span both sides (GE/EE, Hero/Evil Character, …), or a
  // character/enhancement whose brigades span both alignments
  // ("Green/White and Brown/Crimson").
  if (hasGoodType === true && hasEvilType === true) return dualKey(card, parts, eot);

  if (hasGoodType === true || hasEvilType === true) {
    if (brigadeSpansBothAlignments(parseBrigade(card.brigade ?? "")) === true) {
      return dualKey(card, parts, eot);
    }
    const side: "good" | "evil" = hasGoodType === true ? "good" : "evil";
    const { rank, tie } = brigadeRank(card.brigade, side);
    const isCharacter =
      side === "good" ? GOOD_CHAR_TYPES.has(firstNorm) : EVIL_CHAR_TYPES.has(firstNorm);
    return [
      side === "good" ? SECTION_GOOD : SECTION_EVIL,
      rank,
      tie,
      isCharacter === true ? 0 : 1,
      ...strengthKey(card.strength, card.toughness),
      name,
    ];
  }

  return [SECTION_MISC, type.toLowerCase(), name];
}

// Keys are pure functions of the card; cache per object so big lists don't
// rebuild them O(n log n) times. Separate caches per `eot` value — the same
// card object could otherwise return a stale key for the other variant.
const keyCache = new WeakMap<SortableCard, SortKey>();
const keyCacheEndOfTimes = new WeakMap<SortableCard, SortKey>();

function keyOf(card: SortableCard, eot: boolean): SortKey {
  const cache = eot === true ? keyCacheEndOfTimes : keyCache;
  let key = cache.get(card);
  if (key === undefined) {
    key = buildKey(card, eot);
    cache.set(card, key);
  }
  return key;
}

function compare(a: SortableCard, b: SortableCard, eot: boolean): number {
  const ka = keyOf(a, eot);
  const kb = keyOf(b, eot);
  const len = Math.min(ka.length, kb.length);
  for (let i = 0; i < len; i++) {
    const x = ka[i];
    const y = kb[i];
    if (x === y) continue;
    if (typeof x === "number" && typeof y === "number") return x - y;
    const r = String(x).localeCompare(String(y));
    if (r !== 0) return r;
  }
  return ka.length - kb.length;
}

export function compareCardsDefault(a: SortableCard, b: SortableCard): number {
  return compare(a, b, false);
}

// One-off for End of Times (see module docstring) — counts a leading "The"
// as a real word and hand-orders the five Dominants.
export function compareCardsEndOfTimes(a: SortableCard, b: SortableCard): number {
  return compare(a, b, true);
}

// ---------------------------------------------------------------------------
// Printed card numbers
// ---------------------------------------------------------------------------

// A plain printed number ("1" … "148") as an integer; null for anything else,
// including Legacy reprints' "L1"-"L4".
function plainCardNumber(n: string | undefined): number | null {
  const t = (n ?? "").trim();
  return /^\d+$/.test(t) === true ? parseInt(t, 10) : null;
}

/**
 * Orders two cards of one set by their printed numbers when both are plain
 * numbers ("2" < "10" < "148"). Null when either isn't (a Legacy reprint's
 * "L1", or no number), and the set's rule comparator decides instead: End of
 * Times keeps L1-L4 mixed in by type rather than at the end (Tim, 11/30).
 */
export function comparePrintedNumbers(a: string | undefined, b: string | undefined): number | null {
  const x = plainCardNumber(a);
  const y = plainCardNumber(b);
  return x === null || y === null ? null : x - y;
}

// Catalog set code End of Times was released under.
const END_OF_TIMES_SET_CODE = "EoT";

type CatalogSortableCard = SortableCard & {
  set?: string;
  /** The set's name ("Persecuted Church"). One print run, whatever its codes ("TPC", "TPC [Ban]"). */
  officialSet?: string;
  /** Printed card number ("1", "148", "L1"); '' or absent when unknown. */
  number?: string;
  /** Tells a foil from its regular card (lib/cards/foil.ts). */
  imgFile?: string;
};

function isEndOfTimes(card: CatalogSortableCard): boolean {
  return card.set === END_OF_TIMES_SET_CODE;
}

function hasCardNumber(card: CatalogSortableCard): boolean {
  return (card.number ?? "").trim() !== "";
}

// The print run a card belongs to. Every unreleased Forge card in the deck
// builder has set "Forge" (designCardToCard), so a Forge card's number must
// never be copied onto those rows, or different Forge sets' numbers would mix.
function printRun(card: CatalogSortableCard): string {
  return card.officialSet || card.set || "";
}

// Two cards of one set: their plain numbers when both have one, otherwise the
// set's rules (End of Times' own, or the default). CAVEAT: mixing the two is
// a consistent order only while the set's rule order agrees with its numbers.
// It does for End of Times (1-148 match compareCardsEndOfTimes; a test over
// the catalog pins it), so its L1-L4 land by type, where they print.
function comparePrintOrder(a: CatalogSortableCard, b: CatalogSortableCard): number {
  const byNumber = comparePrintedNumbers(a.number, b.number);
  if (byNumber !== null && byNumber !== 0) return byNumber;
  return isEndOfTimes(a) === true ? compareCardsEndOfTimes(a, b) : compareCardsDefault(a, b);
}

// "LR25" → ["LR", 25], "93" → ["", 93]. Anything else sorts after every run.
function printRunKey(n: string | undefined): [string, number] {
  const m = /^([A-Za-z]*)(\d+)$/.exec((n ?? "").trim());
  return m === null ? ["\uffff", 0] : [m[1].toUpperCase(), parseInt(m[2], 10)];
}

// A set other than End of Times, in print order: its plain numbers, then each
// lettered run in turn (Legacy Rares "LR19"…, a starter deck's "L1"…), each
// by number. Cards printed with one number (an Ultra Rare and its UR+ twin) go
// by the rules. A total order, unlike comparePrintOrder: the older sets' plain
// numbers stray from the rules (Persecuted Church), so mixing their Legacy
// Rares in by type, as End of Times does its L1-L4, would scramble the run.
function compareSetPrintRun(a: CatalogSortableCard, b: CatalogSortableCard): number {
  const [xRun, x] = printRunKey(a.number);
  const [yRun, y] = printRunKey(b.number);
  if (xRun !== yRun) return xRun < yRun ? -1 : 1;
  return x - y || compareCardsDefault(a, b);
}

/**
 * Default-sorts a list of items by their catalog cards, except that some cards
 * follow print order among themselves: in a list of one set, its numbered
 * cards (compareSetPrintRun), or all of End of Times (comparePrintOrder); in a
 * mixed list, End of Times only. Every other card keeps the position
 * compareCardsDefault gives it; the print-order cards are dealt, in print
 * order, into the positions they hold. A pairwise "same set? compare numbers"
 * comparator can't do this in a mixed list: it isn't consistent (Word of the
 * Lord < Armageddon by number, Armageddon < Christian Martyr by dual-first,
 * Christian Martyr < Word of the Lord by name), and Array.sort's result is
 * then undefined.
 *
 * A mixed list deals End of Times alone because its numbers follow its rules.
 * The older sets' print order crosses section lines (Persecuted Church prints
 * Holy Grail, an Artifact, as card 86, after its Evil cards), so dealing
 * them would carry a card into another section's slots.
 *
 * End of Times' card 148 is a Dominant that prints last. Dealing it in a mixed
 * list would push every later card of the set back one position, across
 * section lines, so there it stays where compareCardsDefault puts it. Only a
 * list of one set has an end of set to put it at.
 *
 * A foil is left out of all that and goes right after its regular card, when the
 * list has it. Dealt as a card of its own, the foil of Alpha and Omega (card 1)
 * would land in End of Times' next position, many cards later.
 */
export function sortByCardDefault<T>(items: readonly T[], cardOf: (item: T) => CatalogSortableCard): T[] {
  const printing = (item: T) => {
    const card = cardOf(item);
    return `${card.name}|${card.set ?? ""}|${stripFoil(card.imgFile ?? "")}`;
  };
  const isFoilItem = (item: T) => isFoil(cardOf(item).imgFile ?? "");
  const regulars = new Set(items.filter((item) => !isFoilItem(item)).map(printing));
  const foils = items.filter((item) => isFoilItem(item) && regulars.has(printing(item)));
  if (foils.length === 0) return sortInPrintOrder(items, cardOf);
  const aside = new Set(foils);
  return sortInPrintOrder(items.filter((item) => !aside.has(item)), cardOf).flatMap((item) => {
    // Each foil once, even if its regular card is in the list twice.
    const beside = regulars.delete(printing(item)) ? foils.filter((f) => printing(f) === printing(item)) : [];
    return [item, ...beside];
  });
}

function sortInPrintOrder<T>(items: readonly T[], cardOf: (item: T) => CatalogSortableCard): T[] {
  const sorted = [...items].sort((a, b) => compareCardsDefault(cardOf(a), cardOf(b)));
  const oneSet = sorted.every((item) => printRun(cardOf(item)) === printRun(cardOf(sorted[0])));
  const groupOf = (item: T): string | null => {
    const card = cardOf(item);
    if (oneSet === true) return hasCardNumber(card) === true || isEndOfTimes(card) === true ? "" : null;
    return isEndOfTimes(card) === true && card.name !== END_OF_TIMES_LAST_CARD ? END_OF_TIMES_SET_CODE : null;
  };
  const groups = new Map<string, T[]>();
  for (const item of sorted) {
    const group = groupOf(item);
    if (group === null) continue;
    const members = groups.get(group);
    if (members === undefined) groups.set(group, [item]);
    else members.push(item);
  }
  const order = (a: CatalogSortableCard, b: CatalogSortableCard) =>
    isEndOfTimes(a) === true ? comparePrintOrder(a, b) : compareSetPrintRun(a, b);
  for (const members of groups.values()) members.sort((a, b) => order(cardOf(a), cardOf(b)));
  const next = new Map<string, number>();
  return sorted.map((item) => {
    const group = groupOf(item);
    if (group === null) return item;
    const i = next.get(group) ?? 0;
    next.set(group, i + 1);
    return groups.get(group)![i];
  });
}

/** sortByCardDefault for a list of the cards themselves. */
export function sortCardsDefault<C extends CatalogSortableCard>(cards: readonly C[]): C[] {
  return sortByCardDefault(cards, (c) => c);
}

// ---------------------------------------------------------------------------
// Grouped ("by type") views — bucket ordering
// ---------------------------------------------------------------------------

// Rank for a type-group bucket name. Accepts the various bucket keys the app
// uses: pretty names ("Hero", "Good Enhancement"), merged buckets
// ("Artifact/Covenant/Curse", "Fortress/Site"), dual buckets ("Dual-Type",
// raw "GE/EE"), and raw type strings from the deck builder ("GE", "Lost Soul").
// Unranked buckets get the same trailing rank; compareTypeGroups breaks ties
// alphabetically.
export function defaultTypeGroupRank(groupName: string): number {
  const g = (groupName ?? "").toLowerCase();
  const gNorm = norm(g);
  if (g.includes("dominant") === true) return 0;
  if (g.includes("artifact") === true || g.includes("covenant") === true || g.includes("curse") === true) return 1;
  if (g.includes("fortress") === true || g.includes("site") === true || g.includes("city") === true) return 2;
  // Exact match so "Lost Soul Token" buckets stay in the trailing misc rank.
  if (gNorm === "lostsoul" || gNorm === "lostsouls" || gNorm === "ls") return 3;
  if (g.includes("dual") === true) return 4;
  const parts = typeParts(groupName ?? "");
  const hasGood = parts.some(isGoodSideType);
  const hasEvil = parts.some(isEvilSideType);
  if (hasGood === true && hasEvil === true) return 4; // raw dual types ("GE/EE")
  const first = parts.length > 0 ? norm(parts[0]) : "";
  if (GOOD_CHAR_TYPES.has(first) === true) return 5;
  if (GOOD_ENH_TYPES.has(first) === true) return 6;
  if (EVIL_CHAR_TYPES.has(first) === true) return 7;
  if (EVIL_ENH_TYPES.has(first) === true) return 8;
  return 9;
}

export function compareTypeGroups(a: string, b: string): number {
  const diff = defaultTypeGroupRank(a) - defaultTypeGroupRank(b);
  if (diff !== 0) return diff;
  return a.localeCompare(b);
}

// ---------------------------------------------------------------------------
// "By type" deck-presentation order
// ---------------------------------------------------------------------------

function alignmentRank(alignment: string | undefined): number {
  const a = alignment ?? "";
  if (a === "Good") return 0;
  if (a === "Evil") return 1;
  if (a === "Neutral" || a === "") return 2;
  return 3;
}

/**
 * Classic decklist order for viewing whole decks: raw type alphabetically,
 * then alignment (Good > Evil > Neutral), then brigade, then name. Mirrors
 * the sister API's ["type", "alignment", "brigade", "name"] sort used for
 * PDF/image output. Card-browsing surfaces (search results, collection,
 * Forge set browser, play-area reserve browsing) use compareCardsDefault.
 */
export function compareCardsByType(a: SortableCard, b: SortableCard): number {
  const typeDiff = (a.type ?? "").localeCompare(b.type ?? "");
  if (typeDiff !== 0) return typeDiff;
  const alignDiff = alignmentRank(a.alignment) - alignmentRank(b.alignment);
  if (alignDiff !== 0) return alignDiff;
  const brigadeDiff = (a.brigade ?? "").localeCompare(b.brigade ?? "");
  if (brigadeDiff !== 0) return brigadeDiff;
  return alphaKey(a.name).localeCompare(alphaKey(b.name));
}
