import { matchesDeckCard, type DeckCardMatch } from '@/lib/cards/cardAbilities';
import { every, holds, inGroup, readConditions, readGroup, traitIn, usedBy, type Condition, type Group, type Table } from './conditions';
import { valueOfX } from './xValue';
import { BRIGADES, colorOf, isCharacter, isEnhancement, isLostSoul, isNeutral, sentencesOf, type Answer, type TableCard } from './tableCard';

/**
 * "Negate Heroes", "Negate evil cards in battle", "Prevent Enhancements": read
 * from a card's text, and matched against the other cards in the battle.
 *
 * REG 11.1: "Negate Heroes" means all abilities on all Heroes. It negates the
 * ones already there and prevents the ones still to come, for the rest of the
 * battle. "Prevent" only does the second half.
 *
 * Left out, because a stamp on the whole card would be wrong: abilities that
 * stop one kind of ability ("Negate protect abilities"), or that name one card
 * ("Negate an evil card"). Lost Souls, Sites, Artifacts and neutral cards are
 * skipped as targets: in a battle every card is played as good or as evil.
 * What negates Lost Souls and neutral cards is read by lostSouls.ts.
 */

export const PLACES = ['artifact', 'site', 'fortress', 'covenant', 'curse'] as const;
/** What stays on the table outside the battle: read by negatesPlaces in lostSouls.ts. */
export type Place = (typeof PLACES)[number];

/** Is `card`, lying outside the battle, one of these? A Covenant or Curse there is active as an Artifact; a City is a Site in a Land of Bondage and a Fortress anywhere else. */
export function isPlace(card: TableCard, kind: Place): Answer {
  const is = new RegExp(`\\b${kind}\\b`, 'i').test(card.type)
    || (kind === 'artifact' && /\b(covenant|curse)\b/i.test(card.type))
    || (/\bcity\b/i.test(card.type) && kind === (card.zone === 'land-of-bondage' ? 'site' : 'fortress'));
  // An Evil Character/Fortress lies in a Territory as either.
  return !is ? 'no' : isCharacter(card.type) ? 'maybe' : 'yes';
}

/** One of the groups a mass effect hits; every field that is set must hold. */
export interface Target {
  kind: 'card' | 'character' | 'hero' | 'evil character' | 'enhancement' | 'lost soul' | 'neutral' | Place;
  color?: 'good' | 'evil';
  byOpponent?: boolean;
  /** Only cards of the player on whose side the source lies. */
  sameSide?: boolean;
  multiBrigade?: boolean;
  /** "toughness X or less" is `max: 'X'`; "less than X" is one below it. */
  number?: { stat: 'strength' | 'toughness'; max?: number | 'X'; min?: number | 'X'; below?: boolean };
  notWeapon?: boolean;
  /** "dual icon cards": Covenants, Curses, Cities and cards of two types. */
  dualIcon?: boolean;
  /** "(except Persians if a Persian king is in play)". */
  when?: Condition[];
  /** "Enhancements used by Heroes (except meek Heroes)". */
  usedBy?: { of: Group; except?: Group };
  /** What the deck search filters already know how to check. */
  match?: DeckCardMatch;
  /** False when some of the words could not be read or checked. */
  sure: boolean;
}

export interface MassEffect {
  verb: 'negate' | 'prevent';
  targets: Target[];
  except: Target[];
  /** "(except band abilities)": a card with one keeps part of its text. */
  exceptBand: boolean;
  /** Works only for a blocker ("While blocking, …"). */
  ifBlocking: boolean;
  /** What must hold for it to work, when the table can check it. */
  conditions?: Condition[];
  /** "While in battle, …" stops when its card leaves; anything else lasts out the battle (REG 11.1, and a Discord ruling of May 27, 2025). */
  whileThere: boolean;
  /** "in battle", or "in territories"; without either, every card in play (REG 11.1, Targeting). */
  place?: 'battle' | 'territories';
  /** False when the text has a choice or a condition the table cannot check. */
  sure: boolean;
  /** "You may … to negate": its player says whether they do. */
  optional?: true;
  /** The group in words, for the tests: "evil cards". */
  label: string;
}

/** A "while" about the card itself ends when it leaves; "while you control a meek Hero" goes on without it, for the rest of the battle. */
export const LEAVES = /\bwhile (in battle|blocking|attacking|rescuing|alone|equipped)\b/i;

/** Words for a group of characters, by what the card carries for it. */
const CLASSES = { 'territory class': 'Territory', warriors: 'Warrior', cloud: 'Cloud', '\\?': 'Cloud', '\\*': 'Star' } as const;
const BOOKS = ['Genesis', 'Judges', 'Job', 'Daniel', 'Acts', 'Revelation'];

/** "You may discard an animal to", "Opponent may … If they do not,": only its player knows. */
const OPTION = /^(?:((?:if|while) [^,]*), )?(?:you may .*|banish this card to|if they do not,)$/i;
/** The conditions before a "you may"; null when it is no option, or they cannot be read. */
export function conditionsOfOption(lead: string): Condition[] | null {
  const option = OPTION.exec(lead);
  return option && (option[1] ? readConditions(option[1]) : []);
}

/** The mass effects on a card, in the order they are printed. */
export function massEffectsOf(ability: string): MassEffect[] {
  const effects: MassEffect[] = [];
  const sentences = sentencesOf(ability);
  sentences.forEach((sentence, i) => {
    const found = /\b(negate|prevent)s?\b (.*)$/i.exec(sentence);
    if (!found) return;
    const lead = sentence.slice(0, found.index).trim();
    // One card, a one-off, or "negate and discard": the card is gone anyway.
    if (/^(a|an|any|the|that|those|up to|one|each|last|and)\b/i.test(found[2]) || /\bcurrently\b/i.test(found[2])) return;

    let body = found[2]
      .replace(/’/g, "'")
      .replace(/\bEvil Character (?=Characters|weapons)/gi, 'evil ')
      .replace(/\bcharacter and enhancement cards\b/i, 'characters and Enhancements')
      .replace(/\bcharacter cards\b/i, 'characters')
      .replace(/\(and weapons\)/i, 'and weapons')
      .replace(/\(\/\*\) /, '')
      // Another ability in the same sentence.
      .replace(/(,| and|, or) (you|add|protect|discard|draw|band|take|capture|withdraw)\b.*$/i, '');
    const exceptions: string[] = [];
    body = body
      .replace(/\s*\((except|or) ([^)]*)\)/gi, (_, word, what) => {
        exceptions.push(word.toLowerCase() === 'or' ? '?' : what);
        return '';
      })
      .replace(/,? except (.*)$/i, (_, what) => {
        exceptions.push(what);
        return '';
      })
      .replace(/^(all )?((special )?abilities on )?(all )?/i, '');
    // One kind of ability, one card's Enhancements, or cards that are not in the battle.
    if (/\b(abilit|abilt|access|immunity)|\bused by that\b/i.test(body)) return;
    if (/\bterritor(?!y class)|\bhands?\b|\bside battle\b/i.test(body) && !/\bin battle\b/i.test(body)) return;

    const targets = targetsIn(body);
    if (targets.length === 0) return;
    // "Enhancements used by Heroes (except meek Heroes)" spares the users.
    if (targets.length === 1 && targets[0].usedBy && exceptions.length === 1) {
      const except = readGroup(exceptions[0]);
      if (except) {
        targets[0].usedBy.except = except;
        exceptions.pop();
      }
    }
    const exceptBand = exceptions.some((e) => /\bband/i.test(e));
    const except = exceptions
      .filter((e) => !/\bband|^this\b/i.test(e))
      .flatMap((e) => {
        const read = / if /i.test(e) ? [] : targetsIn(e);
        if (read.length > 0) return read;
        const [, what, when] = /^(.*?) (if .*)$/i.exec(e) ?? [null, e, ''];
        const group = targetOf(what!);
        const conditions = when ? readConditions(when) : [];
        if (group && conditions === null) group.sure = false;
        else if (group && conditions!.length > 0) group.when = conditions!;
        return [group ?? { kind: 'card' as const, sure: false }];
      });
    // "TOP:" is the side a card is played on. The table cannot tell which half
    // of a dual card ("EE:") was played, and "ART:" and "FORT:" never fight.
    const label = sentences.slice(0, i + 1).join('. ').match(/\b[A-Z]+:/g)?.at(-1) ?? null;
    if (label === 'ART:' || label === 'FORT:') return;
    const onlyLabel = new Set(sentences.join('. ').match(/\b[A-Z]+:/g)).size === 1 && label !== 'EC:';
    const condition = lead.replace(/^\/? ?[A-Z]+: ?/, '');
    const ifBlocking = /^(if|while) blocking,$/i.test(condition);
    // "Negate …, or you may discard a Hero": one or the other.
    const option = conditionsOfOption(condition) ?? (!condition && /, or you may\b/i.test(found[2]) ? [] : null);
    const conditions = option ?? (condition && !ifBlocking && !/^while in battle,$/i.test(condition) ? readConditions(condition) : []);
    effects.push({
      verb: found[1].toLowerCase() as 'negate' | 'prevent',
      targets,
      except,
      exceptBand,
      ifBlocking,
      ...(conditions?.length && { conditions }),
      whileThere: LEAVES.test(condition),
      ...(/\bin (the )?(battle|field of battle)\b/i.test(found[2]) && { place: 'battle' as const }),
      sure: (label === null || label === 'TOP:' || onlyLabel)
        && conditions !== null && !option,
      ...(option && { optional: true as const }),
      label: `${except.length > 0 || targets.some((t) => !t.sure || t.number || t.notWeapon || t.dualIcon || t.match?.nameIncludes) ? 'some ' : ''}${labelOf(body, targets)}`,
    });
  });
  return effects;
}

/** "Negate characters in territories", "Negate Heroes and good Enhancements in opponents' territories". */
export function territoryEffectsOf(ability: string): MassEffect[] {
  return sentencesOf(ability).flatMap((whole): MassEffect[] => {
    // Possessing Spirit, for as long as it lies on the other player's card.
    if (/\bplace this card on a good card: negate good cards in that good card['’]s controller['’]s territory\b/i.test(whole)) {
      return [{ verb: 'negate', targets: [{ kind: 'card', color: 'good', sameSide: true, sure: true }], except: [], exceptBand: false, ifBlocking: false,
        conditions: [{ kind: 'placedAcross', lasting: true }], whileThere: true, place: 'territories', sure: true, label: 'good cards' }];
    }
    // "Negate evil and neutral cards in territories and Evil Characters in battle": massEffectsOf has the second half.
    const sentence = whole.replace(/( in territories) and [^,]* in battle$/i, '$1');
    const found = /^(.*\b(?:negate|prevent)s? .*?) in (?:the )?(opponents?['’]?s? |other )?territor(?:y|ies)\b(.*)$/i.exec(sentence);
    if (!found || /\bin battle\b/i.test(sentence)) return [];
    return massEffectsOf(`${found[1]}${found[3]}`).map((effect): MassEffect => ({
      ...effect,
      place: 'territories',
      targets: effect.targets.map((t) => (found[2] || effect.targets[0].byOpponent ? { ...t, byOpponent: true } : t)),
    }));
  });
}

const NOUN = /\b(evil characters|good characters|characters|heroes|enhancements|weapons|cards|humans|demons)\b/i;

/** "evil and neutral cards", "Enhancements and other characters", "OT evil Enhancements". */
function targetsIn(text: string): Target[] {
  const title = /\bwith (?:the word )?(.*) in the title/i.exec(text);
  const words = title?.[1].split(/,? or |, /).map((w) => w.replace(/['"“”‘]/g, '').trim());
  const parts = text.replace(title?.[0] ?? '', '').split(/, and |, | and /);
  const targets: Target[] = [];
  // Backwards, so "Purple and Blue brigade Enhancements" gives both their noun.
  let tail = '';
  for (const part of parts.reverse()) {
    let own = part;
    const noun = NOUN.exec(part);
    if (noun) tail = part.slice(noun.index);
    else if (/\b(fortresses|sites|lost souls|artifacts|curses|covenants)\b/i.test(part)) {
      tail = '';
      continue;
    } else if (tail) own = `${part} ${tail}`;
    else continue;
    const target = targetOf(own);
    if (!target) continue;
    if (words) target.match = { ...target.match, nameIncludes: words };
    targets.unshift(target);
  }
  return targets;
}

/** One group, word by word. Null for one that has no place in a battle. */
function targetOf(text: string): Target | null {
  if (/\bneutral\b|\bterritor(?!y class)|\bLost Soul cards\b/i.test(text)) return null;
  let rest = ` ${text} `;
  const take = (pattern: RegExp) => {
    const found = pattern.exec(rest);
    if (found) rest = rest.replace(found[0], ' ');
    return found;
  };
  const target: Target = { kind: 'card', sure: true };
  take(/ this turn(?= )/i);
  const user = take(/ used by (.*?)(?= $)/i);
  if (user) {
    const of = readGroup(user[1]);
    if (of) target.usedBy = { of };
    else target.sure = false;
  }
  const match: DeckCardMatch = {};
  take(/ (used )?in (the )?(battle|field of battle)(?= )/i);
  take(/ during that battle(?= )/i);
  take(/ (all )?other(?= )/i);
  if (take(/ opponents?'?s?'?(?= )/i)) target.byOpponent = true;
  const number = take(/ with (?:a )?(strength|toughness) (?:(less) than )?(\w+)(?: or (less|greater))?(?= )/i);
  if (number) {
    const n = number[3] === 'X' ? 'X' : Number(number[3]);
    if (Number.isNaN(n)) target.sure = false;
    else target.number = {
      stat: number[1].toLowerCase() as 'strength' | 'toughness',
      ...(number[4]?.toLowerCase() === 'greater' ? { min: n } : { max: n }),
      ...(number[2] && { below: true }),
    };
  }
  if (take(/ non-weapon class(?= )/i)) target.notWeapon = true;
  if (take(/ dual[- ]icon(?= )/i)) target.dualIcon = true;
  if (take(/ multi-brigade(?= )/i)) target.multiBrigade = true;
  const testament = take(/ (OT|NT)(?= )/);
  if (testament) match.testament = testament[1] as 'OT' | 'NT';
  const brigade = BRIGADES.find((b) => take(new RegExp(` ${b}( brigade)?(?= )`, 'i')));
  if (brigade) match.brigades = [brigade];
  const book = BOOKS.find((b) => take(new RegExp(` (those with a )?${b}( reference)?(?= )`)));
  if (book) match.books = [book];

  for (const [word, cardClass] of Object.entries(CLASSES)) if (take(new RegExp(` ${word}(?= )`, 'i'))) match.cardClass = cardClass;
  const trait = traitIn(rest);
  if (trait) {
    take(new RegExp(` ${trait}s?(?= )`, 'i'));
    match.traits = [trait];
  }

  const color = take(/ (good|evil)(?= )/i);
  if (color) target.color = color[1].toLowerCase() as 'good' | 'evil';
  const noun = take(/ (characters|heroes|enhancements|weapons|cards|humans|demons)(?= )/i)?.[1].toLowerCase();
  if (noun === 'characters') target.kind = target.color === 'evil' ? 'evil character' : target.color === 'good' ? 'hero' : 'character';
  else if (noun === 'heroes') target.kind = 'hero';
  else if (noun === 'enhancements') target.kind = 'enhancement';
  else if (noun === 'weapons') {
    target.kind = 'enhancement';
    match.cardClass = 'Weapon';
  } else if (noun === 'humans') {
    target.kind = 'character';
    match.human = true;
  } else if (noun === 'demons') {
    target.kind = 'character';
    match.traits = ['demon'];
  }
  if (take(/ human(?= )/i)) match.human = true;
  if (rest.trim() !== '') target.sure = false;
  if (Object.keys(match).length > 0) target.match = match;
  return target;
}

export function labelOf(body: string, targets: Target[]): string {
  const [only] = targets;
  if (targets.length === 1 && only.kind === 'card' && !only.color && !only.match && !only.multiBrigade && !only.number) {
    return /\bother\b/i.test(body) ? 'all other cards' : 'cards';
  }
  const names = { card: 'cards', character: 'characters', hero: 'Heroes', 'evil character': 'Evil Characters', enhancement: 'Enhancements', 'lost soul': 'Lost Souls', neutral: 'neutral cards', artifact: 'Artifacts', site: 'Sites', fortress: 'Fortresses', covenant: 'Covenants', curse: 'Curses' };
  return targets.map((t) => [
    t.byOpponent && 'opponent’s',
    t.match?.testament,
    t.match?.brigades?.[0],
    t.multiBrigade && 'multi-brigade',
    t.kind !== 'hero' && t.kind !== 'evil character' && t.color,
    t.match?.cardClass ? 'weapons' : t.match?.traits?.[0] === 'demon' ? 'demons' : t.match?.human && t.kind === 'character' ? 'humans' : names[t.kind],
  ].filter(Boolean).join(' ')).join(' and ');
}

export const isPlaceKind = (kind: Target['kind']): kind is Place => PLACES.some((p) => p === kind);

function fits(card: TableCard, target: Target, source: TableCard, table: Table): Answer {
  if (target.byOpponent && card.ownerId === source.ownerId) return 'no';
  if (target.sameSide && card.ownerId !== source.ownerId) return 'no';
  if (target.dualIcon && !card.dual && !/\/|\b(city|covenant|curse)\b/i.test(card.type)) return 'no';
  const met = every((target.when ?? []).map((c) => holds(c, source, table)));
  if (met === 'no') return 'no';
  // A dual card was played as one of its halves; the table cannot tell which.
  const dual = isCharacter(card.type) && isEnhancement(card.type) || /hero/i.test(card.type) && /evil character/i.test(card.type);
  let answer: Answer = target.sure ? met : 'maybe';
  if (target.kind !== 'card') {
    const is =
      target.kind === 'enhancement' ? isEnhancement(card.type)
      : target.kind === 'lost soul' ? isLostSoul(card)
      : target.kind === 'neutral' ? isNeutral(card) !== 'no'
      : isPlaceKind(target.kind) ? isPlace(card, target.kind) !== 'no'
      : target.kind === 'character' ? isCharacter(card.type)
      : target.kind === 'hero' ? /\bhero\b/i.test(card.type)
      : /\bevil character\b/i.test(card.type);
    if (!is) return 'no';
    if (target.kind === 'neutral') answer = every([answer, isNeutral(card)]);
    if (isPlaceKind(target.kind)) answer = every([answer, isPlace(card, target.kind)]);
    if (dual && !(target.kind === 'character' && !isEnhancement(card.type))) answer = 'maybe';
  }
  if (target.color) {
    const color = colorOf(card);
    if (color === null) answer = 'maybe';
    else if (color !== target.color) return 'no';
  }
  if (target.number) {
    const { stat, max = Infinity, min = -Infinity, below } = target.number;
    const x = max === 'X' || min === 'X' ? valueOfX(source, table) : 0;
    const printed = card[stat].trim();
    // "X", "*" and "8 (6)" have no one number.
    if (x === null || !/^-?\d+$/.test(printed)) answer = 'maybe';
    else {
      const most = (max === 'X' ? x : max) - (below ? 1 : 0);
      if (Number(printed) > most || Number(printed) < (min === 'X' ? x : min)) return 'no';
    }
  }
  if (target.multiBrigade) {
    if (/\(/.test(card.brigade)) answer = 'maybe';
    else if (!/multi|\//i.test(card.brigade)) return 'no';
  }
  // Without class or identifier (a card nobody has shared) nothing can be ruled out.
  const fields = { ...card, cardName: card.name };
  if (target.notWeapon && matchesDeckCard(fields, [{ cardClass: 'Weapon' }])) return 'no';
  if (target.match) {
    const { traits, ...match } = target.match;
    if (!matchesDeckCard(fields, [match])) return 'no';
    if (traits) answer = every([answer, inGroup(card, { match: [{ traits }] })]);
  }
  if (target.usedBy) {
    const { of, except } = target.usedBy;
    answer = every([answer, usedBy(card, table, (c) => {
      const spared = except ? inGroup(c, except) : 'no';
      return every([inGroup(c, of), spared === 'yes' ? 'no' : spared === 'no' ? 'yes' : 'maybe']);
    })]);
  }
  return answer;
}

/** Does `effect`, on `source`, stop `card`? */
export function massHits(card: TableCard, effect: MassEffect, source: TableCard, table: Table): Answer {
  // Nothing on it to negate.
  if (card.specialAbility.trim() === '' || card.isMeek) return 'no';
  const answers = effect.targets.map((t) => fits(card, t, source, table));
  let answer: Answer = answers.includes('yes') ? 'yes' : answers.includes('maybe') ? 'maybe' : 'no';
  for (const except of effect.except) {
    const spared = fits(card, except, source, table);
    answer = every([answer, spared === 'yes' ? 'no' : spared === 'no' ? 'yes' : 'maybe']);
  }
  if (effect.exceptBand && /\bband/i.test(card.specialAbility)) answer = every([answer, 'maybe']);
  return effect.sure ? answer : every([answer, 'maybe']);
}
