// A card in a battle, and what its printed text and type say. Shared by the
// "prevent the next …" and the "negate all …" readers.

export type Answer = 'yes' | 'maybe' | 'no';

export interface TableCard {
  id: string;
  name: string;
  img: string;
  ownerId: string;
  zone: string;
  type: string;
  alignment: string;
  specialAbility: string;
  brigade: string;
  strength: string;
  toughness: string;
  identifier: string;
  reference: string;
  /** Only a Forge card's; the catalog knows the others (matchesDeckCard). */
  cardClass?: string;
  notes: string;
  /** The card this one is attached to. */
  equippedTo?: string;
  /** Who used this Enhancement, when its player has said so. */
  user?: string;
  /** Which half its player says it was played as. */
  playedAs?: 'good' | 'evil';
  /** Whether its player used what it "may" negate or prevent, when they have said so. */
  optionUsed?: boolean;
  /** Three Woes: which side its player chose ("Choose Good", "Choose Evil"). */
  chosenSide?: 'good' | 'evil';
  /** Where it lies in its zone, as parts of the width and the height. */
  at?: { x: number; y: number };
  /** Turned to its meek side, which has no ability. */
  isMeek?: boolean;
  /** In a battle: its ability has started there, so what that does goes on when the card turns to its meek side. */
  began?: boolean;
  /** In a battle: it blocked from hand, or is a Hero that was blocked from hand, with this action. */
  blockedFromHand?: bigint;
  /** Turned face down outside the battle: nobody's business, so it counts for nothing. */
  faceDown?: boolean;
  /** Only one of its two printed types is in use (asPlayed). */
  dual?: boolean;
  /** Controlled by a player who does not own it, so not one of "your" cards (REG, Your). */
  borrowed?: boolean;
  /** A Forge card the viewer may not see: what it is, is unknown. */
  hidden?: boolean;
}

export const BRIGADES = ['pale green', 'black', 'blue', 'brown', 'clay', 'crimson', 'gold', 'gray', 'green', 'orange', 'purple', 'red', 'silver', 'teal', 'white'];

const GOOD_BRIGADES = ['blue', 'clay', 'gold', 'green', 'purple', 'red', 'silver', 'teal', 'white'];
export const EVIL_BRIGADES = ['black', 'brown', 'crimson', 'gold', 'gray', 'orange', 'pale green'];

/** The card's sentences, without abbreviation dots or its STAR ability (used before the game). */
export function sentencesOf(ability: string): string[] {
  return ability
    .replace(/\b([ON])\.T\./g, '$1T')
    .replace(/STAR:.*?(?= \/ |\b[A-Z]{2,}:|$)/g, '')
    .split('.')
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Null for a card that is, or could have been played as, either. */
export function colorOf(card: Pick<TableCard, 'type' | 'alignment'>): 'good' | 'evil' | null {
  const said = card.alignment.trim().toLowerCase();
  if (said === 'good' || said === 'evil') return said;
  const good = /\b(ge|hero|good enhancement)\b/i.test(card.type);
  const evil = /\b(ee|evil character|evil enhancement)\b/i.test(card.type);
  return good === evil ? null : good ? 'good' : 'evil';
}

/**
 * The good brigades on a card in play: only those of a good card count (REG,
 * Brigade), so not a Site's, nor a Covenant's while it is an Artifact. A card
 * that could be good or evil has them only maybe.
 */
export function goodBrigadesOf(card: TableCard): { brigades: string[]; sure: boolean } {
  const color = colorOf(card);
  const artifact = /\b(covenant|curse)\b/i.test(card.type) && card.zone !== 'battle';
  if (color === 'evil' || artifact || !(isCharacter(card.type) || isEnhancement(card.type))) return { brigades: [], sure: true };
  // "Purple (Clay)": the second is its meek side's.
  const sides = color && /^([^()]+)\(([^()]+)\)\s*$/.exec(card.brigade);
  const words = (sides ? sides[card.isMeek ? 2 : 1] : card.brigade).toLowerCase().split(/[^a-z]+/);
  return { brigades: words.includes('multi') ? GOOD_BRIGADES : GOOD_BRIGADES.filter((b) => words.includes(b)), sure: color !== null };
}

export const isCharacter = (type: string) => /\b(hero|evil character)\b/i.test(type);
export const isLostSoul = (card: Pick<TableCard, 'type'>) => /\blost soul\b/i.test(card.type);
/** REG 11.1, Neutral Card: an Artifact, a Site or a Lost Soul. So is a Covenant or a Curse that is active as an Artifact. */
export function isNeutral(card: Pick<TableCard, 'type' | 'zone'>): Answer {
  if (card.zone !== 'battle' && /\b(artifact|covenant|curse)\b/i.test(card.type)) return 'yes';
  // A City is a Site in a Land of Bondage, and a Fortress anywhere else.
  if (/\bcity\b/i.test(card.type)) return card.zone === 'land-of-bondage' ? 'yes' : 'no';
  return isLostSoul(card) || /\bsite\b/i.test(card.type) ? 'yes' : 'no';
}
export const isEnhancement = (type: string) => /\b(ge|ee|covenant|curse)\b|enhancement/i.test(type);
