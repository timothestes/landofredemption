import { CARDS } from '@/lib/cards/lookup';
import { every, holds, inGroup, readConditions, readGroup, usedBy, type Group, type Table } from './conditions';
import { LEAVES } from './massNegate';
import { atWork, textInTerritory } from './standingNegate';
import { colorOf, isCharacter, isEnhancement, isLostSoul, sentencesOf, type Answer, type TableCard } from './tableCard';

/**
 * Cards that give others "cannot be negated", "cannot be prevented" or "cannot
 * be interrupted": "Enhancements used by this Hero cannot be interrupted", "Good
 * priests and Joshua Heroes cannot be prevented" (Ram's Horn), Golgotha.
 *
 * A card has the modifier when it is played or not at all, and keeps it until it
 * is played again (REG 11.1), so all of this goes by the table at that moment.
 * Entering battle and returning from it count as being played (ruled July 8,
 * 2025). Negating the card that gives it does nothing: "anything that grants a
 * modifier to another card is inherently CBN" (November 8, 2025).
 *
 * What it cannot read, such as "that Hero", is given to nobody: `unread` says which.
 */

export const MODIFIER = /\b(?:cannot|can't|can not|may not) be ((?:(?:negated|interrupted|prevented|redirected|discarded)(?:, (?:or |and )?| or | and |(?= )|$))+)(.*)$/i;
/** The subject of a sentence that is about its own card. */
export const PLAIN = /^((this )?(card|(special )?ability) )?$/i;
/** What saves a card from an effect that was there first, and from one that comes after it (REG 11.1). */
export const SHIELD = { fromEarlier: /negated|prevented/i, fromLater: /negated|interrupted/i };

type Test = (card: TableCard, giver: TableCard, table: Table) => Answer;
interface Grant {
  modifiers: string;
  to: Test;
  when: Test;
  /** "by an evil card": who it cannot be negated by. */
  by: string;
  exceptBy: string;
  /** "cannot be negated in battle": only while it is there. */
  inBattle: boolean;
  /** "The first … each battle". */
  first: boolean;
  /** "While in battle, …": ends when the card that gives it leaves. */
  whileThere: boolean;
}

const some = (answers: Answer[]): Answer => (answers.includes('yes') ? 'yes' : answers.includes('maybe') ? 'maybe' : 'no');
const not = (a: Answer): Answer => (a === 'yes' ? 'no' : a === 'no' ? 'yes' : 'maybe');
const is = (yes: boolean): Answer => (yes ? 'yes' : 'no');
const plainText = (text: string) => text.replace(/[‘’]/g, "'").replace(/[“”]/g, '"');
const NUMBERS: Record<string, number> = { ten: 10 };

const BOOK = '(?:I and II |[1-3] |I{1,3} )?(?:Genesis|Exodus|Leviticus|Numbers|Joshua|Judges|Ruth|Samuel|Kings|Chronicles|Daniel|Isaiah|Ezekiel|Matthew|Mark|Luke|Acts|Ephesians|Thessalonians|Revelation|John)(?: \\d+(?:-\\d+)?)?';
/** "Acts 19", "Genesis 6-10", "I and II Thessalonians" against a printed reference. */
function fromBook(book: string): Test {
  const [, number, name, from, to] = /^(?:(I and II|[1-3]|I{1,3}) )?([A-Za-z]+)(?: (\d+)(?:-(\d+))?)?$/.exec(book)!;
  const numbers = number === 'I and II' ? ['1', '2'] : number ? [number.replace(/^I+$/, (i) => String(i.length))] : null;
  return ({ reference }) => is(reference.split(/[;/(),]/).some((one) => {
    const at = /^\s*(?:([1-3]|I{1,3}) )?([A-Za-z]+) (\d+)/.exec(one);
    if (!at || at[2] !== name) return false;
    const n = at[1]?.replace(/^I+$/, (i) => String(i.length));
    // Of "John", not 1 John.
    if (numbers ? !n || !numbers.includes(n) : n !== undefined) return false;
    return !from || (Number(at[3]) >= Number(from) && Number(at[3]) <= Number(to ?? from));
  }));
}

const KINDS = 'band(?:ing)?|capture|convert|copy|discard|play|search|withdraw';
const KIND_WORDS: Record<string, RegExp> = { banding: /\bband/i, discard: /\bdiscards?\b(?! pile)/i, play: /(^|\b(may|must|to|can|and) )plays?\b/i, capture: /\bcaptures?\b/i };
const isKind = (kind: string, text: string) => (KIND_WORDS[kind.toLowerCase()] ?? new RegExp(`\\b${kind}`, 'i')).test(text);
/** Does the card have an ability of one of these kinds? */
const doesOneOf = (kinds: string[]): Test => (card) => is(kinds.some((k) => isKind(k, card.specialAbility)));
/** Are these kinds all it has? "Band abilities cannot be negated" leaves the rest of a card to be negated. */
const doesOnly = (kinds: string[]): Test => (card) => {
  const abilities = sentencesOf(card.specialAbility).filter((s) => !MODIFIER.test(s));
  return is(abilities.length > 0 && abilities.every((s) => kinds.some((k) => isKind(k, s))));
};
const kindsIn = (text: string) => text.split(/,? and |, | or /).map((k) => k.trim());

/** `readGroup`, but a name has to be a card's: "Tabernacle Priests" is nobody. */
let titles: Set<string> | null = null;
const titleOf = (name: string) => plainText(name).replace(/\s*[[(,/].*$/, '').toLowerCase();
function kindOf(text: string): Group | null {
  const group = readGroup(text);
  if (!group?.match?.[0].names) return group;
  titles ??= new Set(CARDS.map((c) => titleOf(c.name)));
  return titles.has(titleOf(text)) ? group : null;
}

/** Who uses the Enhancement: "this Hero", "Naaman", "giants", "your evil humans". */
function readUser(text: string, giver: TableCard): Test | null {
  if (/^(this (card|hero|character)|him|them)$/i.test(text) || isNameOf(text, giver)) {
    return (card, by, table) => usedBy(card, table, (user) => is(user.id === by.id));
  }
  // "Place on a Hero: … that Hero"
  if (/^that hero$/i.test(text)) return (card, by, table) => (by.equippedTo ? usedBy(card, table, (user) => is(user.id === by.equippedTo))
    // "If your lone Priest is blocked …, Enhancements used by that Hero"
    : is(/\byour lone\b/i.test(by.specialAbility) && card.ownerId === by.ownerId));
  const [, lone, rest] = /^(?:your )?(lone )?(.*)$/i.exec(text)!;
  const groups = split(rest).map(kindOf);
  if (groups.some((g) => !g)) return null;
  const mine = /^your /i.test(text);
  return (card, by, table) => (mine && card.ownerId !== by.ownerId ? 'no'
    : lone && table.battle.filter((c) => c.ownerId === card.ownerId && isCharacter(c.type)).length > 1 ? 'no'
    : usedBy(card, table, (user) => some(groups.map((g) => inGroup(user, g!)))));
}

const isNameOf = (text: string, card: TableCard) => {
  const name = plainText(card.name).replace(/^The /, '').replace(/\s*[[(,/].*$/, '');
  const said = text.replace(/^the /i, '');
  return said.length > 3 && (name.toLowerCase() === said.toLowerCase() || name.toLowerCase().startsWith(`${said.toLowerCase()} `));
};

const NOUNS = /^(.*?) (cards|characters|heroes|evil characters|enhancements|artifacts)$/i;
/** "good Priests and warrior class Heroes", "Barak and Jael": the parts, each with what it needs of the rest. */
function split(text: string): string[] {
  return text.replace(/\((?:and|or) ([^)]*)\)/, 'and $1').split(/,? and |,? or |, /).map((t) => t.trim()).filter(Boolean);
}

/** One kind of card that is given the modifier. */
function readTarget(text: string, giver: TableCard): Test | null {
  const tests: Test[] = [];
  let rest = text.trim().replace(/^(Good|Evil) (?=[A-Z])/, (w) => w.toLowerCase());
  const take = (pattern: RegExp, test: (found: RegExpExecArray) => Test | null): boolean => {
    const found = pattern.exec(rest);
    if (!found) return true;
    const one = test(found);
    if (!one) return false;
    tests.push(one);
    rest = rest.replace(found[0], ' ').replace(/\s+/g, ' ').trim();
    return true;
  };
  const yours: Test = (card, by) => is(card.ownerId === by.ownerId);
  if (/^(this (card|hero)|it)$/i.test(rest) || isNameOf(rest, giver)) return (card, by) => is(card.id === by.id);
  // The Rab-saris: who was banded in by whom, the table does not know.
  if (/^characters he bands to$/i.test(rest)) return (card, by) => (card.id !== by.id && card.ownerId === by.ownerId && isCharacter(card.type) ? 'maybe' : 'no');
  // "Contents": what lies on it.
  if (/^contents$/i.test(rest)) return (card, by) => is(card.equippedTo === by.id);
  if (/^(special abilities on )?that hero('s special ability)?$/i.test(rest)) return (card, by) => is(by.equippedTo !== undefined && card.id === by.equippedTo);
  // "Euodia", "None that Breathed": a card by its name.
  const named = CARDS.some((c) => titleOf(c.name) === rest.toLowerCase());
  if (named) return (card) => is(titleOf(card.name) === rest.toLowerCase());
  const ok = take(/^all /i, () => () => 'yes')
    && take(/^the (?=first)/i, () => () => 'yes')
    && take(/^first /i, () => () => 'yes')
    && take(/ (?:used by|played on|played with|that you place on) (.*)$/i, (f) => (/that you place on/i.test(f[0])
      ? (card, by) => is(card.ownerId === by.ownerId && card.equippedTo !== undefined) : readUser(f[1], giver)))
    && take(/ you play$/i, () => yours)
    // "While a player controls an idol, … they play"
    && take(/ they play(?: in battle)?$/i, () => /\ba player controls an idol\b/i.test(giver.specialAbility)
      ? (card, _, table) => some(table.others.filter((c) => c.ownerId === card.ownerId && c.zone === 'territory' && !c.faceDown).map((c) => inGroup(c, { match: [{ traits: ['idol'] }] })))
      : null)
    && take(/ played after it$/i, () => () => 'yes')
    && take(/^your /i, () => yours)
    && take(/ (?:with|that have) ((?:['"][^'"]+['"]|\w+)(?: or ['"][^'"]+['"])?) in (?:the )?title(?: or reference)?$/i, (f) => {
      const words = f[1].split(' or ').map((w) => w.replace(/['"]/g, '').toLowerCase());
      return (card) => is(words.some((w) => plainText(card.name).toLowerCase().includes(w) || (/or reference/i.test(f[0]) && card.reference.toLowerCase().includes(w))));
    })
    && take(/ with (\w+)'s name in the title$/i, (f) => (card) => is(new RegExp(`\\b${f[1]}\\b`, 'i').test(card.name)))
    && take(/ with ['"](\w+)['"] in the special ability$/i, (f) => (card) => is(new RegExp(`\\b${f[1]}`, 'i').test(card.specialAbility)))
    && take(/ (?:involving|that involve) music$/i, () => (card) => is(/\bmusic\b/i.test(card.identifier)))
    && take(new RegExp(` (?:with an? (?:reference from )?|from )(${BOOK})(?: and (${BOOK}))?(?: reference)?$`), (f) => {
      const books = [f[1], f[2]].filter(Boolean).map(fromBook);
      return (card, by, table) => some(books.map((b) => b(card, by, table)));
    })
    && take(new RegExp(`(?:^| )((?:${KINDS})(?:(?:, | and |, and )(?:${KINDS}))*) abilities(?: on (.*))?$`, 'i'), (f) => {
      const on = f[2] ? split(f[2]).map((t) => readTarget(t, giver)) : [];
      const kind = doesOnly(kindsIn(f[1]));
      return on.some((t) => !t) ? null : (card, by, table) => every([kind(card, by, table), on.length > 0 ? some(on.map((t) => t!(card, by, table))) : 'yes']);
    })
    && take(/^(?:special )?abilities on /i, () => () => 'yes')
    && take(new RegExp(`(?:^| )(${KINDS})(?= enhancements)`, 'i'), (f) => doesOneOf([f[1]]))
    && take(new RegExp(`(?:^| )(${BOOK})(?= (?:cards|characters|heroes|enhancements)$)`, 'i'), (f) => fromBook(f[1]))
    && take(/(?:^| )(Tabernacle|Heavenly Temple)(?= (?:artifacts|priests)$)/i, (f) => (card) => is(card.identifier.toLowerCase().includes(f[1].toLowerCase())))
    && take(/(?:^| )single-brigade(?= )/i, () => (card) => is(!/[/(]|multi/i.test(card.brigade)))
    && take(/ of matching alignment$/i, () => (card, by) => is(colorOf(card) === colorOf(by)))
    && take(/(?:^| )skull icon card$/i, () => (card) => is(isEnhancement(card.type) && colorOf(card) === 'evil'))
    && take(/(?:^| )plagues$/i, () => (card) => is(/\bplague\b/i.test(`${card.name} ${card.identifier}`)));
  if (!ok) return null;
  if (rest === '' || /^cards$/i.test(rest)) return (...of) => every(tests.map((t) => t(...of)));
  if (/^enhancement$/i.test(rest)) rest = 'enhancements';
  // "Evil" is all that is left of "evil capture abilities".
  const group = kindOf(/^(good|evil)$/i.test(rest) ? `${rest} cards` : rest);
  if (!group) return null;
  return (card, by, table) => every([inGroup(card, group), ...tests.map((t) => t(card, by, table))]);
}

/** "While …" and "if …" on the card that gives; null when it cannot be read. */
function readWhen(text: string): Test | null {
  const conditions = readConditions(text);
  if (conditions) return (_, by, table) => every(conditions.map((c) => holds(c, by, table)));
  const t = text.trim().replace(/^(?:if|while) /i, '');
  const opposing = (by: TableCard, table: Table) => table.battle.filter((c) => c.ownerId !== by.ownerId && isCharacter(c.type));
  const blockers = (table: Table) => table.battle.filter((c) => isCharacter(c.type) && colorOf(c) === 'evil');
  if (/^a Hero with ["']negated["'] in the special ability enters battle$/i.test(t)) {
    return (_, __, table) => is(table.battle.some((c) => isCharacter(c.type) && colorOf(c) === 'good' && /\bnegated\b/i.test(c.specialAbility)));
  }
  // Heroes attack and Evil Characters block.
  if (/^blocking$/i.test(t)) return (_, by) => is(colorOf(by) === 'evil');
  let found = /^blocking (.*) brigade$/i.exec(t);
  if (found) {
    const brigades = found[1].toLowerCase().split(' or ');
    return (_, by, table) => is(opposing(by, table).some((c) => brigades.some((b) => c.brigade.toLowerCase().includes(b))));
  }
  if ((found = /^(your )?(?:an? )?(.*) is blocking(?: an? (.*))?$/i.exec(t))) {
    const [mine, who, whom] = [found[1], kindOf(found[2]), found[3] ? kindOf(found[3]) : undefined];
    if (!who || whom === null) return null;
    return (_, by, table) => {
      const heroes = table.battle.filter((c) => isCharacter(c.type) && colorOf(c) === 'good');
      return every([
        some(blockers(table).filter((c) => !mine || c.ownerId === by.ownerId).map((c) => inGroup(c, who))),
        heroes.length === 0 ? 'no' : whom ? some(heroes.map((c) => inGroup(c, whom))) : 'yes',
      ]);
    };
  }
  if ((found = /^opposed by a character with toughness (\d+) or greater$/i.exec(t))) {
    const least = Number(found[1]);
    return (_, by, table) => some(opposing(by, table).map((c) => (Number.isNaN(parseInt(c.toughness)) ? 'maybe' : is(parseInt(c.toughness) >= least))));
  }
  if ((found = /^opponent has less than (\w+) cards in deck$/i.exec(t))) {
    const less = NUMBERS[found[1]] ?? Number(found[1]);
    return (_, by, table) => is(table.others.filter((c) => c.zone === 'deck' && c.ownerId !== by.ownerId).length < less);
  }
  if ((found = /^the total strength of good cards in battle is (\d+) or greater$/i.exec(t))) {
    const least = Number(found[1]);
    return (_, __, table) => {
      const good = table.battle.filter((c) => colorOf(c) === 'good').map((c) => parseInt(c.strength || '0'));
      const total = good.reduce((sum, n) => sum + (Number.isNaN(n) ? 0 : n), 0);
      return total >= least ? 'yes' : good.some(Number.isNaN) ? 'maybe' : 'no';
    };
  }
  if ((found = /^played against (.*)$/i.exec(t.replace(/^when /, '')))) {
    const group = kindOf(found[1]);
    return group && ((_, by, table) => some(opposing(by, table).map((c) => inGroup(c, group))));
  }
  if ((found = /^your lone (.*) is blocked by more than one Evil Character$/i.exec(t))) {
    const groups = split(found[1]).map((g) => kindOf(g));
    if (groups.some((g) => !g)) return null;
    return (_, by, table) => {
      const own = table.battle.filter((c) => c.ownerId === by.ownerId && isCharacter(c.type));
      return blockers(table).length > 1 && own.length === 1 ? some(groups.map((g) => inGroup(own[0], g!))) : 'no';
    };
  }
  return null;
}

/** What one sentence gives other cards; 'unread' when it gives something this cannot follow, null when it gives nothing. */
export function readGrant(sentence: string, giver: TableCard): Grant | 'unread' | null {
  if (/^During battle, (while|if) opponent has/i.test(sentence)) return null; // "Humble": see humble.ts
  const text = plainText(sentence).replace(/^\W*(?=cannot)/i, '').replace(/\b(Priest|musician|Peter), (?=\w+ or )/g, '$1 or ').replace(/^[\s/]*(?:\((?:Hero|Star)\)|[A-Z]+:|Curse:) */, '');
  const found = MODIFIER.exec(text);
  if (!found || /"cannot be|'cannot be/i.test(text)) return null;
  const [, before, subject] = /^((?:(?:if|while|unless) [^,]*, )*)(.*)$/i.exec(text.slice(0, found.index).replace(/^(?:Place [^:]*|Play with [^:]*): /, '').replace(/^During battle, /i, ''))!;
  if (PLAIN.test(`${subject.trim()} `.trimStart()) || /^(this|it|this effect|this card gains)$|\b(and|either) this card( gains)?$/i.test(subject.trim())) return null;
  const exceptBy = /^\(except by (.*)\)$/i.exec(found[2].trim())?.[1] ?? '';
  let tail = (exceptBy ? '' : found[2].trim()).replace(/^(?:or )?discarded(?: by an opponent)?/i, '').trim();
  const inBattle = /(^| )in battle$/i.test(tail) && !/ (a )?cards? in battle$/i.test(tail);
  tail = tail.replace(/ ?(in (that )?battle|this battle|each battle|during battle|this turn)$/i, '');
  const [, by = '', after = ''] = /^(?:by (.*?))?(?:(?:^| )((?:if|while|unless|when) .*))?$/i.exec(tail) ?? [undefined, undefined, 'unread'];
  const conditions = [...before.split(/, (?=if |while |unless |$)/i), ...after.split(/ (?=unless )/)].filter(Boolean).map(readWhen);
  const part = subject.trim().replace(/ (each battle|this turn)$/i, '');
  // "This card and gray Enhancements used by this card", "Capture and banding abilities on evil cards"
  const whole = readTarget(part, giver);
  const pieces = whole ? [whole] : pieceApart(part.replace(/ used by them$/i, '')).map((p) => readTarget(p, giver));
  const [users, theirs] = pieces;
  if (/ used by them$/i.test(part) && users && theirs) {
    pieces[1] = (card, by, table) => every([theirs(card, by, table), usedBy(card, table, (user) => users(user, by, table))]);
  }
  if (conditions.some((c) => !c) || pieces.some((p) => !p)) return 'unread';
  return {
    modifiers: found[1],
    to: (...of) => some(pieces.map((p) => p!(...of))),
    when: (...of) => every(conditions.map((c) => c!(...of))),
    by,
    exceptBy,
    inBattle,
    first: /\bfirst\b/i.test(part),
    whileThere: LEAVES.test(sentence),
  };
}

/** "Ruth and Luke Heroes": each part with the "your" and the noun that belong to both. */
function pieceApart(text: string): string[] {
  const used = / (?:used by|played on|played with) .*$/i.exec(text)?.[0] ?? '';
  const parts = split(text.slice(0, text.length - used.length).replace(/\bI and II (?=\w)/, 'I & II ').replace(/( from \w+) and (?=\w+$)/, '$1 & ')).map((p) => p.replace(' & ', ' and '));
  const noun = NOUNS.exec(parts[parts.length - 1])?.[2];
  const lead = /^(?:your|good|evil) /i.exec(parts[0])?.[0] ?? '';
  return parts.map((p, i) => {
    // "John and Enhancements from John played on him": the user goes with the Enhancements only.
    const tail = used && /enhancements|weapons|abilities$/i.test(p) || (/abilities/i.test(parts[0]) && /weapons/i.test(text)) ? used : '';
    return `${i > 0 && lead && !p.startsWith(lead) && !tail ? lead : ''}${p}${noun && !tail && BOOK_ONLY.test(p.replace(/^your /i, '')) ? ` ${noun}` : ''}${tail}`;
  });
}
const BOOK_ONLY = new RegExp(`^${BOOK}$`);

const read = new Map<string, (Grant | 'unread')[]>();
/** What `giver` gives, by its words where it lies. */
function grantsOf(giver: TableCard, inBattle: boolean): (Grant | 'unread')[] {
  const text = inBattle || isLostSoul(giver) ? giver.specialAbility : textInTerritory(giver);
  if (!text || !/\b(?:cannot|can't|can’t|can not|may not) be\b/i.test(text)) return [];
  const key = `${giver.name}|${text}`;
  let grants = read.get(key);
  if (!grants) read.set(key, (grants = sentencesOf(text).map((s) => readGrant(s, giver)).filter((g) => g !== null)));
  return grants;
}

/** Face up in battle (or already gone from it), and it did not come in on its meek side. */
const began = (c: TableCard) => !c.faceDown && (!c.isMeek || !!c.began);

/** Every card on this table that gives something, with what it gives. */
export function giversOn(table: Table): { giver: TableCard; grant: Grant }[] {
  return [
    ...table.battle.filter(began).flatMap((giver) => grantsOf(giver, true).map((grant) => ({ giver, grant }))),
    // Given for the rest of the battle, unless it says otherwise (REG 11.1, Modifiers).
    ...(table.left ?? []).filter(began).flatMap((giver) => grantsOf(giver, true).filter((g) => g === 'unread' || !g.whileThere).map((grant) => ({ giver, grant }))),
    ...table.others.filter(atWork).flatMap((giver) => grantsOf(giver, false).map((grant) => ({ giver, grant }))),
  ].filter((g): g is { giver: TableCard; grant: Grant } => g.grant !== 'unread');
}

/**
 * The card that keeps `source` from stopping `card`, by the table when `card`
 * was played. `earlier` are the cards played before it in this battle.
 */
export function grantedBy(
  card: TableCard, source: TableCard, shield: RegExp, table: Table,
  byWhom: (by: string, card: TableCard, source: TableCard) => Answer, inBattle: boolean, earlier: readonly TableCard[] = [],
): { card: TableCard; sure: boolean } | null {
  let unsure: TableCard | null = null;
  // Something is given that this cannot follow ("If you do, good Gospel Enhancements …").
  for (const giver of [...table.battle, ...(table.left ?? [])]) {
    const text = giver.specialAbility;
    if (giver.ownerId === card.ownerId && giver.id !== card.id && inBattle && began(giver) && grantsOf(giver, true).includes('unread')
      && (/enhancements?\b[^.]* (cannot|may not) be/i.test(text) ? isEnhancement(card.type) : isCharacter(card.type))) unsure = giver;
  }
  for (const { giver, grant } of giversOn(table)) {
    if (!shield.test(grant.modifiers) || (grant.inBattle && !inBattle)) continue;
    const answer = every([
      grant.to(card, giver, table),
      grant.when(card, giver, table),
      grant.exceptBy ? not(byWhom(grant.exceptBy, giver, source)) : 'yes',
      grant.by ? some(grant.by.split(/ or /).map((by) => byWhom(by.replace(/^good cards$/i, 'a good card').replace(/s$/, ''), giver, source))) : 'yes',
    ]);
    if (answer === 'no') continue;
    if (grant.first && (!inBattle || earlier.some((c) => grant.to(c, giver, table) !== 'no'))) continue;
    if (answer === 'yes') return { card: giver, sure: true };
    unsure ??= giver;
  }
  return unsure && { card: unsure, sure: false };
}
