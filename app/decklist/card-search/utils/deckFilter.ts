import type { DeckCard } from "../types/deck";
import { searchableIdentifier, type Card } from "../utils";

// Text filter over the cards already in a deck (the box under the zone tabs
// in the builder). Same conventions as the catalog search so the two boxes
// feel alike: bare words are ANDed substrings, a "quoted phrase" (straight or
// curly quotes) matches on word boundaries, and curly apostrophes fold to
// straight ones so "pharaoh's" finds "Pharaoh’s".

const norm = (s: string) =>
  s.toLowerCase().replace(/[‘’‛′`]/g, "'");
const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

type Term = { kind: "word"; text: string } | { kind: "phrase"; re: RegExp };

const QUOTE = `["“”]`;
const TOKEN = new RegExp(`${QUOTE}([^"“”]*)${QUOTE}|(\\S+)`, "g");
const EDGE_QUOTES = new RegExp(`^${QUOTE}+|${QUOTE}+$`, "g");

function parseTerms(query: string): Term[] {
  const terms: Term[] = [];
  let m: RegExpExecArray | null;
  TOKEN.lastIndex = 0;
  while ((m = TOKEN.exec(query)) !== null) {
    if (m[1] !== undefined) {
      const phrase = norm(m[1].trim());
      if (phrase) terms.push({ kind: "phrase", re: new RegExp(`\\b${escapeRegExp(phrase)}\\b`) });
    } else {
      // A lone quote while the user is still typing the closing one is just
      // noise — drop it so the box keeps narrowing instead of going empty.
      const word = norm(m[2]).replace(EDGE_QUOTES, "");
      if (word) terms.push({ kind: "word", text: word });
    }
  }
  return terms;
}

// Same choices, in the same order, as the catalog search's field dropdown.
export const DECK_FILTER_FIELDS = [
  { value: "everything", label: "All" },
  { value: "name", label: "Name" },
  { value: "type", label: "Type" },
  { value: "brigade", label: "Brigade" },
  { value: "specialAbility", label: "Special Ability" },
  { value: "setName", label: "Set Name" },
  { value: "identifier", label: "Identifier" },
  { value: "reference", label: "Reference" },
  { value: "artist", label: "Artist" },
] as const;

export type DeckFilterField = (typeof DECK_FILTER_FIELDS)[number]["value"];

// Accent-blind, so "Gerome" finds "Jean-Léon Gérôme".
const plain = (s: string) => s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "");

function fieldValues(c: Card, field: DeckFilterField): string[] {
  switch (field) {
    case "name":
      return [c.name];
    case "type":
      return [c.type];
    case "brigade":
      return [c.brigade];
    case "specialAbility":
      return [c.specialAbility];
    case "setName":
      return [c.set, c.officialSet];
    case "identifier":
      return [searchableIdentifier(c)];
    case "reference":
      return [c.reference];
    case "artist":
      return [plain(c.artist ?? "")];
    default:
      // Artist stays out of "All", as in the catalog search.
      return [
        c.name,
        c.type,
        c.brigade,
        c.alignment,
        c.class,
        searchableIdentifier(c),
        c.specialAbility,
        c.reference,
        c.set,
        c.officialSet,
      ];
  }
}

/** Narrow `cards` to those matching `query`. A blank query returns `cards` itself. */
export function filterDeckCards(
  cards: DeckCard[],
  query: string,
  field: DeckFilterField = "everything",
): DeckCard[] {
  const terms = parseTerms(field === "artist" ? plain(query) : query);
  if (terms.length === 0) return cards;
  return cards.filter(({ card }) => {
    const hay = norm(fieldValues(card, field).join(" | "));
    return terms.every((t) => (t.kind === "word" ? hay.includes(t.text) : t.re.test(hay)));
  });
}
