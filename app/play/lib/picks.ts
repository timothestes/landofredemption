import { readConditions, holds, every, type Condition, type Table } from './conditions';
import { targeted, textInTerritory } from './standingNegate';
import { colorOf, isCharacter, isEnhancement, isNeutral, sentencesOf, type TableCard } from './tableCard';

/**
 * "Negate an evil or neutral card": the player picks one. Reads who may be
 * picked, and finds them on the table, so the prompt lists only cards that the
 * negate would do something to.
 *
 * Not asked about, because the text wants something else first or cannot be
 * read: "discard this card to negate …", "Place on a Hero: Negate that card".
 * The card menu's "Negate" is there for those.
 */
export interface Pick {
  colors: ('good' | 'evil' | 'neutral')[] | null;
  kind: 'card' | 'enhancement' | 'hero' | 'evil character' | 'character' | 'artifact' | 'site' | 'site or artifact';
  /** "in battle", "in a territory", "not in battle"; null for anywhere in play. */
  place: 'battle' | 'outside' | null;
  /** "The last good card played". */
  last: boolean;
  /** Null for "up to X": what its X is, if the table can tell, or else the player says when it is enough. */
  count: number | null;
  ifBlocking: boolean;
  conditions: Condition[];
  /** What to choose, in words: "an evil card". */
  label: string;
}

const NEGATE = /^(.*?)\bnegate (up to \w+|an?|one|any|the last) (?:special abilit(?:y|ies) (?:on|of) (?:an? |one )?)?(.+)$/i;
const WHAT = /^(opponent['’]s )?(?:((?:good|evil|neutral)(?: (?:or|and\/or) (?:good|evil|neutral))?) )?(cards?|enhancements?|hero|evil characters?|characters?|artifacts?|sites?(?: or artifacts?)?)( of a different alignment)?\b/i;

/** The pick in `card`'s text, for a card as it is used in the battle; null when there is none. */
export function pickOf(card: TableCard): Pick | null {
  if (card.isMeek || card.faceDown) return null;
  for (const sentence of sentencesOf(card.specialAbility)) {
    const found = NEGATE.exec(sentence.replace(/special ability on an? /i, '').replace(/\bnegate the special ability of (?=one )/i, 'negate ').replace(/\bnegate opponent['’]s card\b/i, 'negate a card'));
    const what = found && WHAT.exec(found[3]);
    if (!found || !what) continue;
    const rest = found[3].slice(what[0].length);
    // "negate a Hero's ability", "negate an evil card with …".
    if (/^\s*(with|that|used|from|of|['’])/i.test(rest)) continue;
    const several = /\bSelect up to (\d+)(?: \([^)]*\))?: *$/i.exec(found[1]);
    let lead = found[1].replace(several?.[0] ?? /$^/, '').replace(/^\/? ?\(?[A-Z]+[):]:? ?/, '').trim();
    // "You may draw 1 or negate …" is a choice; "discard this card to negate …" has a price.
    lead = lead.replace(/\byou may(?: [^,]* or)?$/i, '').trim();
    const ifBlocking = /^if blocking,$/i.test(lead);
    const conditions = lead && !ifBlocking ? readConditions(lead) : [];
    if (!conditions) continue;
    const different = what[4] ? colorOf(card) : null;
    const colors = what[2]?.toLowerCase().split(/ (?:or|and\/or) /) as Pick['colors'] ?? null;
    const upTo = /^up to (\d+)$/i.exec(found[2]);
    return {
      colors: what[4] ? (different === 'good' ? ['evil', 'neutral'] : different === 'evil' ? ['good', 'neutral'] : null) : colors,
      kind: what[3].toLowerCase().replace(/s\b/g, '') as Pick['kind'],
      place: /\bnot in battle\b|\bin (?:a |an opponent['’]s )?territor/i.test(rest) ? 'outside' : /\bin (?:the |current )?battle\b/i.test(rest) && !/last/i.test(found[2]) ? 'battle' : null,
      last: /last/i.test(found[2]),
      count: several ? Number(several[1]) : upTo ? Number(upTo[1]) : /^up to/i.test(found[2]) ? null : 1,
      ifBlocking,
      conditions,
      label: `${/^up to/i.test(found[2]) ? '' : /last/i.test(found[2]) ? 'the last ' : /^(evil|enh|art|opp)/i.test(what[0]) ? 'an ' : 'a '}${what[0]}`.replace(/^one /, ''),
    };
  }
  return null;
}

/** Does `pick`'s text name this kind of card? */
function fits(card: TableCard, pick: Pick): boolean {
  const neutral = isNeutral(card) !== 'no';
  switch (pick.kind) {
    case 'enhancement': if (!isEnhancement(card.type) || neutral) return false; break;
    case 'hero': if (!/\bhero\b/i.test(card.type)) return false; break;
    case 'evil character': if (!/\bevil character\b/i.test(card.type)) return false; break;
    case 'character': if (!isCharacter(card.type)) return false; break;
    case 'artifact': if (!/\b(artifact|covenant|curse)\b/i.test(card.type) || !neutral) return false; break;
    case 'site': if (!/\b(site|city)\b/i.test(card.type)) return false; break;
    case 'site or artifact': if (!neutral || /lost soul/i.test(card.type)) return false; break;
  }
  if (!pick.colors) return true;
  if (neutral) return pick.colors.includes('neutral');
  const color = colorOf(card);
  return color === null ? pick.colors.some((c) => c !== 'neutral') : pick.colors.includes(color);
}

/**
 * Does it have an ability that a negate would do something to where it lies? A
 * character in a Territory has one even if it is not territory class: the
 * negate is still on it when it enters the battle.
 */
function inUse(card: TableCard): boolean {
  if (card.faceDown || card.isMeek || /dominant/i.test(card.type)) return false;
  if (card.zone === 'battle') return true;
  if (!['territory', 'land-of-bondage'].includes(card.zone)) return false;
  // An Enhancement in a Territory was placed there.
  return /lost soul/i.test(card.type) || isEnhancement(card.type) || isCharacter(card.type) || textInTerritory(card) !== null;
}

/**
 * The cards `source` may negate. `stands` says a card is not negated yet, and
 * can be. A player's own cards are left out: the card menu can still negate one.
 */
export function choicesFor(source: TableCard, pick: Pick, table: Table, stands: (card: TableCard, source: TableCard) => boolean, played: readonly TableCard[] = []): TableCard[] {
  const choices = [...table.battle.map((c) => ({ ...c, zone: 'battle' })), ...table.others].filter((c) => c.ownerId !== source.ownerId && inUse(c) && fits(c, pick)
    && (pick.place === null || (pick.place === 'battle') === (c.zone === 'battle'))
    && targeted(c, source).specialAbility !== '' && stands(c, source));
  if (!pick.last) return choices;
  // Of the last card played there is one, and nothing to choose when that one stands firm.
  const last = played.filter((c) => c.ownerId !== source.ownerId && fits(c, pick)).at(-1);
  return choices.filter((c) => c.id === last?.id);
}

export function mayPick(source: TableCard, pick: Pick, table: Table, attacking: boolean): boolean {
  if (pick.ifBlocking && attacking) return false;
  return every(pick.conditions.map((c) => holds(c, source, table))) !== 'no';
}
