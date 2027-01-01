import { BRIGADES, colorOf, goodBrigadesOf, isCharacter, isEnhancement, isLostSoul, type Answer, type TableCard } from './tableCard';
import { CARDS } from '@/lib/cards/lookup';
import { matchesDeckCard, type DeckCardMatch } from '@/lib/cards/cardAbilities';

/**
 * The conditions printed on "negate", "prevent" and "cannot be negated"
 * abilities ("While 2 or more martyrs are in battle", "if used by a
 * Philistine", "if a martyr is in discard pile"), read from the text and
 * checked against the table.
 *
 * Text this cannot read gives null, and the players decide. So does anything
 * the table does not know: who used an Enhancement in a mixed band, or a
 * choice a player made.
 */

/** The table at one moment of the battle. */
export interface Table {
  /** Every card outside the battle, with its zone at that moment. */
  others: readonly TableCard[];
  battle: readonly TableCard[];
  /** Cards in each player's hand, by owner id. Fewest and most, where the log does not say. */
  hands?: ReadonlyMap<string, HandSize>;
  /** Played in this battle and gone from it: what they gave others goes on. */
  left?: readonly TableCard[];
  /** The Hero that came from deck in exchange for a card, by the id of the card that went back there. */
  swapped?: ReadonlyMap<string, TableCard>;
  /** A whole hand that is being shown to the other player. */
  revealed?: readonly TableCard[];
}

export interface HandSize { low: number; high: number }

/** A kind of card: "a martyr", "O.T. Hero", "meek Lost Soul". Every field that is set must hold. */
export interface Group {
  /** Fits any one of these. */
  match?: DeckCardMatch[];
  color?: 'good' | 'evil';
  meek?: boolean;
  /** "a Samaria Site": a Site that does not have it in its name may still be one. */
  site?: string;
}

interface Choice { group: Group; another: boolean }
type Zone = 'battle' | 'play' | 'discard' | 'banish' | 'hand' | 'active';
type Whose = 'any' | 'mine' | 'theirs';

/** `lasting`: a "while", which can stop and start; an "if" counts when its card is played. */
export type Condition = { unless?: boolean; lasting?: boolean } & (
  | { kind: 'equipped' | 'alone' | 'always' | 'handAdvantage' | 'occupied' | 'blockedFromHand' }
  /** It lies on the side of a player who does not own it. */
  | { kind: 'placedAcross' }
  | { kind: 'usedBy'; of: Choice[] }
  /** "If that Hero is a cloud Hero": the one this card was exchanged with. */
  | { kind: 'swappedFor'; is: Group }
  /** Opponent has at least this many good brigades in play. */
  | { kind: 'goodBrigades'; min: number }
  | { kind: 'count'; of: Choice[]; min: number; zone: Zone; whose: Whose }
  | { kind: 'all'; of: Group; are: Group }
);

/** Identifiers a group may name, longest first so "Temple priest" is read before "priest". */
const TRAITS = [
  'flood survivor', 'king of Israel', 'king of Judah', 'Israelite king', 'Armor of God', 'minor prophet', 'false prophet', 'Temple priest', 'high priest', 'empty tomb',
  'antediluvian', 'Assyrian', 'Babylonian', 'Bethany', 'Canaanite', 'Corinth', 'Deacon', 'Disciple', 'Edomite', 'Egyptian', 'emperor', 'giant', 'Greek', 'heretic', 'idol', 'Jerusalem',
  'judge', 'king', 'magician', 'martyr', 'missionary', 'Moabite', 'musician', 'nativity', 'patriarch', 'Persian', 'Pharisee', 'Philippi', 'Philistine', 'postexilic', 'priest', 'prophet',
  'Roman', 'Sadducee', 'Samaritan', 'Syrian', 'Thessalonica', 'thief', 'wilderness', 'animal', 'Herod', 'Pharaoh', 'lion',
];
const BOOKS = ['Genesis', 'Exodus', 'Numbers', 'Joshua', 'Judges', 'Ruth', 'Job', 'Isaiah', 'Ezekiel', 'Daniel', 'Acts', 'Revelation'];
const NUMBERS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const TYPES: Record<string, DeckCardMatch['types']> = {
  heroes: ['Hero'], hero: ['Hero'], 'evil characters': ['Evil Character'], 'evil character': ['Evil Character'], characters: ['character'], character: ['character'],
  enhancements: ['Enhancement'], enhancement: ['Enhancement'], artifacts: ['Artifact'], artifact: ['Artifact'], fortresses: ['Fortress'], fortress: ['Fortress'],
  'lost souls': ['Lost Soul'], 'lost soul': ['Lost Soul'], curses: ['Curse'], curse: ['Curse'], covenants: ['Covenant'], covenant: ['Covenant'],
};

/** The identifier a word names ("Philistines" → "Philistine"), if it is one of the known ones. */
export const traitIn = (text: string) => TRAITS.find((t) => new RegExp(` ${t === 'thief' ? '(thief|thieves)' : `${t}s?`}(?= )`, 'i').test(text));

/** Words a group ends in, as against a name: "Judges Enhancements", "Red Dragon". */
const NOUN = /\b(heroes|hero|characters?|enhancements?|artifacts?|fortress(es)?|lost souls?|curses?|covenants?|cards?|humans?|warriors?|weapons?|sites?|angels?|demons?)$/i;
const isName = (text: string) => /^(The )?[A-Z][\w'-]*( (the|of|and|in|[A-Z][\w'-]*))*$/.test(text) && !NOUN.test(text)
  // "High Priest" and "Assyrian King" are kinds of card.
  && TRAITS.reduce((rest, t) => rest.replace(new RegExp(` ${t}s?(?= )`, 'i'), ''), ` ${text} `).trim() !== '';

/** One kind of card, word by word. Null when a word is left over. */
export function readGroup(text: string): Group | null {
  const plain = text.replace(/’/g, "'").trim();
  if (isName(plain)) return { match: [{ names: [plain] }] };
  const site = /^(?:the )?([A-Z][\w' ]*) site$/i.exec(plain);
  if (site) return /^occupied$/i.test(site[1]) ? null : { site: site[1] };
  let rest = ` ${plain} `;
  const take = (pattern: RegExp) => {
    const found = pattern.exec(rest);
    if (found) rest = rest.replace(found[0], ' ');
    return found;
  };
  const group: Group = {};
  const match: DeckCardMatch = {};
  let described = false;
  const has = (yes: unknown) => {
    if (yes) described = true;
    return yes;
  };
  const type = take(/ (evil characters?|heroes|hero|characters?|enhancements?|artifacts?|fortress(?:es)?|lost souls?|curses?|covenants?)(?= $)/i);
  if (has(type)) match.types = TYPES[type![1].toLowerCase()];
  has(take(/ cards?(?= $)/i));
  if (has(take(/ meek(?= )/i))) group.meek = true;
  if (take(/ unique(?= )/i)) match.unique = true;
  const color = take(/ (good|evil)(?= )/i);
  if (has(color)) group.color = color![1].toLowerCase() as 'good' | 'evil';
  const testament = take(/ (OT|NT)(?= )/);
  if (has(testament)) match.testament = testament![1] as 'OT' | 'NT';
  const brigade = BRIGADES.find((b) => take(new RegExp(` ${b}( brigade)?(?= )`, 'i')));
  if (has(brigade)) match.brigades = [brigade!];
  if (has(take(/ (warrior class|warriors?)(?= )/i))) match.cardClass = 'Warrior';
  if (has(take(/ (weapon class|weapons?)(?= )/i))) match.cardClass = 'Weapon';
  if (has(take(/ (cloud|\?)(?= )/i))) match.cardClass = 'Cloud';
  if (has(take(/ \*(?= )/))) match.cardClass = 'Star';
  if (has(take(/ humans?(?= )/i))) match.human = true;
  // An angel or a demon may say so, or be one by its only brigade (REG).
  const spirit = take(/ (angel|demon)s?(?= )/i)?.[1].toLowerCase();
  for (let trait = traitIn(rest); has(trait); trait = traitIn(rest)) {
    take(new RegExp(` ${trait === 'thief' ? '(thief|thieves)' : `${trait}s?`}(?= )`, 'i'));
    match.traits = [...(match.traits ?? []), trait!];
  }
  // "a Daniel Hero" is from the book; "Daniel" alone is the character.
  if (described || spirit) {
    const book = BOOKS.find((b) => take(new RegExp(` ${b}(?= )`)));
    if (book) match.books = [book];
    else if (take(/ Gospel(?= )/)) match.books = ['Matthew', 'Mark', 'Luke', 'John'];
  }
  const name = rest.trim();
  if (name) {
    // Of a name, only "meek" and a color can be said: "your meek David".
    if (!isName(name) || Object.keys(match).length > 0 || spirit) return null;
    match.names = [name];
  } else if (!described && !spirit) return null;
  if (spirit) {
    group.match = spirit === 'angel'
      ? [{ ...match, traits: ['angel'] }, { ...match, types: ['Hero'], brigades: ['Silver'], singleBrigade: true }]
      : [{ ...match, traits: ['demon'] }, { ...match, types: ['Evil Character'], brigades: ['Orange'], singleBrigade: true }];
  } else if (Object.keys(match).length > 0) group.match = [match];
  return group;
}

/** "a martyr", "another good antediluvian", "David or a prophet". */
function readChoices(text: string): Choice[] | null {
  const choices: Choice[] = [];
  const parts = text.replace(/\s*\(or ([^)]*)\)/i, ' or $1').split(/,? or |, (?=[a-z])/);
  const noun = NOUN.exec(parts[parts.length - 1])?.[0];
  for (const part of parts) {
    const article = /^(another|an?|your) /i.exec(part);
    const words = article ? part.slice(article[0].length) : part;
    // "a Genesis or Revelation Hero": the noun is said once.
    const group = readGroup(article && noun && BOOKS.includes(words) ? `${words} ${noun}` : words);
    // "used by a taunting character": a word that is not known, not a name.
    if (!group || (article && !/your/i.test(article[1]) && group.match?.[0].names)) return null;
    choices.push({ group, another: article?.[1].toLowerCase() === 'another' });
  }
  return choices;
}

const numberOf = (word: string) => (/^\d+$/.test(word) ? Number(word) : NUMBERS.indexOf(word.toLowerCase()));

function counted(text: string, zone: Zone, whose: Whose): Condition | null {
  const many = /^(\w+) or more (.*)$/i.exec(text) ?? /^at least (\w+) (.*)$/i.exec(text) ?? /^more than (\w+) (.*)$/i.exec(text);
  const min = many ? numberOf(many[1]) + (/^more/i.test(text) ? 1 : 0) : 1;
  if (min < 1) return null;
  const what = many ? many[2] : text;
  const of = readChoices(what);
  return of && { kind: 'count', of, min, zone, whose: /^your /i.test(what) ? 'mine' : whose };
}

/** One condition, without its "if" or "while". */
function readClause(text: string): Condition | null {
  const t = text.trim().replace(/’/g, "'").replace(/^holder has /i, 'you have ');
  if (/^(equipped|alone|occupied)$/i.test(t)) return { kind: t.toLowerCase() as 'equipped' | 'alone' | 'occupied' };
  if (/^(played )?in battle$/i.test(t)) return { kind: 'always' };
  if (/^(this (character|card) )?blocked from hand$/i.test(t)) return { kind: 'blockedFromHand' };
  if (/^opponent has (hand advantage|more cards in hand than you)$/i.test(t)) return { kind: 'handAdvantage' };
  let found = /^used by (.*)$/i.exec(t);
  if (found) {
    const of = readChoices(found[1]);
    return of && { kind: 'usedBy', of };
  }
  if ((found = /^that Hero is an? (.*)$/i.exec(t))) {
    const is = readGroup(found[1]);
    // Not known yet when the card is played: the exchange comes after.
    return is && { kind: 'swappedFor', is, lasting: true };
  }
  if ((found = /^all (?:of )?your (.*?)(?: in play)? are (.*)$/i.exec(t))) {
    const of = readGroup(found[1]);
    const are = readGroup(found[2]);
    return of && are && { kind: 'all', of, are };
  }
  if ((found = /^opposed by (.*)$/i.exec(t))) return counted(found[1], 'battle', 'theirs');
  if ((found = /^no (.*) (?:is|are) in battle$/i.exec(t))) {
    const some = counted(found[1], 'battle', 'any');
    return some && { ...some, unless: true };
  }
  // "While Hero is in battle" is the player's own; "more than one Hero" and "no Hero" are anyone's.
  if ((found = /^(.*) (?:is|are) in (battle|play)$/i.exec(t))) return counted(found[1], found[2].toLowerCase() as Zone, /^Hero$/i.test(found[1]) ? 'mine' : 'any');
  if ((found = /^(.*) (?:is|are) in (?:(your|opponent's|an?) )?discard pile$/i.exec(t))) {
    return counted(found[1], 'discard', /^opp/i.test(found[2] ?? '') ? 'theirs' : /^a/i.test(found[2] ?? '') ? 'any' : 'mine');
  }
  if ((found = /^(.*) is activ(?:e|ated)$/i.exec(t))) return counted(found[1], 'active', 'any');
  if ((found = /^(you|opponent|a player) (?:controls?|have|has) (.*?)(?: in play)?$/i.exec(t))) {
    return counted(found[2], 'play', found[1].toLowerCase() === 'you' ? 'mine' : /^opp/i.test(found[1]) ? 'theirs' : 'any');
  }
  return null;
}

/** "If you control Noah's Ark, while your Ham is in battle": all must hold. Null when any part cannot be read. */
export function readConditions(text: string): Condition[] | null {
  const conditions: Condition[] = [];
  const placed = /^Place on (\w+): While in battle, \1 has .* and$/.exec(text);
  if (placed) return [{ kind: 'count', of: [{ group: { match: [{ names: [placed[1]] }] }, another: false }], min: 1, zone: 'battle', whose: 'mine', lasting: true }];
  for (const part of text.replace(/,$/, '').split(/, (?=if |while |unless )/i)) {
    const found = /^(if|while|unless) (.*)$/i.exec(part.trim());
    if (!found) return null;
    const whole = readClause(found[2]);
    const clauses = whole ? [whole] : found[2].split(' and ').map(readClause);
    for (const clause of clauses) {
      if (!clause) return null;
      conditions.push({ ...clause, ...(/unless/i.test(found[1]) && { unless: true }), ...(/while/i.test(found[1]) && { lasting: true }) });
    }
  }
  return conditions;
}

const not = (a: Answer): Answer => (a === 'yes' ? 'no' : a === 'no' ? 'yes' : 'maybe');
const any = (answers: Answer[]): Answer => (answers.includes('yes') ? 'yes' : answers.includes('maybe') ? 'maybe' : 'no');
export const every = (answers: Answer[]): Answer => (answers.includes('no') ? 'no' : answers.includes('maybe') ? 'maybe' : 'yes');

/** What each character's printings say it is, for old cards printed without identifiers. */
let identifiers: Map<string, string> | null = null;
const person = (name: string) => name.replace(/\s*[([,].*$/, '').trim().toLowerCase();
function identifiersOf(name: string): string {
  if (!identifiers) {
    identifiers = new Map();
    for (const c of CARDS) if (c.identifier && isCharacter(c.type)) identifiers.set(person(c.name), `${identifiers.get(person(c.name)) ?? ''}, ${c.identifier}`);
  }
  return identifiers.get(person(name)) ?? '';
}

export function inGroup(card: TableCard, group: Group): Answer {
  // REG 11.1, Meek: a card without a special ability is meek, so most tokens are.
  if (group.meek && !card.isMeek && !/^(meek\b|\s*$)/i.test(card.specialAbility)) return 'no';
  // A captured character is no longer a Hero or an Evil Character (REG 11.1).
  if (card.zone === 'land-of-bondage' && isCharacter(card.type) && group.match?.every((m) => m.types?.every((t) => t === 'Hero' || t === 'Evil Character'))) return 'no';
  // A Lost Soul is neither good nor evil.
  if (group.color && isLostSoul(card)) return 'no';
  const color = group.color ? colorOf(card) : null;
  if (color && color !== group.color) return 'no';
  const sure: Answer = group.color && !color ? 'maybe' : 'yes';
  if (group.site) return !/\b(site|city)\b/i.test(card.type) ? 'no' : new RegExp(`\\b${group.site}\\b`, 'i').test(card.name) ? 'yes' : 'maybe';
  if (!group.match) return sure;
  // "Hero Token": a token counts as any other card of its type (REG 11.1, Token).
  const fields = { ...card, type: card.type.replace(/ Token$/, ''), cardName: card.name };
  if (matchesDeckCard(fields, group.match)) return sure;
  // Goliath's first printing does not say he is a Philistine, but a later one does.
  if (card.identifier.trim() === '' && group.match.some((m) => m.traits) && isCharacter(card.type)
    && matchesDeckCard({ ...fields, identifier: identifiersOf(card.name) }, group.match)) return 'maybe';
  return 'no';
}

/** The characters that could be using `enhancement`. */
export function usersOf(enhancement: TableCard, table: Table): TableCard[] {
  const color = colorOf(enhancement);
  return table.battle.filter((c) => (enhancement.equippedTo
    ? c.id === enhancement.equippedTo
    : c.id !== enhancement.id && c.ownerId === enhancement.ownerId && isCharacter(c.type) && (!color || colorOf(c) !== (color === 'good' ? 'evil' : 'good'))));
}

/** Is the character using `enhancement` one of these? "Maybe" when only some of those who could be are. */
export function usedBy(enhancement: TableCard, table: Table, fits: (user: TableCard) => Answer): Answer {
  const users = usersOf(enhancement, table);
  const said = users.filter((c) => c.id === enhancement.user);
  const answers = (said.length > 0 ? said : users).map(fits);
  return answers.length > 0 && answers.every((a) => a === answers[0]) ? answers[0] : 'maybe';
}

function cardsIn(zone: Zone, whose: Whose, card: TableCard, table: Table): TableCard[] {
  const where = zone === 'battle' ? table.battle
    : zone === 'play' ? [...table.battle, ...table.others.filter((c) => (c.zone === 'territory' || c.zone === 'land-of-bondage') && !c.faceDown)]
    // An inactive Artifact lies face down in Territory.
    : zone === 'active' ? table.others.filter((c) => c.zone === 'territory' && !c.faceDown)
    : table.others.filter((c) => c.zone === zone);
  return where.filter((c) => whose === 'any' || (c.ownerId === card.ownerId) === (whose === 'mine'));
}

export const isEquipped = (card: TableCard, table: Table) =>
  table.battle.some((c) => c.equippedTo === card.id && matchesDeckCard({ ...c, cardName: c.name }, [{ cardClass: 'Weapon' }]));

/** How far apart, in parts of the Territory, two cards may lie for one to be on the other: about half a card. */
const ON_TOP = { x: 0.04, y: 0.25 };
/** Is `card` on `holder`? The game does not record who is in a Fortress, only where each card lies. */
export const liesOn = (card: TableCard, holder: TableCard) => card.zone === holder.zone && card.ownerId === holder.ownerId
  && (card.equippedTo === holder.id || (!!card.at && !!holder.at && Math.abs(card.at.x - holder.at.x) < ON_TOP.x && Math.abs(card.at.y - holder.at.y) < ON_TOP.y));
/**
 * Does `card` hold someone? "Holds any # of angels": a character of that kind
 * lies on it.
 */
function isOccupied(card: TableCard, table: Table): boolean {
  const held = /\bholds (?:any (?:#|number) of|an?|\d+) (?:good |evil )?([^,\]]+)/i.exec(card.identifier)?.[1].replace(/\bBlack\b/, 'black');
  const group = held ? readGroup(held) : null;
  return table.others.some((c) => c.id !== card.id && liesOn(c, card) && !c.faceDown && isCharacter(c.type)
    && (!group || inGroup(c, group) !== 'no'));
}

/** Does `condition`, printed on `card`, hold? */
export function holds(condition: Condition, card: TableCard, table: Table): Answer {
  const { unless, ...plain } = condition;
  if (unless) return not(holds(plain as Condition, card, table));
  switch (condition.kind) {
    case 'always': return 'yes';
    case 'equipped': return isEquipped(card, table) ? 'yes' : 'no';
    case 'occupied': return isOccupied(card, table) ? 'yes' : 'no';
    case 'blockedFromHand': return card.blockedFromHand !== undefined ? 'yes' : 'no';
    case 'placedAcross': return card.borrowed ? 'yes' : 'no';
    case 'alone': return table.battle.some((c) => c.id !== card.id && c.ownerId === card.ownerId && isCharacter(c.type)) ? 'no' : 'yes';
    case 'handAdvantage': {
      const mine = table.hands?.get(card.ownerId);
      if (!mine) return 'maybe';
      return any([...table.hands!].filter(([owner]) => owner !== card.ownerId)
        .map(([, theirs]) => (theirs.low > mine.high ? 'yes' : theirs.high > mine.low ? 'maybe' : 'no')));
    }
    case 'usedBy':
      // "If used by …" on a character's own text would be about its Enhancements.
      return isEnhancement(card.type) ? usedBy(card, table, (user) => any(condition.of.map((o) => inGroup(user, o.group)))) : 'maybe';
    case 'swappedFor': {
      const hero = table.swapped?.get(card.id);
      return hero ? inGroup(hero, condition.is) : 'no';
    }
    case 'goodBrigades': {
      const cards = cardsIn('play', 'theirs', card, table).filter((c) => c.zone !== 'land-of-bondage').map(goodBrigadesOf);
      const count = (of: typeof cards) => new Set(of.flatMap((c) => c.brigades)).size;
      return count(cards.filter((c) => c.sure)) >= condition.min ? 'yes' : count(cards) >= condition.min ? 'maybe' : 'no';
    }
    case 'all': {
      const ones = cardsIn('play', 'mine', card, table).filter((c) => inGroup(c, condition.of) !== 'no');
      return every(ones.map((c) => inGroup(c, condition.are)));
    }
    case 'count': {
      const answers = cardsIn(condition.zone, condition.whose, card, table)
        .map((c) => any(condition.of.map((o) => (o.another && c.id === card.id ? 'no' : inGroup(c, o.group)))));
      const sure = answers.filter((a) => a === 'yes').length;
      if (sure >= condition.min) return 'yes';
      return answers.filter((a) => a !== 'no').length >= condition.min ? 'maybe' : 'no';
    }
  }
}

const LABEL = /[\s/]*\b(STAR|HERO|HE|H|EC|GE|EE|GOOD|EVIL|FORTRESS|FORT|F|ART|A|CURSE|SITE):\s*/;
const HALVES: Record<string, { type: string; alignment: string; labels: string[] }> = {
  Hero: { type: 'Hero', alignment: 'Good', labels: ['HERO', 'H'] },
  'Evil Character': { type: 'Evil Character', alignment: 'Evil', labels: ['EC'] },
  GE: { type: 'GE', alignment: 'Good', labels: ['GE', 'HE', 'GOOD'] },
  EE: { type: 'EE', alignment: 'Evil', labels: ['EE', 'EVIL'] },
  Covenant: { type: 'Covenant', alignment: 'Good', labels: ['GE', 'HE'] },
  Curse: { type: 'Curse', alignment: 'Evil', labels: ['EE'] },
};

/**
 * The half of a card that is in use in the battle, with only that half's text.
 * An attacker brings Heroes and a blocker Evil Characters; an Enhancement is
 * good or evil by the characters on its side. A card that could be either
 * still comes back whole.
 */
export function asPlayed(card: TableCard, attacking: boolean, own: readonly TableCard[]): TableCard {
  const types = card.type.replace(/ Token$/, '').split('/').map((t) => t.trim()).filter((t) => t in HALVES);
  let half = types.length === 1 ? types[0] : undefined;
  if (types.length > 1) {
    if (types.includes('Hero') && types.includes('Evil Character')) half = attacking ? 'Hero' : 'Evil Character';
    else if (types.includes('GE') && types.includes('EE')) {
      const characters = own.filter((c) => isCharacter(c.type)).map(colorOf);
      if (characters.length > 0 && characters.every((c) => c !== null && c === characters[0])) half = characters[0] === 'good' ? 'GE' : 'EE';
      else if (card.playedAs) half = card.playedAs === 'good' ? 'GE' : 'EE';
    } else if (types.includes('GE') && types.includes('Evil Character')) half = attacking ? 'GE' : 'Evil Character';
  }
  if (!half) return card;
  const { type, alignment, labels } = HALVES[half];
  const parts = card.specialAbility.replace(/\((Star|Hero)\)/g, (_, w) => `${w.toUpperCase()}:`).split(new RegExp(LABEL, 'g'));
  // [text before any label, label, its text, label, its text, …]
  const kept = [parts[0]];
  for (let i = 1; i < parts.length; i += 2) if (labels.includes(parts[i])) kept.push(parts[i + 1]);
  const readable = parts.length === 1 || kept.length > 1 || kept[0].trim() !== '';
  return {
    ...card,
    ...(types.length > 1 && { type, alignment, dual: true }),
    specialAbility: readable ? kept.map((k) => k.trim()).filter(Boolean).join(' ') : card.specialAbility,
  };
}
