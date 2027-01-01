import { matchesDeckCard } from '@/lib/cards/cardAbilities';
import { every, holds, inGroup, readConditions, readGroup, usedBy, type Condition, type Group, type Table } from './conditions';
import { liveLog, loggedMoves, resistsPrevent, startOf, type BattlePrevents, type LoggedAction } from './preventNext';
import { massHits } from './massNegate';
import { atWork, OUTSIDE, targeted } from './standingNegate';
import { BRIGADES, colorOf, isCharacter, isEnhancement, sentencesOf, type Answer, type TableCard } from './tableCard';
import { readTossNote } from './tossNote';
import { valueOfX } from './xValue';

/**
 * Tossing (REG 11.1, Toss). An Enhancement is not used but discarded, and one
 * character opposing it is decreased by its printed strength, on both numbers:
 * a character of the opponent of whoever played it, whichever card tosses it, so
 * Jeremiah's toss of an evil Enhancement hits a Hero. The tossed card is still
 * played, in another way, so its player picks the character. "Next" and "all" go
 * on through the battle; "you may toss an Enhancement" is one Enhancement you
 * play for it.
 *
 * This reads every toss text in the catalog, and says which Enhancements in the
 * battle can be tossed now. The table only offers it: the player of the
 * Enhancement picks the character, or waves the offer away.
 */
export interface Toss {
  /** 'next' is the first that fits; 'one' is one of your own, when you like. */
  which: 'next' | 'all' | 'one';
  color?: 'good' | 'evil';
  /** Who plays it: only you, or only your opponent. */
  by?: 'you' | 'opponent';
  /** "N.T. Enhancements", "a Curse". */
  group?: Group;
  /** Words its special ability has; `orBlank`: or it has no special ability. */
  says?: { word: 'negated' | 'interrupt' | 'cannot be negated'; orBlank: boolean };
  multiBrigade?: boolean;
  /** "with strength X or less": the X of the card that tosses. */
  atMostX?: 'strength' | 'toughness';
  /** 'user': another brigade than the character using it. 'battle': one that is not in the battle yet. */
  otherBrigade?: 'user' | 'battle';
  /** What must hold as the Enhancement is played, about the card that tosses. */
  conditions: Condition[];
  ifBlocking?: boolean;
  /** "While your N.T. human is alone": your only character in battle, and one of these. 'holder' is the character the card is placed on. */
  aloneIs?: Group | 'holder';
  /** What is done first: reserving the top card of your deck, or topdecking the card itself. */
  price?: 'reserve' | 'topdeck';
  /** False for a "may", a choice, or a condition the table cannot read. */
  sure: boolean;
}

const TOSS = /\btoss (the next|all|an?) (.+)$/i;

export function tossOf(ability: string): Toss | null {
  for (const sentence of sentencesOf(ability.replace(/[“”]/g, '"').replace(/’/g, "'"))) {
    const found = TOSS.exec(sentence);
    if (!found) continue;
    const [, count, what] = found;
    const kind = /^(?:(good|evil|multi-brigade(?: evil| good)?|NT|OT) )?(enhancements?|curse)\b(.*)$/i.exec(what);
    if (!kind) continue;
    const said = (kind[1] ?? '').toLowerCase();
    const rest = kind[3];
    const color = /\bgood\b/.test(said) ? 'good' : /\bevil\b/.test(said) ? 'evil' : undefined;
    const which = /next/i.test(count) ? 'next' : /all/i.test(count) ? 'all' : 'one';
    const word = /\bwith '?"?(cannot be negated|negated|interrupt)'?"? in the special ability|that have '?"?(cannot be negated)/i.exec(rest);

    let lead = sentence.slice(0, found.index).replace(/^\W*(?:[A-Z]{2,}|\(\w+\)): ?/, '').trim();
    const price = /\breserve the top card of deck to$/i.test(lead) ? 'reserve' : /\btopdeck this Hero to$/i.test(lead) ? 'topdeck' : undefined;
    const may = /\bmay\b|\bor$/i.test(lead);
    lead = lead.replace(/,? ?\byou may\b.*$/i, '').replace(/\bmay band\b.*$/i, '').trim();
    const ifBlocking = /^if blocking\b/i.test(lead) || /^while blocking\b/i.test(lead);
    if (ifBlocking) lead = lead.replace(/^(?:if blocking,?|while blocking)/i, lead.toLowerCase().startsWith('while') ? 'While' : '').trim();
    const alone = /^(?:Place on .*?: ?)?while (?:(Hero)|an? (.+?)) is alone,?$/i.exec(lead) ?? null;
    const during = /\bwhile your (.+?) is alone\b/i.exec(rest);
    const aloneGroup = during ? readGroup(during[1]) : alone?.[2] ? readGroup(alone[2]) : null;
    if (alone || /^during battle,?$/i.test(lead)) lead = '';
    // "(or a patriarch)": read as "or a patriarch".
    const conditions = lead ? readConditions(lead) : [];

    return {
      which,
      ...(color && { color }),
      ...(which === 'one' || /\bthat you play|\byou play\b/i.test(rest) ? { by: 'you' as const } : /\bby opponent\b/i.test(rest) ? { by: 'opponent' as const } : {}),
      ...(/^(nt|ot)$/.test(said) && { group: readGroup(`${kind[1]} Enhancement`)! }),
      ...(/^curse/i.test(kind[2]) && { group: readGroup('Curse')! }),
      ...(word && { says: { word: (word[1] ?? word[2]).toLowerCase() as 'negated', orBlank: /have no special ability/i.test(rest) } }),
      ...(/^multi/.test(said) && { multiBrigade: true }),
      ...(/\b(strength|toughness) X or less/i.test(rest) && { atMostX: /strength X/i.test(rest) ? 'strength' as const : 'toughness' as const }),
      ...(/different brigade than the character using it/i.test(rest) && { otherBrigade: 'user' as const }),
      ...(/brigade not already in battle/i.test(rest) && { otherBrigade: 'battle' as const }),
      conditions: conditions ?? [],
      ...(ifBlocking && { ifBlocking }),
      ...(alone?.[1] ? { aloneIs: 'holder' as const } : aloneGroup && { aloneIs: aloneGroup }),
      ...(price && { price }),
      sure: conditions !== null && (!may || price !== undefined) && which !== 'one',
    };
  }
  return null;
}

/** "Negate toss abilities", with what must hold for it; null for any other card. */
export function negatesTosses(ability: string): Condition[] | null {
  for (const sentence of sentencesOf(ability)) {
    const found = /^(.*?)\bnegate (?:[\w, ]*\b)?toss abilities$/i.exec(sentence);
    if (found) return found[1].trim() ? readConditions(found[1].trim()) : [];
  }
  return null;
}

// ─── In a battle ────────────────────────────────────────────────────

/** The numbers printed for the half in use: "4(2)" on an Enhancement that is good or evil is 4 as good, 2 as evil. */
function printed(stat: string, card: TableCard): string {
  const evil = colorOf(card) === 'evil';
  const [first, second] = stat.split('/');
  if (second !== undefined) return (evil ? second : first).trim();
  const both = /^(-?\w+) ?\((-?\w+)\)$/.exec(stat.trim());
  return both ? both[evil && card.dual ? 2 : 1] : stat.trim();
}

/**
 * What tossing `card` takes off a character. An X is what it was as the card was
 * played, on `table`, since the decrease is instant (REG 11.1, Toss). Null when
 * that is not known.
 */
export function tossStrength(card: TableCard, table?: Table): number | null {
  const strength = printed(card.strength, card);
  if (strength === 'X' && table) return valueOfX(card, table);
  return strength === '' ? 0 : /^-?\d+$/.test(strength) ? Number(strength) : null;
}

const brigadesOf = (card: TableCard) => {
  const said = card.brigade.toLowerCase();
  if (/\bmulti\b/.test(said)) return ['multi'];
  const found = BRIGADES.filter((b) => (b === 'green' ? /(?<!pale )\bgreen\b/ : new RegExp(`\\b${b}\\b`)).test(said));
  return found;
};

const yes = (is: boolean): Answer => (is ? 'yes' : 'no');

/** Does `toss`, on `source`, take this Enhancement, going by the table as it was played? */
export function tossTakes(card: TableCard, toss: Toss, source: TableCard, table: Table, attackerId?: string, atSource = table): Answer {
  if (!isEnhancement(card.type) || card.id === source.id) return 'no';
  const answers: Answer[] = [];
  if (toss.by) answers.push(yes((card.ownerId === source.ownerId) === (toss.by === 'you')));
  if (toss.color) answers.push(colorOf(card) === null ? 'maybe' : yes(colorOf(card) === toss.color));
  if (toss.group) answers.push(inGroup(card, toss.group));
  if (toss.says) {
    const text = card.specialAbility.trim();
    answers.push(yes(new RegExp(`\\b${toss.says.word}`, 'i').test(text) || (toss.says.orBlank && text === '')));
  }
  if (toss.multiBrigade) answers.push(yes(brigadesOf(card).length > 1 || brigadesOf(card)[0] === 'multi'));
  if (toss.atMostX) {
    const x = valueOfX(source, table);
    const stat = printed(card[toss.atMostX], card);
    answers.push(x === null || /X|\*/i.test(stat) ? 'maybe' : yes((parseInt(stat, 10) || 0) <= x));
  }
  if (toss.otherBrigade) {
    const own = brigadesOf(card);
    const shares = (other: TableCard) => brigadesOf(other).some((b) => b === 'multi' || own.includes('multi') || own.includes(b));
    answers.push(toss.otherBrigade === 'user'
      ? usedBy(card, table, (user) => yes(!shares(user)))
      : yes(!table.battle.some((c) => c.id !== card.id && shares(c))));
  }
  if (toss.ifBlocking) answers.push(yes(source.ownerId !== attackerId));
  // An "if" counts when the card that tosses is played, a "while" all along.
  answers.push(...toss.conditions.map((c) => holds(c, source, c.lasting ? table : atSource)));
  if (toss.aloneIs) {
    const mine = table.battle.filter((c) => c.ownerId === source.ownerId && isCharacter(c.type));
    answers.push(mine.length !== 1 ? 'no' : toss.aloneIs === 'holder' ? yes(source.equippedTo === mine[0].id) : inGroup(mine[0], toss.aloneIs));
  }
  return every(answers);
}

export interface TossOffer {
  /** The Enhancement to toss. */
  card: TableCard;
  /** The card that tosses it. */
  source: TableCard;
  /** The player of the Enhancement picks one of these. */
  targets: TableCard[];
  /** It has to be tossed; otherwise its player may, or the table is not certain. */
  sure: boolean;
}

type Tosser = { source: TableCard; toss: Toss; since: bigint };
type Stopped = { at: bigint; sure: boolean };

/** "If blocked from hand, toss …" */
const onBlock = (toss: Toss) => toss.conditions.some((c) => c.kind === 'blockedFromHand');

/** What tosses in this battle, the first active first, also what is negated. `stopped`: since when it is, and is that certain; null while it works. */
function tossersIn(live: readonly LoggedAction[], now: BattlePrevents): (Tosser & { stopped: Stopped | null })[] {
  const { table, arrivals } = now;
  const log = live.slice(startOf(live) + 1);
  const first = [...arrivals.values()].reduce((min: bigint | null, a) => (min === null || a.actionId < min ? a.actionId : min), null);
  // "During battle, you may reserve the top card of deck to …"
  const reserved = (source: TableCard) => log.find((a) => first !== null && a.id > first && a.actionType === 'RESERVE_TOP_OF_DECK' && String(a.playerId) === source.ownerId
    && a.payload.includes(JSON.stringify(source.name).slice(1, -1)))?.id;
  const arrivedAt = (c: TableCard) => arrivals.get(c.id)?.actionId;
  /** When a card outside the battle was last put there, or turned face up. */
  const laid = (id: string) => live.findLast((a) => (a.actionType === 'FLIP'
    ? String(JSON.parse(a.payload).cardInstanceId) === id
    : loggedMoves(a).some((m) => m.id === id && OUTSIDE.includes(m.to) && !OUTSIDE.includes(m.from ?? ''))))?.id ?? 0n;

  const inPlay = [...table.battle, ...table.others.filter(atWork)];
  const stoppers = inPlay.filter((c) => now.stands(c) && negatesTosses(c.specialAbility)?.every((one) => holds(one, c, table) === 'yes'));
  // "Cannot be interrupted" helps only against one that comes later.
  const stops = (stopper: TableCard, source: TableCard) => ((arrivedAt(stopper) ?? 0n) <= (arrivedAt(source) ?? 0n)
    ? resistsPrevent(source, stopper, undefined, table) !== 'yes' : now.stands(source, stopper));
  // "Negate good cards", in battle, is every one in play (REG 11.1, Negate). The table shows that only on cards in battle.
  const reaches = ({ card, effect }: BattlePrevents['mass'][number], source: TableCard) => effect.place !== 'battle' && source.zone !== 'battle'
    && massHits(targeted(source, card), effect, card, table) === 'yes' && resistsPrevent(source, card, undefined, table) !== 'yes';
  const noted = (id: string) => live.findLast((a) => ['SET_NOTE', 'NEGATE'].includes(a.actionType) && String(JSON.parse(a.payload).cardInstanceId) === id)?.id;
  const stoppedSince = (source: TableCard): Stopped | null => {
    if (!now.stands(source)) {
      const hit = now.hits.get(source.id);
      return { at: hit?.result === 'stopped' && /^\d+$/.test(hit.actionId) ? BigInt(hit.actionId) : noted(source.id) ?? 0n, sure: hit?.result !== 'maybe' };
    }
    const stopper = stoppers.find((s) => s.id !== source.id && stops(s, source));
    const reaching = now.mass.filter((m) => m.card.id !== source.id && reaches(m, source));
    const by = stopper ?? (reaching.find((m) => m.effect.sure) ?? reaching[0])?.card;
    return by ? { at: arrivedAt(by) ?? laid(by.id), sure: !!stopper || reaching.some((m) => m.effect.sure) } : null;
  };

  const played = now.plays.map((p) => p.card).filter((c) => !table.battle.some((b) => b.id === c.id));
  return [...new Map([...played, ...table.battle, ...table.others].map((c) => [c.id, c])).values()].flatMap((source) => {
    const arrived = arrivedAt(source);
    // In the battle, or at work beside it: a character in a Territory does not toss.
    if (arrived === undefined && !(atWork(source) && !isCharacter(source.type) && !isEnhancement(source.type)
      || (atWork(source) && /\b(covenant|curse)\b/i.test(source.type)))) return [];
    const toss = source.isMeek ? null : tossOf(source.specialAbility);
    if (!toss) return [];
    const since = toss.price === 'reserve' ? reserved(source)
      : toss.price === 'topdeck' && !table.others.some((c) => c.id === source.id && c.zone === 'deck') ? undefined
      : (onBlock(toss) ? source.blockedFromHand : undefined) ?? arrived ?? laid(source.id);
    return since === undefined ? [] : [{ source, toss, since, stopped: stoppedSince(source) }];
  // Of two that would toss the same card, the one that was active first does (REG 11.1).
  // What the block sets off waits for the blocker's own ability (REG 11.1, Triggered Effect).
  }).sort((a, b) => Number(a.since - b.since) || Number(onBlock(a.toss)) - Number(onBlock(b.toss)));
}

/** The table's cards, and those that were played and have left it. */
const cardsOf = ({ table, plays }: BattlePrevents) => new Map([...plays.map((p) => p.card), ...table.others, ...table.battle].map((c) => [c.id, c]));

/** Did `tosser` take the Enhancement with this id as it came into the battle? */
function takesPlayed({ source, toss, since }: Tosser, card: TableCard, now: BattlePrevents, attackerId: string): Answer {
  const arrival = now.arrivals.get(card.id);
  if (!arrival || arrival.actionId <= since) return 'no';
  // An Enhancement that was already in play comes along untouched, but not a weapon (REG 11.1, Toss).
  if (!now.plays.some((p) => p.card.id === card.id) && !matchesDeckCard({ ...card, cardName: card.name }, [{ cardClass: 'Weapon' }])) return 'no';
  return tossTakes(card, toss, source, arrival.table, attackerId, now.arrivals.get(source.id)?.table);
}

/** Every toss that could be made now, one for each Enhancement. */
export function tossOffers(actions: readonly LoggedAction[], attackerId: string | undefined, now: BattlePrevents): TossOffer[] {
  if (attackerId === undefined) return [];
  const { table, arrivals } = now;
  const tossers = tossersIn(liveLog(actions), now).filter((t) => t.stopped === null);
  if (tossers.length === 0) return [];
  const entered = [...arrivals].sort(([, a], [, b]) => (a.actionId < b.actionId ? -1 : 1));
  const cardOf = cardsOf(now);
  const offers = new Map<string, TossOffer>();
  for (const tosser of tossers) {
    const { source, toss } = tosser;
    for (const [id] of entered) {
      const card = cardOf.get(id);
      const takes = card ? takesPlayed(tosser, card, now, attackerId) : 'no';
      if (!card || takes === 'no') continue;
      const here = table.battle.some((c) => c.id === id);
      const targets = table.battle.filter((c) => isCharacter(c.type) && c.ownerId !== card.ownerId);
      const old = offers.get(id);
      const offer = { card, source, targets, sure: toss.sure && takes === 'yes' };
      if (here && targets.length > 0 && (!old || (offer.sure && !old.sure))) offers.set(id, offer);
      // The first that fits uses it up, and so does the one that was tossed.
      if (toss.which === 'next' || (toss.which === 'one' && !here)) break;
    }
  }
  return [...offers.values()];
}

/** The zone a card came into the battle from, last. */
const playedFrom = (live: readonly LoggedAction[], id: string) => live.flatMap(loggedMoves).findLast((m) => m.id === id && m.to === 'battle')?.from;

export interface UndoneToss {
  /** The same for as long as it is the same toss. */
  key: string;
  card: TableCard;
  /** The card that tossed it. */
  source: TableCard;
  /** Certain, so the table puts it back by itself. */
  sure: boolean;
  home: Home;
}

/** Where a tossed card returns to: a toss that is undone does not play it, so that is where it was played from. */
export type Home = 'hand' | 'reserve' | 'deck';
const homeFrom = (zone: string | undefined): Home => (zone === 'reserve' || zone === 'deck' ? zone : 'hand');

/**
 * The Enhancements whose toss was undone since: the card that tossed them was
 * negated, so they go back where they were played from and the decrease ends (REG 11.1, Toss).
 */
export function undoneTosses(actions: readonly LoggedAction[], attackerId: string | undefined, now: BattlePrevents): UndoneToss[] {
  const tossed = tossesIn(actions);
  if (attackerId === undefined || tossed.size === 0) return [];
  const live = liveLog(actions);
  const tossers = tossersIn(live, now);
  const cardOf = cardsOf(now);
  return [...tossed.keys()].flatMap((id) => {
    const card = cardOf.get(id);
    if (!card || card.zone !== 'discard') return [];
    const at = live.findLast((a) => a.actionType === 'SET_NOTE' && String(JSON.parse(a.payload).cardInstanceId) === id)!.id;
    // The one that was offered then: the first that worked, and a certain one before a doubtful one.
    const could = tossers.filter((t) => (t.stopped === null || t.stopped.at > at) && t.since < at).map((t) => ({ ...t, takes: takesPlayed(t, card, now, attackerId) })).filter((t) => t.takes !== 'no');
    const certain = could.find((t) => t.toss.sure && t.takes === 'yes');
    const by = certain ?? could[0];
    return by && by.stopped !== null ? [{ key: `putBack:${id}:${now.arrivals.get(id)!.actionId}`, card, source: by.source, sure: !!certain && by.stopped.sure, home: homeFrom(playedFrom(live, id)) }] : [];
  });
}

// ─── What has been tossed ───────────────────────────────────────────

/** The Enhancements tossed in the current battle, and the character each was tossed at. */
export function tossesIn(actions: readonly LoggedAction[]): Map<string, string> {
  const tossed = new Map<string, string>();
  if (!actions.some((a) => a.actionType === 'SET_NOTE' && a.payload.includes('Tossed at '))) return tossed;
  const live = liveLog(actions);
  for (const action of live.slice(startOf(live) + 1)) {
    if (action.actionType === 'SET_NOTE') {
      const { cardInstanceId, note } = JSON.parse(action.payload);
      const at = readTossNote(String(note ?? ''));
      if (at) tossed.set(String(cardInstanceId), at.targetId);
      else tossed.delete(String(cardInstanceId));
    }
    // Played again: that is another play.
    for (const move of loggedMoves(action)) if (move.id && move.to === 'battle') tossed.delete(move.id);
  }
  return tossed;
}

/** What tosses have taken off each character. `unsure`: one of them had an X for its strength. */
export function decreasesFrom(tosses: ReadonlyMap<string, string>, cardOf: (id: string) => TableCard | undefined, plays: BattlePrevents['plays'] = []): Map<string, { by: number; unsure: boolean }> {
  const decreases = new Map<string, { by: number; unsure: boolean }>();
  for (const [id, target] of tosses) {
    const card = cardOf(id);
    // Back where it was: the toss was negated, and the decrease goes with it.
    if (!card || ['battle', 'hand', 'reserve', 'deck'].includes(card.zone)) continue;
    const strength = tossStrength(card, plays.findLast((p) => p.card.id === id)?.table);
    const was = decreases.get(target) ?? { by: 0, unsure: false };
    decreases.set(target, { by: was.by + (strength ?? 0), unsure: was.unsure || strength === null });
  }
  return decreases;
}

/** "−5/−5", as it is shown on the character. */
export const decreaseLabel = ({ by, unsure }: { by: number; unsure: boolean }) => {
  const one = `${by < 0 ? '+' : '−'}${Math.abs(by)}${unsure ? '?' : ''}`;
  return `${one}/${one}`;
};
