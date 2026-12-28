/**
 * The cards, as the battle rules see them: the K and L starter decks, from the
 * site's card catalog, and any lesson cards a lesson has added (`addLessonCards`).
 * Nothing about a card is retyped here.
 */

import { CARDS, type CardData } from '@/lib/cards/lookup';

export type Align = 'good' | 'evil' | 'neutral';
export type Kind = 'hero' | 'evilCharacter' | 'enhancement' | 'dominant' | 'lostSoul' | 'artifact' | 'fortress';

/** The starter decks, and B for the Learn to Play cards (the Beginnings set). */
export type DeckId = 'K' | 'L' | 'B';

export interface CardDef {
  /** Catalog name without the deck tag: "Moses, the Deliverer". */
  name: string;
  deck: DeckId;
  kind: Kind;
  align: Align;
  /** Usable as a good Enhancement by Heroes, as an evil one by Evil Characters. */
  goodUse: boolean;
  evilUse: boolean;
  brigades: string[];
  /** [strength, toughness] on the good side and the evil side (they differ only on GE/EE cards). */
  good: [number, number];
  evil: [number, number];
  warrior: boolean;
  weapon: boolean;
  /** Territory class: may also be played outside battle, once a turn. */
  territoryClass: boolean;
  /** An Artifact, or a Covenant or Curse that can be used as one. */
  artifactUse: boolean;
  generic: boolean;
  /** Female is not in the catalog; only Jethro's band asks for it. */
  female: boolean;
  identifiers: string;
  book: string;
  oldTestament: boolean;
  text: string;
  /** The picture, for getCardImageUrl. */
  imgFile: string;
}

const KINDS: Record<string, Kind> = {
  Hero: 'hero',
  'Evil Character': 'evilCharacter',
  GE: 'enhancement',
  EE: 'enhancement',
  'GE/EE': 'enhancement',
  Covenant: 'enhancement',
  Curse: 'enhancement',
  Dominant: 'dominant',
  'Lost Soul': 'lostSoul',
  Artifact: 'artifact',
  Fortress: 'fortress',
};

const FEMALE = new Set([
  'Abigail', 'Hannah', 'Miriam', 'Daughters of Midian', 'Women of Israel',
]);

/** "4 (0)" on a GE/EE card is 4 when good and 0 when evil. */
function sides(raw: string): [number, number] {
  const m = raw.match(/^(\d+)(?: \((\d+)\))?$/);
  if (!m) return [0, 0];
  return [Number(m[1]), Number(m[2] ?? m[1])];
}

/** What the rules read off a card. A lesson card's row has the same fields as a catalog card. */
type CardRow = Pick<CardData, 'name' | 'type' | 'brigade' | 'strength' | 'toughness' | 'class' | 'identifier' | 'specialAbility' | 'reference' | 'alignment' | 'imgFile'>;

function toDef(c: CardRow, deck: DeckId): CardDef {
  const [gs, es] = sides(c.strength);
  const [gt, et] = sides(c.toughness);
  const name = c.name.replace(/ \[[KL]\]$/, '').replace(/ ?- ?[KL]\]$/, ']');
  return {
    name,
    deck,
    kind: KINDS[c.type],
    align: c.alignment === 'Good' ? 'good' : c.alignment === 'Evil' ? 'evil' : 'neutral',
    goodUse: ['GE', 'GE/EE', 'Covenant'].includes(c.type),
    evilUse: ['EE', 'GE/EE', 'Curse'].includes(c.type),
    brigades: c.brigade.split('/').filter(Boolean),
    good: [gs, gt],
    evil: [es, et],
    warrior: c.class.includes('Warrior'),
    weapon: c.class.includes('Weapon'),
    territoryClass: c.class.includes('Territory'),
    artifactUse: ['Artifact', 'Covenant', 'Curse'].includes(c.type),
    generic: /\bGeneric\b/.test(c.identifier),
    female: FEMALE.has(name),
    identifiers: c.identifier,
    book: c.reference.replace(/ \d.*$/, ''),
    oldTestament: c.reference !== '' && !c.reference.startsWith('Luke'),
    text: c.specialAbility,
    imgFile: c.imgFile,
  };
}

const DEFS = new Map<string, CardDef>();
for (const c of CARDS) {
  if (c.set !== 'K' && c.set !== 'L') continue;
  const def = toDef(c, c.set);
  DEFS.set(`${def.name}|${def.deck}`, def);
}

export const STARTER_CARDS: readonly CardDef[] = [...DEFS.values()];

/** A card by name. Son of God is in both decks, so it can carry a tag: "Son of God|K". A lesson card always does: "Boaz|B". */
export function starterCard(name: string): CardDef {
  const def = DEFS.get(name) ?? DEFS.get(`${name}|K`) ?? DEFS.get(`${name}|L`);
  // The guardrail: these rules only know the two starter decks and the lesson cards they were given.
  if (!def) throw new Error(`Not a K or L starter deck card: ${name}`);
  return def;
}

const BY_DECK: Record<DeckId, Map<string, CardDef>> = { K: new Map(), L: new Map(), B: new Map() };
for (const def of STARTER_CARDS) BY_DECK[def.deck].set(def.name, def);

/** The same for a card already in a game. The AI asks millions of times, so it skips building a key. */
export const cardDef = (deck: DeckId, name: string): CardDef => BY_DECK[deck].get(name)!;

/** Lets the rules play with these lesson cards. They stay out of `STARTER_CARDS`, and out of the AI's game, which never calls this. */
export function addLessonCards(rows: readonly CardRow[]) {
  for (const row of rows) {
    const def = toDef(row, 'B');
    DEFS.set(`${def.name}|B`, def);
    BY_DECK.B.set(def.name, def);
  }
}

/** The six cards each deck starts in its Reserve. The other 50 are the deck. */
export const STARTER_RESERVES: Record<'K' | 'L', readonly string[]> = {
  K: ['Covenant with David', "David's Spies", 'Egyptian Chariots', 'Loyalty to David', "Pharaoh's Curse", 'Subjugating Egyptians'],
  L: ['Covenant with Moses', "Goliath's Curse", 'Philistine Chariots', 'Terrifying Philistines', 'Water from a Rock', 'Women of Israel'],
};
