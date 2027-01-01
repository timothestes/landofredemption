import { findCard } from '@/lib/cards/lookup';
import { holds, inGroup, readConditions, readGroup, type Group, type Table } from './conditions';
import { LEAVES } from './massNegate';
import { liveLog, loggedMoves, type BattlePrevents, type LoggedAction } from './preventNext';
import { atWork, noted, textInTerritory } from './standingNegate';
import { BRIGADES, colorOf, isCharacter, isEnhancement, isLostSoul, sentencesOf, type Answer, type TableCard } from './tableCard';
import { tossOffers } from './toss';

/**
 * "Restrict good Dominants", "restrict opponents from searching any Reserve":
 * which of these are working now, and what each player can't search or play.
 *
 * REG 11.1: a restrict targets players, never cards, so nothing on the table is
 * marked as hit by it. "Player may not" and "no player may" mean the same.
 *
 * Only what is certain counts. Left out, because the table cannot see them: a
 * choice ("you may draw 1 or restrict …"), a named card, how a battle ended
 * ("if block is successful"). Also left out: restricts on attacking, drawing
 * and anything else that is not searching a pile or playing a card.
 */

export const PILES = ['deck', 'discard', 'reserve'] as const;
export type Pile = (typeof PILES)[number];

type Stop =
  | { do: 'search'; piles: Pile[]; ownOnly: boolean }
  | { do: 'play'; kind: 'Dominants' | 'Enhancements'; color?: 'good' | 'evil'; brigadesInBattle?: boolean; exceptLone?: Lone };
/** "(except lone priests)": Enhancements can still be played on one of these while it is alone in battle. */
interface Lone { group: Group; label: string }

interface Moment { card: TableCard; table: Table; attackerId?: string; phase: string }
type When = (now: Moment) => Answer;
type Who = (playerId: string, now: Moment) => Answer;

export interface RestrictText {
  stop: Stop;
  who: Who;
  /** "If": looked at when the card was played. */
  ifs: When[];
  /** "While" and "unless": looked at all the time. */
  whiles: When[];
  /** "While in battle, …" stops when its card leaves; anything else lasts out the battle. */
  whileThere: boolean;
  /** "If rescued": works for the rescuer, after the Lost Soul has gone. */
  ifRescued: boolean;
  /** "This turn" (Glory of the Lord): from when it is played until the turn ends, wherever its card is by then. */
  thisTurn: boolean;
}

const is = (yes: boolean): Answer => (yes ? 'yes' : 'no');
const fighters = (table: Table, ownerId?: string) => table.battle.filter((c) => isCharacter(c.type) && (!ownerId || c.ownerId === ownerId));
const nameStart = (name: string) => name.replace(/\s*[[(/,].*$/, '').toLowerCase();

/** One "if", "while" or "unless"; null when it cannot be read. */
function readWhen(text: string): { lasting: boolean; test: When } | null {
  const [, word, rest] = /^(if|while|unless) (.*)$/i.exec(text.trim()) ?? [];
  if (!word) return null;
  const lasting = !/^if$/i.test(word);
  const blocks: When = ({ card, attackerId }) => is(attackerId !== undefined && card.zone === 'battle' && card.ownerId !== attackerId);
  const own = (test: When) => ({ lasting, test });
  if (/^in battle$/i.test(rest)) return own(({ card }) => is(card.zone === 'battle'));
  if (/^(attacking|rescuing)$/i.test(rest)) return own(({ card, attackerId }) => is(card.zone === 'battle' && card.ownerId === attackerId));
  if (/^blocking$/i.test(rest)) return own(blocks);
  if (/^you are rescuing or blocking$/i.test(rest)) return own(({ card, table }) => is(fighters(table, card.ownerId).length > 0));
  if (/^a character is opposed in battle$/i.test(rest)) {
    return own(({ table }) => is(new Set(fighters(table).map((c) => c.ownerId)).size > 1 !== /unless/i.test(word)));
  }
  // "While High Priest Ananias is blocking", on that card itself.
  const named = /^(.*) is blocking$/i.exec(rest)?.[1];
  if (named && !/^your /i.test(named)) return own((now) => (nameStart(now.card.name) === named.toLowerCase() ? blocks(now) : 'maybe'));
  const theirs = named && readConditions(`while ${named} is in battle`);
  if (theirs) {
    return own((now) => (now.attackerId === undefined || now.card.ownerId === now.attackerId ? 'no' : worst(theirs.map((c) => holds(c, now.card, now.table)))));
  }
  const conditions = readConditions(text.trim());
  return conditions && own(({ card, table }) => worst(conditions.map((c) => holds(c, card, table))));
}
const worst = (answers: Answer[]): Answer => (answers.includes('no') ? 'no' : answers.includes('maybe') ? 'maybe' : 'yes');

/** "opponents", "all players with more than 4 cards in hand"; null for one player the table cannot tell. */
function readWho(text: string): Who | null {
  const t = text.trim();
  if (/^(all |each )?players?$/i.test(t)) return () => 'yes';
  if (/^(each |all )?(your )?opponents?$/i.test(t)) return (id, { card }) => is(id !== card.ownerId);
  if (/^(the )?rescuer$/i.test(t)) return () => 'yes';
  const cards = /^all players with more than (\d+) cards in hand$/i.exec(t)?.[1];
  if (cards) {
    return (id, { table }) => {
      const hand = table.hands?.get(id);
      return !hand ? 'maybe' : hand.low > Number(cards) ? 'yes' : hand.high > Number(cards) ? 'maybe' : 'no';
    };
  }
  const lacks = /^all players who do not control (.*)$/i.exec(t)?.[1];
  const has = lacks && readConditions(`if you control ${lacks}`);
  // Asked as if the card were that player's own.
  if (has) return (id, { card, table }) => is(worst(has.map((c) => holds(c, { ...card, ownerId: id }, table))) === 'no');
  return null;
}

function readStop(text: string): Stop | null {
  const t = text.trim().replace(/draw pile/gi, 'deck').replace(/ from hand$/i, '');
  const search = /^search(?:ing)? (.*)$/i.exec(t)?.[1];
  if (search) {
    const piles = PILES.filter((pile) => new RegExp(`\\b${pile}`, 'i').test(search));
    const known = search.replace(/\b(any|all|their|decks?|discard piles?|reserves?|and|or)\b|,/gi, '').trim() === '';
    return known && piles.length > 0 ? { do: 'search', piles, ownOnly: /^their\b/i.test(search) } : null;
  }
  // "Enhancements on characters" is every Enhancement.
  const [, lone] = /^playing enhancements on characters \(except lone ([a-z]+?)s\)$/i.exec(t) ?? [];
  const group = lone ? readGroup(lone) : null;
  if (group) return { do: 'play', kind: 'Enhancements', exceptLone: { group, label: lone } };
  const play = /^(?:play(?:ing)? )?(?:(good|evil) )?(dominants|enhancements)( with a brigade not already in battle)?$/i.exec(t);
  if (!play) return null;
  return {
    do: 'play',
    kind: /^d/i.test(play[2]) ? 'Dominants' : 'Enhancements',
    ...(play[1] && { color: play[1].toLowerCase() as 'good' | 'evil' }),
    ...(play[3] && { brigadesInBattle: true }),
  };
}

const read = new Map<string, RestrictText[]>();
/** The restricts in a card's text that can be followed. */
export function restrictsIn(ability: string): RestrictText[] {
  if (!read.has(ability)) read.set(ability, sentencesOf(ability.replace(/’/g, "'")).flatMap(readSentence));
  return read.get(ability)!;
}

function readSentence(sentence: string): RestrictText[] {
  const text = sentence.replace(/^[\s/]+/, '')
    // Older wordings.
    .replace(/^no (opponent|player)s? may (search|play) /i, (_, who, verb) => `Restrict ${who}s from ${verb}ing `)
    .replace(/^(opponent|player)s? may not (search|play) /i, (_, who, verb) => `Restrict ${who}s from ${verb}ing `);
  const found = /^(.*?)\brestrict (.*)$/i.exec(text);
  if (!found) return [];
  // "… you may place in territory for 3 turns: Restrict good Dominants": while it lies there.
  const lead = found[1].trim();
  let rest = found[2].replace(/ and negate Lost Souls$/i, '');
  const conditions = lead === '' ? [] : lead.replace(/,$/, '').replace(/^while blocking alone and /i, 'while blocking, while alone, while ').split(/, (?=if |while |unless )/i);
  let duringPhase = false;
  const thisTurn = lead === '' && / this turn$/i.test(rest);
  if (thisTurn) rest = rest.replace(/ this turn$/i, '');
  rest = rest.replace(/ until the end of their next turn$/i, () => (/^if rescued,$/i.test(lead) ? '' : ' (unread)'))
    .replace(/ during (?:the )?battle phase$/i, () => { duringPhase = true; return ''; })
    .replace(/ during battle$/i, () => { conditions.push('while during battle'); return ''; })
    .replace(/,? (unless .*)$/i, (_, unless) => { conditions.push(unless); return ''; });
  const ifRescued = /^if rescued,$/i.test(lead);
  const from = /^(.*?) from (.*)$/i.exec(rest);
  const who = readWho(from ? from[1] : 'players');
  const stop = readStop(from ? from[2] : rest);
  const whens = ifRescued ? [] : conditions.map((c) => (c === 'while during battle'
    ? { lasting: true, test: (({ attackerId }) => is(attackerId !== undefined)) as When } : readWhen(c)));
  if (!who || !stop || whens.some((w) => !w)) return [];
  return [{
    stop,
    who,
    ifs: whens.filter((w) => !w!.lasting).map((w) => w!.test),
    whiles: [...whens.filter((w) => w!.lasting).map((w) => w!.test), ...(duringPhase ? [(({ phase }) => is(phase === 'battle')) as When] : [])],
    whileThere: LEAVES.test(lead) || /\bwhile .* is blocking\b/i.test(lead),
    ifRescued,
    thisTurn,
  }];
}

/** What works on `card` where it lies outside the battle. */
function textOutside(card: TableCard): string {
  // The side of a Curse that is not its Enhancement: "CURSE: While you are …" (The Fall of Man).
  const curse = /\bcurse\b/i.test(card.type) && /\bCURSE:\s*(.*?)(?=\s*\b[A-Z]{2,}:|$)/.exec(card.specialAbility)?.[1];
  if (curse) return curse;
  // "Place in territory for 3 turns: …" (Enforcing Ideology).
  const placed = isEnhancement(card.type) && /\bplace in territory for \d+ turns?: (.*)$/i.exec(card.specialAbility)?.[1];
  if (placed) return placed;
  return isLostSoul(card) ? card.specialAbility : textInTerritory(card) ?? '';
}

export interface Restricting {
  card: TableCard;
  stop: Stop;
  /** The players it restricts now, by id. */
  players: string[];
  /** It lasts until the turn ends, and its card is mostly in the discard pile by then. */
  thisTurn?: boolean;
}

export interface RestrictScene {
  now: BattlePrevents;
  cards: readonly TableCard[];
  actions: readonly LoggedAction[];
  players: readonly string[];
  /** Undefined when there is no battle. */
  attackerId?: string;
  phase: string;
}

/** Every restrict that is certainly working. */
export function activeRestricts({ now, cards, actions, players, attackerId, phase }: RestrictScene): Restricting[] {
  const active: Restricting[] = [];
  // An Enhancement that has to be tossed is not used, so it restricts nobody while its toss is still to be made.
  const unused = new Set(tossOffers(actions, attackerId, now).filter((o) => o.sure).map((o) => o.card.id));
  const works = (card: TableCard) => !noted(card) && !unused.has(card.id) && now.stands(card) && now.hits.get(card.id)?.result !== 'maybe';
  const add = (card: TableCard, text: RestrictText, atPlay: Table) => {
    const moment = { card, table: now.table, attackerId, phase };
    if (!text.ifs.every((test) => test({ ...moment, table: atPlay }) === 'yes') || !text.whiles.every((test) => test(moment) === 'yes')) return;
    const who = players.filter((id) => text.who(id, moment) === 'yes');
    if (who.length > 0) active.push({ card, stop: text.stop, players: who });
  };

  const there = new Set(now.table.battle.map((c) => c.id));
  // A card played twice counts once, as it was played last.
  for (const { card, table } of new Map(now.plays.map((p) => [p.card.id, p])).values()) {
    if ((card.isMeek && !card.began) || !works(card)) continue;
    for (const text of restrictsIn(card.specialAbility)) {
      // REG 11.1, Duration: what it does in battle lasts out the battle, also when its card has left.
      if (!text.ifRescued && !text.thisTurn && (there.has(card.id) || !text.whileThere)) add({ ...card, zone: 'battle' }, text, table);
    }
  }
  for (const card of now.table.others) {
    if (atWork(card) && works(card)) for (const text of restrictsIn(textOutside(card))) if (!text.ifRescued && !text.thisTurn) add(card, text, now.table);
    if (card.zone !== 'land-of-redemption' || !isLostSoul(card)) continue;
    for (const text of restrictsIn(card.specialAbility)) {
      if (text.ifRescued && isInForce(card, actions)) active.push({ card, stop: text.stop, players: players.filter((id) => id === card.ownerId) });
    }
  }
  for (const card of playedThisTurn(cards, actions)) {
    for (const text of restrictsIn(card.specialAbility)) {
      if (text.thisTurn) active.push({ card, stop: text.stop, players: players.filter((id) => text.who(id, { card, table: now.table, attackerId, phase }) === 'yes'), thisTurn: true });
    }
  }
  return active.filter((r) => cards.some((c) => c.id === r.card.id) && r.players.length > 0);
}

/**
 * The Dominants with a "this turn" played since the turn began. One is put down in a
 * Territory or the battle and then discarded; straight from hand to the discard pile is no play.
 */
function playedThisTurn(cards: readonly TableCard[], actions: readonly LoggedAction[]): TableCard[] {
  const timed = cards.filter((c) => /^dominant$/i.test(c.type.trim()) && !c.faceDown && restrictsIn(c.specialAbility).some((t) => t.thisTurn));
  if (timed.length === 0) return [];
  const live = liveLog(actions);
  const moves = live.slice(live.findLastIndex((a) => ['GAME_STARTED', 'END_TURN'].includes(a.actionType)) + 1).flatMap(loggedMoves);
  const inPlay = (zone: string | undefined) => zone === 'territory' || zone === 'battle';
  return timed.filter((card) => {
    const mine = moves.filter((m) => m.id === card.id);
    const at = mine.findLastIndex((m) => inPlay(m.to) && !inPlay(m.from));
    // Taken straight back: a change of mind.
    return at !== -1 && !['hand', 'deck', 'reserve'].includes(mine.slice(at + 1).find((m) => !inPlay(m.to))?.to ?? '');
  });
}

/** Is `card` one that Enhancements can still be played on: alone on its side of the battle, and of the right kind? */
export function isSpared(stop: Stop, card: TableCard, table: Table): Answer {
  if (stop.do !== 'play' || !stop.exceptLone || !isCharacter(card.type)) return 'no';
  const side = fighters(table, card.ownerId);
  return side.length === 1 && side[0].id === card.id ? inGroup(card, stop.exceptLone.group) : 'no';
}

/** Has the player who rescued `soul` not yet ended their next turn? */
function isInForce(soul: TableCard, actions: readonly LoggedAction[]): boolean {
  const rescued = actions.findLastIndex((a) => /SOUL|MOVE_CARD/.test(a.actionType) && a.payload.includes(`"${soul.id}"`));
  if (rescued === -1) return false;
  const ends = actions.slice(rescued + 1).filter((a) => a.actionType === 'END_TURN').map((a) => String(a.playerId) === soul.ownerId);
  // Rescued in their own turn, which ends first; or in the other player's.
  return ends.filter(Boolean).length < (ends[0] === false ? 1 : 2);
}

/** Does `stop` keep its player from playing `card`? Only what is certain. */
export function stopsPlaying(stop: Stop, card: TableCard, table: Table): boolean {
  if (stop.do !== 'play') return false;
  // A Covenant can also be activated, and a Dominant that is also a character added to battle.
  const kinds = card.type.split('/').map((t) => t.trim());
  if (!kinds.every((k) => (stop.kind === 'Dominants' ? /^dominant$/i.test(k) : /^(ge|ee)$/i.test(k)))) return false;
  if (stop.color && colorOf(card) !== stop.color) return false;
  if (stop.exceptLone && fighters(table, card.ownerId).some((c) => isSpared(stop, c, table) !== 'no')) return false;
  if (!stop.brigadesInBattle) return true;
  const brigadesOf = (c: TableCard) => BRIGADES.filter((b) => new RegExp(`(?<!pale )\\b${b}\\b`, 'i').test(c.brigade));
  const all = [card, ...table.battle];
  // A multi-brigade card has them all, and two of these names are used by both sides.
  if (all.some((c) => /multi/i.test(c.brigade)) || brigadesOf(card).length === 0) return false;
  const inBattle = new Set(table.battle.flatMap(brigadesOf));
  return !brigadesOf(card).some((b) => inBattle.has(b));
}

/** A weapon is played only when it comes into battle: one can always be equipped in a Territory (Discord, January 16, 2025). */
export const isWeapon = (card: TableCard) => /\bweapon\b/i.test(card.cardClass ?? findCard(card.name)?.class ?? '');

/** "searching Reserves", "playing good Dominants": what the player is kept from, in words. */
export function wordsFor(stop: Stop, pile?: Pile): string {
  if (stop.do === 'search') return `searching ${{ deck: 'decks', discard: 'discard piles', reserve: 'Reserves' }[pile ?? stop.piles[0]]}`;
  return `playing ${stop.color ? `${stop.color} ` : ''}${stop.kind}${stop.brigadesInBattle ? ' of a brigade that is not in battle' : ''}${stop.exceptLone ? `, except on a lone ${stop.exceptLone.label}` : ''}`;
}
