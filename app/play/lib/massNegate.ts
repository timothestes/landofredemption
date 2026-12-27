import { matchesDeckCard, type DeckCardMatch } from '@/lib/cards/cardAbilities';
import { colorOf, isCharacter, isEnhancement, needsOf, sentencesOf, type Answer, type Needs, type TableCard } from './tableCard';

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
 */

/** One of the groups a mass effect hits; every field that is set must hold. */
interface Target {
  kind: 'card' | 'character' | 'hero' | 'evil character' | 'enhancement';
  color?: 'good' | 'evil';
  byOpponent?: boolean;
  multiBrigade?: boolean;
  number?: { stat: 'strength' | 'toughness'; max?: number; min?: number };
  notWeapon?: boolean;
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
  needs?: Needs;
  /** "While in battle, …" stops when its card leaves; anything else lasts out the battle (REG 11.1). */
  whileThere: boolean;
  /** False when the text has a choice or a condition the table cannot check. */
  sure: boolean;
  /** The group in words, for the badge: "evil cards". */
  label: string;
}

const BRIGADES = ['pale green', 'black', 'blue', 'brown', 'clay', 'crimson', 'gold', 'gray', 'green', 'orange', 'purple', 'red', 'silver', 'teal', 'white'];
/** Words for a group of characters, by what the card carries for it. */
const CLASSES = { warriors: 'Warrior', cloud: 'Cloud', '\\*': 'Star' } as const;
const TRAITS = { Romans: 'Roman', prophets: 'Prophet', disciples: 'Disciple', wilderness: 'Wilderness', nativity: 'Nativity', Philippi: 'Philippi' };
const BOOKS = ['Genesis', 'Judges', 'Job', 'Daniel', 'Acts', 'Revelation'];

/** The mass effects on a card, in the order they are printed. `isMeek`: turned to its other side. */
export function massEffectsOf(ability: string, isMeek = false): MassEffect[] {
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
    if (/\bterritor|\bhands?\b|\bside battle\b/i.test(body) && !/\bin battle\b/i.test(body)) return;

    const targets = targetsIn(body);
    if (targets.length === 0) return;
    const exceptBand = exceptions.some((e) => /\bband/i.test(e));
    const except = exceptions
      .filter((e) => !/\bband|^this\b/i.test(e))
      .flatMap((e) => {
        const read = targetsIn(e);
        if (read.length > 0) return read;
        const group = targetOf(e);
        return [group ?? { kind: 'card' as const, sure: false }];
      });
    // "TOP:" is the side a card is played on. The table cannot tell which half
    // of a dual card ("EE:") was played, and "ART:" and "FORT:" never fight.
    const label = sentences.slice(0, i + 1).join('. ').match(/\b[A-Z]+:/g)?.at(-1) ?? null;
    if (label === 'ART:' || label === 'FORT:') return;
    const onlyLabel = new Set(sentences.join('. ').match(/\b[A-Z]+:/g)).size === 1 && label !== 'EC:';
    const condition = lead.replace(/^\/? ?[A-Z]+: ?/, '');
    const ifBlocking = /^(if|while) blocking,$/i.test(condition);
    const needs = needsOf(condition);
    effects.push({
      verb: found[1].toLowerCase() as 'negate' | 'prevent',
      targets,
      except,
      exceptBand,
      ifBlocking,
      needs,
      whileThere: /\bwhile\b/i.test(condition),
      sure: (label === null || (label === 'TOP:' ? !isMeek : onlyLabel))
        && (condition === '' || ifBlocking || !!needs || /^while in battle,$/i.test(condition)),
      label: `${except.length > 0 || targets.some((t) => !t.sure || t.number || t.notWeapon || t.match?.nameIncludes) ? 'some ' : ''}${labelOf(body, targets)}`,
    });
  });
  return effects;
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
  const match: DeckCardMatch = {};
  take(/ (used )?in (the )?(battle|field of battle)(?= )/i);
  take(/ during that battle(?= )/i);
  take(/ this turn(?= )/i);
  take(/ (all )?other(?= )/i);
  if (take(/ opponents?'?s?'?(?= )/i)) target.byOpponent = true;
  const number = take(/ with (?:a )?(strength|toughness) (?:(less) than )?(\w+)(?: or (less|greater))?(?= )/i);
  if (number) {
    const n = Number(number[3]);
    if (Number.isNaN(n)) target.sure = false;
    else target.number = {
      stat: number[1].toLowerCase() as 'strength' | 'toughness',
      ...(number[4]?.toLowerCase() === 'greater' ? { min: n } : { max: number[2] ? n - 1 : n }),
    };
  }
  if (take(/ non-weapon class(?= )/i)) target.notWeapon = true;
  if (take(/ multi-brigade(?= )/i)) target.multiBrigade = true;
  const testament = take(/ (OT|NT)(?= )/);
  if (testament) match.testament = testament[1] as 'OT' | 'NT';
  const brigade = BRIGADES.find((b) => take(new RegExp(` ${b}( brigade)?(?= )`, 'i')));
  if (brigade) match.brigades = [brigade];
  const book = BOOKS.find((b) => take(new RegExp(` (those with a )?${b}( reference)?(?= )`)));
  if (book) match.books = [book];

  for (const [word, cardClass] of Object.entries(CLASSES)) if (take(new RegExp(` ${word}(?= )`, 'i'))) match.cardClass = cardClass;
  for (const [word, trait] of Object.entries(TRAITS)) if (take(new RegExp(` ${word}(?= )`, 'i'))) match.traits = [trait];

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

function labelOf(body: string, targets: Target[]): string {
  const [only] = targets;
  if (targets.length === 1 && only.kind === 'card' && !only.color && !only.match && !only.multiBrigade && !only.number) {
    return /\bother\b/i.test(body) ? 'all other cards' : 'cards';
  }
  const names = { card: 'cards', character: 'characters', hero: 'Heroes', 'evil character': 'Evil Characters', enhancement: 'Enhancements' };
  return targets.map((t) => [
    t.byOpponent && 'opponent’s',
    t.match?.testament,
    t.match?.brigades?.[0],
    t.multiBrigade && 'multi-brigade',
    t.kind !== 'hero' && t.kind !== 'evil character' && t.color,
    t.match?.cardClass ? 'weapons' : t.match?.traits ? 'demons' : t.match?.human && t.kind === 'character' ? 'humans' : names[t.kind],
  ].filter(Boolean).join(' ')).join(' and ');
}

const both = (a: Answer, b: Answer): Answer => (a === 'no' || b === 'no' ? 'no' : a === 'maybe' || b === 'maybe' ? 'maybe' : 'yes');

function fits(card: TableCard, target: Target, source: TableCard): Answer {
  if (target.byOpponent && card.ownerId === source.ownerId) return 'no';
  // A dual card was played as one of its halves; the table cannot tell which.
  const dual = isCharacter(card.type) && isEnhancement(card.type) || /hero/i.test(card.type) && /evil character/i.test(card.type);
  let answer: Answer = target.sure ? 'yes' : 'maybe';
  if (target.kind !== 'card') {
    const is =
      target.kind === 'enhancement' ? isEnhancement(card.type)
      : target.kind === 'character' ? isCharacter(card.type)
      : target.kind === 'hero' ? /\bhero\b/i.test(card.type)
      : /\bevil character\b/i.test(card.type);
    if (!is) return 'no';
    if (dual && !(target.kind === 'character' && !isEnhancement(card.type))) answer = 'maybe';
  }
  if (target.color) {
    const color = colorOf(card);
    if (color === null) answer = 'maybe';
    else if (color !== target.color) return 'no';
  }
  if (target.number) {
    const { stat, max = Infinity, min = -Infinity } = target.number;
    const printed = card[stat].trim();
    // "X", "*" and "8 (6)" have no one number.
    if (!/^-?\d+$/.test(printed)) answer = 'maybe';
    else if (Number(printed) > max || Number(printed) < min) return 'no';
  }
  if (target.multiBrigade) {
    if (/\(/.test(card.brigade)) answer = 'maybe';
    else if (!/multi|\//i.test(card.brigade)) return 'no';
  }
  // Without class or identifier (a card nobody has shared) nothing can be ruled out.
  const fields = { ...card, cardName: card.name };
  if (target.notWeapon && matchesDeckCard(fields, [{ cardClass: 'Weapon' }])) return 'no';
  if (target.match && !matchesDeckCard(fields, [target.match])) return 'no';
  return answer;
}

/** Does `effect`, on `source`, stop `card`? */
export function massHits(card: TableCard, effect: MassEffect, source: TableCard): Answer {
  // Nothing on it to negate.
  if (card.specialAbility.trim() === '' || card.isMeek) return 'no';
  const answers = effect.targets.map((t) => fits(card, t, source));
  let answer: Answer = answers.includes('yes') ? 'yes' : answers.includes('maybe') ? 'maybe' : 'no';
  for (const except of effect.except) {
    const spared = fits(card, except, source);
    answer = both(answer, spared === 'yes' ? 'no' : spared === 'no' ? 'yes' : 'maybe');
  }
  if (effect.exceptBand && /\bband/i.test(card.specialAbility)) answer = both(answer, 'maybe');
  return effect.sure ? answer : both(answer, 'maybe');
}
