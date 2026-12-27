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
  /** Turned to its meek side, which has no ability. */
  isMeek?: boolean;
}

/** The card's sentences, without abbreviation dots or its STAR ability (used before the game). */
export function sentencesOf(ability: string): string[] {
  return ability
    .replace(/\b([ON])\.T\./g, '$1T')
    .replace(/STAR:.*?(?= \/ |\b[A-Z]{2,}:|$)/g, '')
    .split('.')
    .map((s) => s.trim())
    .filter(Boolean);
}

/** "While equipped, …" and "While alone, …": conditions the table can check. */
export type Needs = 'equipped' | 'alone';
export const needsOf = (condition: string): Needs | undefined =>
  /^while (equipped|alone),$/i.exec(condition)?.[1].toLowerCase() as Needs | undefined;

/** Null for a card that is, or could have been played as, either. */
export function colorOf(card: Pick<TableCard, 'type' | 'alignment'>): 'good' | 'evil' | null {
  const said = card.alignment.trim().toLowerCase();
  if (said === 'good' || said === 'evil') return said;
  const good = /\b(ge|hero|good enhancement)\b/i.test(card.type);
  const evil = /\b(ee|evil character|evil enhancement)\b/i.test(card.type);
  return good === evil ? null : good ? 'good' : 'evil';
}

export const isCharacter = (type: string) => /\b(hero|evil character)\b/i.test(type);
export const isEnhancement = (type: string) => /\b(ge|ee|covenant|curse)\b|enhancement/i.test(type);
